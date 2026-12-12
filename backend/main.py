"""CrackSight analysis API.

Upload a photo of a structure and get back an annotated image, a priority
level, the reasoning behind it, the recommended action, and the weather that
was weighed into the verdict.

Run it from the repository root:

    uvicorn backend.main:app --reload --port 8000

The upload is inspected by ``vision.detect.detect_cracks`` (YOLOv8 over four
overlapping quadrants), the boxes are bucketed into severe/moderate/minor by
``integration.calculate_severity``, and ``rules.get_fallback_risk`` turns those
counts plus the live weather into the verdict. Its
``"Priority: ... Reason: ... Action: ..."`` reply is split into JSON fields.

Every verdict is also appended to an in-memory ledger, which ``GET /scans``
returns to the dashboard's Inspections table.
"""

from __future__ import annotations

import re
import shutil
import sys
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# `uvicorn backend.main:app` from the repo root already puts the root on
# sys.path, but `uvicorn main:app` from inside backend/ does not. Adding it here
# keeps both `integration` and `vision` importable however the server is started.
ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from integration import (  # noqa: E402
    WeatherLookupError,
    calculate_severity,
    get_real_weather,
    get_weather_mock,
)
from rules import get_fallback_risk  # noqa: E402
from vision.detect import IMAGE_SUFFIXES, detect_cracks  # noqa: E402

BASE_DIR = Path(__file__).resolve().parent

# Annotated frames are written here and served back under /static.
STATIC_DIR = BASE_DIR / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)

# The dashboard has no structure picker yet, so every upload is treated as a
# road bridge. Turn this into a form field once the UI sends one.
STRUCTURE_TYPE = "Road Bridge"

# The dashboard sends no coordinates either, so the live weather is looked up for
# the bridge in the demo footage (the Forth Bridge). Change these two numbers to
# move the weather lookup somewhere else.
WEATHER_LAT = 56.0004
WEATHER_LON = -3.3884

# OpenCV works in BGR: pure red boxes, white labels sitting on them.
BOX_COLOR = (0, 0, 255)
LABEL_COLOR = (255, 255, 255)
JPEG_QUALITY = 92

# Every analysis this process has run, oldest first. It lives in memory, so a
# restart starts an empty ledger; move it to a database once scans need to
# outlive the server.
scan_history: list[dict[str, str]] = []

# The four levels the model is expected to answer with.
KNOWN_PRIORITIES = {"low", "medium", "high", "urgent"}

PRIORITY_PATTERN = re.compile(r"priority\s*[:\-]\s*([A-Za-z]+)", re.IGNORECASE)
REASON_PATTERN = re.compile(r"reason\s*[:\-]\s*(.+?)(?=\s*action\s*[:\-]|$)", re.IGNORECASE | re.DOTALL)
ACTION_PATTERN = re.compile(r"action\s*[:\-]\s*(.+?)(?=\s*priority\s*[:\-]|$)", re.IGNORECASE | re.DOTALL)


class AnalyzeResponse(BaseModel):
    """What ``POST /analyze`` hands back to the dashboard."""

    annotated_image_url: str
    priority: str
    reason: str
    action: str
    weather: str


app = FastAPI(title="CrackSight API", description="Structural crack analysis for drone footage.")

app.add_middleware(
    CORSMiddleware,
    # A wildcard origin is incompatible with credentialed requests (browsers
    # reject `Access-Control-Allow-Origin: *` when cookies are involved), and this
    # API uses no cookies, so credentials stay off.
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


def _clean(value: str) -> str:
    """Trim whitespace and the trailing sentence period from a parsed field."""
    return value.strip().rstrip(".").strip()


def parse_assessment(text: str) -> dict[str, str]:
    """Split the Adaption reply ``"Priority: X. Reason: Y. Action: Z."`` into fields.

    The model is prompted for exactly that shape, but the wording is not
    guaranteed: a field it leaves out becomes an empty string, and a reply with
    no recognisable fields at all is returned whole as the reason, so the
    endpoint never fails over phrasing.
    """
    priority_match = PRIORITY_PATTERN.search(text)
    reason_match = REASON_PATTERN.search(text)
    action_match = ACTION_PATTERN.search(text)

    priority = priority_match.group(1).strip() if priority_match else ""
    if priority.lower() in KNOWN_PRIORITIES:
        priority = priority.title()
    reason = _clean(reason_match.group(1)) if reason_match else ""
    action = _clean(action_match.group(1)) if action_match else ""

    if not reason and not action:
        reason = text.strip()

    return {"priority": priority or "Unknown", "reason": reason, "action": action}


def annotate_image(image_path: Path, detections: list[dict]) -> tuple[Path, int, int]:
    """Draw every detection onto a copy of the image and return the saved file.

    The frame's ``(width, height)`` come back with it, because the severity
    buckets are box-area ratios and are only meaningful against the real frame
    size rather than a hardcoded guess.

    ``cv2.imdecode``/``cv2.imencode`` are used instead of ``imread``/``imwrite``
    because the plain OpenCV helpers mangle non-ASCII paths on Windows, and the
    uploaded file lands in a user-scoped temp directory.

    Raises:
        ValueError: The bytes could not be decoded as an image.
    """
    image = cv2.imdecode(np.fromfile(str(image_path), dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("The uploaded file could not be read as an image.")

    height, width = image.shape[:2]
    thickness = max(2, round(min(width, height) / 400))
    font_scale = max(0.5, min(width, height) / 1200)

    for detection in detections:
        x1, y1, x2, y2 = (int(round(value)) for value in detection["bbox"])
        cv2.rectangle(image, (x1, y1), (x2, y2), BOX_COLOR, thickness)

        label = f"{detection['class_name']} {detection['confidence']:.0%}"
        (text_w, text_h), baseline = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, font_scale, thickness)
        # Keep the label on-screen when the box is flush with the top edge.
        label_top = max(y1 - text_h - baseline - 4, 0)
        cv2.rectangle(
            image,
            (x1, label_top),
            (x1 + text_w + 6, label_top + text_h + baseline + 4),
            BOX_COLOR,
            cv2.FILLED,
        )
        cv2.putText(
            image,
            label,
            (x1 + 3, label_top + text_h + 2),
            cv2.FONT_HERSHEY_SIMPLEX,
            font_scale,
            LABEL_COLOR,
            max(1, thickness // 2),
            cv2.LINE_AA,
        )

    # A fresh name per upload, so two analyses never overwrite each other.
    output_path = STATIC_DIR / f"annotated_{uuid.uuid4().hex[:12]}.jpg"
    written, buffer = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY])
    if not written:
        raise ValueError("The annotated image could not be encoded.")
    buffer.tofile(str(output_path))
    return output_path, width, height


def current_weather() -> str:
    """Live weather at the demo bridge, falling back to the mock when offline.

    ``get_real_weather`` raises rather than inventing a reading, but the rules
    brain reads "rain"/"mm" out of this string to decide the water-ingress risk,
    so a failed lookup still has to yield a usable sentence.
    """
    try:
        return get_real_weather(WEATHER_LAT, WEATHER_LON)
    except WeatherLookupError:
        return get_weather_mock()


@app.get("/health")
def health() -> dict[str, str]:
    """Cheap liveness probe for the dashboard and for the demo."""
    return {"status": "ok"}


@app.get("/scans")
def scans() -> list[dict[str, str]]:
    """Every scan recorded by this process, in the order it was analysed.

    The dashboard reverses the list to show the newest inspection first. A copy
    is returned so serialising cannot trip over a concurrent ``append``.
    """
    return list(scan_history)


@app.post("/analyze", response_model=AnalyzeResponse)
def analyze(file: UploadFile = File(...)) -> AnalyzeResponse:
    """Run crack detection on an uploaded image and return the risk verdict.

    The handler is a plain ``def`` on purpose: detection and drawing are CPU
    bound, so FastAPI runs it in a worker thread instead of stalling the event
    loop for the length of a YOLOv8 pass.
    """
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in IMAGE_SUFFIXES:
        allowed = ", ".join(sorted(IMAGE_SUFFIXES))
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{suffix or 'unknown'}'. Upload one of: {allowed}",
        )

    # The model needs a real path on disk; the suffix is preserved so the temp
    # file keeps its identity for anything that sniffs the format.
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as temp:
        shutil.copyfileobj(file.file, temp)
        temp_path = Path(temp.name)

    try:
        try:
            detections = detect_cracks(temp_path)
            annotated_path, width, height = annotate_image(temp_path, detections)
        except FileNotFoundError as error:
            # The YOLO weights are missing from vision/.
            raise HTTPException(status_code=500, detail=str(error)) from error
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error

        # Box-area ratios, so the real frame size matters.
        severity = calculate_severity(detections, image_width=width, image_height=height)
        weather = current_weather()
        assessment = get_fallback_risk(
            STRUCTURE_TYPE,
            severe_count=severity["severe"],
            moderate_count=severity["moderate"],
            minor_count=severity["minor"],
            weather_text=weather,
        )
        fields = parse_assessment(assessment)

        # Log the verdict for GET /scans. The random id keeps rows distinct
        # without needing a database sequence.
        scan_history.append(
            {
                "id": f"CS-{uuid.uuid4().hex[:6].upper()}",
                "timestamp": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "priority": fields["priority"],
                "reason": fields["reason"],
            }
        )
    finally:
        # The temp copy has served its purpose; the annotated image lives in static/.
        temp_path.unlink(missing_ok=True)

    return AnalyzeResponse(
        annotated_image_url=f"/static/{annotated_path.name}",
        priority=fields["priority"],
        reason=fields["reason"],
        action=fields["action"],
        weather=weather,
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
