"""CrackSight analysis API.

Upload a photo of a structure and get back an annotated image, a priority
level, the reasoning behind it, the recommended action, and the weather that
was weighed into the verdict.

Run it from the repository root:

    uvicorn backend.main:app --reload --port 8000

The upload is inspected by ``vision.detect.detect_cracks`` (YOLOv8 over a 3x3
overlapping tile grid), the boxes are bucketed into severe/moderate/minor by
``integration.calculate_severity``, and ``rules.get_fallback_risk`` turns those
counts plus the live weather into the verdict. Its
``"Priority: ... Reason: ... Action: ..."`` reply is split into JSON fields.

Every verdict is also appended to an in-memory ledger, which ``GET /scans``
returns to the dashboard's Inspections table.
"""

from __future__ import annotations

import base64
import logging
import re
import shutil
import sys
import tempfile
import uuid
from collections.abc import Mapping
from datetime import datetime, timezone
from pathlib import Path

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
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
    GeocodeLookupError,
    WeatherLookupError,
    calculate_severity,
    geocode_location,
    get_real_weather,
    get_weather_mock,
)
from rules import get_fallback_risk  # noqa: E402
from backend.vision.detect import (  # noqa: E402
    CONFIDENCE_THRESHOLD,
    IMAGE_SUFFIXES,
    MODEL_PATH,
    TILES_PER_AXIS,
    detect_cracks,
)

logger = logging.getLogger("cracksight.api")

BASE_DIR = Path(__file__).resolve().parent

# Kept for any file-based asset, but annotated frames no longer land here: the
# filesystem on Render is ephemeral, so a /static URL stopped resolving as soon as
# the instance recycled. The annotated frame now travels back inside the JSON.
STATIC_DIR = BASE_DIR / "static"
STATIC_DIR.mkdir(parents=True, exist_ok=True)

# Fallbacks for the structure form. The dashboard sends its own values; these
# only apply when a client posts a bare file.
DEFAULT_STRUCTURE_TYPE = "Road Bridge"
DEFAULT_LAT = 56.0004
DEFAULT_LON = -3.3884

# Video containers accepted by /analyze. Detection works on a single still, so a
# video is reduced to its first frame before the model ever sees it; MP4 and MOV
# are what the dashboard offers, the rest come free with OpenCV's decoder.
VIDEO_SUFFIXES = {".mp4", ".mov", ".m4v", ".avi", ".webm", ".mkv"}

# OpenCV works in BGR: pure red boxes, white labels sitting on them.
BOX_COLOR = (0, 0, 255)
LABEL_COLOR = (255, 255, 255)
JPEG_QUALITY = 92

# Every analysis this process has run, oldest first. It lives in memory, so a
# restart starts an empty ledger; the dashboard keeps its own history in Supabase.
scan_history: list[dict[str, str]] = []

# The four levels the model is expected to answer with.
KNOWN_PRIORITIES = {"low", "medium", "high", "urgent"}

# The verdict here is produced by the rule book, never by the Adaption model,
# and the dashboard prints this string next to the result.
RULES_ENGINE = "Rules engine"

# A 0-100 dial has to agree with the level the rules picked, so each level owns
# a band and the severity only moves the score inside that band.
PRIORITY_BANDS = {"low": (8, 30), "medium": (31, 55), "high": (56, 79), "urgent": (80, 99)}

PRIORITY_PATTERN = re.compile(r"priority\s*[:\-]\s*([A-Za-z]+)", re.IGNORECASE)
REASON_PATTERN = re.compile(r"reason\s*[:\-]\s*(.+?)(?=\s*action\s*[:\-]|$)", re.IGNORECASE | re.DOTALL)
ACTION_PATTERN = re.compile(r"action\s*[:\-]\s*(.+?)(?=\s*priority\s*[:\-]|$)", re.IGNORECASE | re.DOTALL)


class Detection(BaseModel):
    """One box the model drew, in original-image pixels."""

    bbox: list[float]
    confidence: float
    class_name: str


class Severity(BaseModel):
    """How many cracks fell into each size bucket."""

    severe: int
    moderate: int
    minor: int


class Weather(BaseModel):
    """Current conditions at the site.

    ``source`` is ``"live"`` for an OpenWeatherMap reading and ``"mock"`` when
    the lookup failed and the fallback sentence was used instead.
    """

    description: str
    temperature_c: float | None = None
    humidity_pct: int | None = None
    wind_kph: float | None = None
    source: str


class Structure(BaseModel):
    """The asset the frame belongs to, as entered in the dashboard form."""

    name: str
    type: str
    location: str
    latitude: float | None = None
    longitude: float | None = None


class AnalyzeResponse(BaseModel):
    """What ``POST /analyze`` hands back to the dashboard."""

    scan_id: str
    timestamp: str
    annotated_image_base64: str
    priority: str
    risk_score: int
    engine: str
    reason: str
    action: str
    crack_count: int
    severity: Severity
    detections: list[Detection]
    image_width: int
    image_height: int
    structure: Structure
    weather: Weather


def risk_score(priority: str, severity: dict[str, int], weather_text: str) -> int:
    """Place a verdict on the 0-100 dial, inside the band its level owns.

    The rules brain only answers with a level, so the dial has to be derived:
    the level fixes the band and the crack mix (plus rain) decides where inside
    it the score lands. That keeps the number and the badge from disagreeing.
    """
    low, high = PRIORITY_BANDS.get(priority.strip().lower(), (40, 60))

    pressure = severity["severe"] * 8 + severity["moderate"] * 4 + severity["minor"]
    if "rain" in weather_text.lower() or "mm" in weather_text.lower():
        pressure += 10

    position = min(pressure, 40) / 40
    return round(low + (high - low) * position)


def _coordinate(raw: str, limit: float, label: str) -> float | None:
    """Parse an optional coordinate, rejecting values outside ±``limit``."""
    raw = raw.strip()
    if not raw:
        return None

    try:
        value = float(raw)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=f"{label} must be a number, got '{raw}'.") from error

    if not -limit <= value <= limit:
        raise HTTPException(status_code=422, detail=f"{label} must be between -{limit} and {limit}.")

    return value


def resolve_coordinates(
    location: str, latitude: float | None, longitude: float | None
) -> tuple[float | None, float | None]:
    """Work out the coordinates the weather lookup should use.

    The dashboard only sends a place name, so it is geocoded here. Explicit
    coordinates still win when a client posts them, which keeps scripted callers
    working.

    Raises:
        HTTPException: 422 when the place name cannot be found, because silently
            borrowing the default site's weather would misreport the verdict.
    """
    if (latitude is None) != (longitude is None):
        raise HTTPException(status_code=422, detail="Send both latitude and longitude, or neither.")

    if latitude is not None and longitude is not None:
        return latitude, longitude

    place = location.strip()
    if not place:
        return None, None

    try:
        match = geocode_location(place)
    except GeocodeLookupError:
        # The geocoder is a third party: an outage must not fail a scan that has
        # nothing wrong with it, so the weather falls back to the default site.
        return None, None

    if match is None:
        raise HTTPException(
            status_code=422,
            detail=f"Could not find '{place}' on the map. Check the location name, or leave it blank.",
        )

    return match["latitude"], match["longitude"]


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


def extract_first_frame(video_path: Path) -> Path:
    """Write the first readable frame of ``video_path`` to a JPEG and return it.

    The detector scores a single still, so a video is reduced to the frame it
    starts on: the structure as it was when the recording began. The JPEG is a
    temp file, and the caller is responsible for deleting it.

    ``cv2.imencode``/``tofile`` are used rather than ``imwrite`` for the same
    reason as ``annotate_image`` — the plain OpenCV helpers mangle non-ASCII
    paths on Windows, and the upload lands in a user-scoped temp directory.

    Raises:
        ValueError: The container could not be opened, or held no readable frame.
    """
    capture = cv2.VideoCapture(str(video_path))
    try:
        if not capture.isOpened():
            raise ValueError(
                "The uploaded video could not be opened. Check the file plays, "
                "and that it is an MP4 or MOV."
            )

        ok, frame = capture.read()
        if not ok or frame is None:
            raise ValueError("The uploaded video contained no readable frame.")
    finally:
        capture.release()

    encoded, buffer = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 95])
    if not encoded:
        raise ValueError("The video's first frame could not be encoded as a JPEG.")

    with tempfile.NamedTemporaryFile(delete=False, suffix=".jpg") as temp:
        buffer.tofile(temp.name)
        return Path(temp.name)


def annotate_image(image_path: Path, detections: list[dict]) -> tuple[str, int, int]:
    """Draw every detection onto a copy of the image and return it base64-encoded.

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

    written, buffer = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, JPEG_QUALITY])
    if not written:
        raise ValueError("The annotated image could not be encoded.")

    # Base64 in the response rather than a file under /static: Render's filesystem
    # is ephemeral, so a saved path stopped resolving as soon as the instance
    # recycled and every report pointed at a 404. The bytes travel with the answer.
    return base64.b64encode(buffer.tobytes()).decode("ascii"), width, height


WEATHER_NUMERIC_FIELDS = ("temperature_c", "humidity_pct", "wind_kph")

# A reading either came from OpenWeatherMap or from the offline stand-in.
WEATHER_SOURCES = {"live", "mock"}


def _normalise_weather(reading: object) -> dict:
    """Coerce a weather lookup result into the shape ``Weather`` expects.

    ``get_real_weather`` answers with a dict, but it used to answer with the bare
    description string, and a long-running process keeps whichever version of the
    module it imported. Unpacking that string raised
    ``TypeError: 'str' object is not a mapping`` and took the whole analysis down,
    so a string is read as a description whose numbers are simply unknown.

    Raises:
        WeatherLookupError: The reading carries no usable description, so the
            caller should fall back to the mock sentence.
    """
    if isinstance(reading, str):
        description = reading.strip()
        numbers: dict[str, object] = {field: None for field in WEATHER_NUMERIC_FIELDS}
        source = "live"
    elif isinstance(reading, Mapping):
        description = str(reading.get("description") or "").strip()
        numbers = {field: reading.get(field) for field in WEATHER_NUMERIC_FIELDS}
        source = str(reading.get("source") or "live").strip().lower()
        if source not in WEATHER_SOURCES:
            source = "live"
    else:
        raise WeatherLookupError(f"The weather lookup returned {type(reading).__name__}, not a reading.")

    if not description:
        raise WeatherLookupError("The weather lookup returned no description.")

    return {"description": description, **numbers, "source": source}


def current_weather(lat: float, lon: float) -> dict:
    """Current conditions at the site, always shaped like a ``Weather`` record.

    ``get_real_weather`` answers with a dict and never raises, so this normally
    hands its reading straight back. The fallback below is the safety net for a
    lookup that still signals failure by raising — an older build of the module,
    or a test double — because the rules brain reads "rain"/"mm" out of the
    description to decide the water-ingress risk and a failed lookup still has to
    yield a usable sentence. The numeric fields are ``None`` in that case, and
    the dashboard omits them.
    """
    try:
        return _normalise_weather(get_real_weather(lat, lon))
    except WeatherLookupError as error:
        # Say why, every time. Without this line a mock reading reaches the
        # dashboard with nothing in the server log to explain it.
        logger.warning("Serving mock weather for %s,%s: %s", lat, lon, error)
        return {
            "description": get_weather_mock(),
            "temperature_c": None,
            "humidity_pct": None,
            "wind_kph": None,
            "source": "mock",
        }


@app.get("/health")
def health() -> dict:
    """Liveness probe plus the facts the dashboard's model panel shows.

    ``metrics`` stays ``None`` until a training run produces real numbers for
    this checkpoint; the dashboard hides the accuracy row in that case rather
    than printing a figure nobody measured.
    """
    return {
        "status": "ok",
        "model": {
            "name": "YOLOv8",
            "weights": MODEL_PATH.name,
            "quadrants": TILES_PER_AXIS ** 2,
            "confidence_threshold": CONFIDENCE_THRESHOLD,
        },
        "metrics": None,
    }


@app.get("/scans")
def scans() -> list[dict[str, str]]:
    """Every scan recorded by this process, in the order it was analysed.

    The dashboard reverses the list to show the newest inspection first. A copy
    is returned so serialising cannot trip over a concurrent ``append``.
    """
    return list(scan_history)


@app.post("/analyze", response_model=AnalyzeResponse)
def analyze(
    file: UploadFile = File(...),
    structure_name: str = Form(""),
    structure_type: str = Form(""),
    location: str = Form(""),
    latitude: str = Form(""),
    longitude: str = Form(""),
) -> AnalyzeResponse:
    """Run crack detection on an uploaded image or video and return the verdict.

    A video is reduced to its first frame before detection, so an MP4 or MOV
    comes back with the same annotated still an image upload would.

    The handler is a plain ``def`` on purpose: detection and drawing are CPU
    bound, so FastAPI runs it in a worker thread instead of stalling the event
    loop for the length of a YOLOv8 pass.

    The structure fields are optional so a bare upload still works. The
    dashboard sends a place name, which is geocoded into the coordinates the
    weather lookup runs against, so the verdict reflects the real site rather
    than a fixed demo location. Explicit ``latitude``/``longitude`` still win
    when a caller posts them.
    """
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in IMAGE_SUFFIXES and suffix not in VIDEO_SUFFIXES:
        allowed = ", ".join(sorted(IMAGE_SUFFIXES | VIDEO_SUFFIXES))
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{suffix or 'unknown'}'. Upload one of: {allowed}",
        )

    # Resolved before detection: a typo in the location should come back in a
    # second, not after a full YOLOv8 pass.
    lat, lon = resolve_coordinates(
        location,
        _coordinate(latitude, 90, "Latitude"),
        _coordinate(longitude, 180, "Longitude"),
    )

    structure = Structure(
        name=structure_name.strip() or Path(file.filename or "").stem or "Untitled structure",
        type=structure_type.strip() or DEFAULT_STRUCTURE_TYPE,
        location=location.strip(),
        latitude=lat,
        longitude=lon,
    )

    # The model needs a real path on disk; the suffix is preserved so the temp
    # file keeps its identity for anything that sniffs the format.
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as temp:
        shutil.copyfileobj(file.file, temp)
        temp_path = Path(temp.name)

    # Everything below runs against `frame_path`: for an image that is the temp
    # file the upload was written to, for a video it is the extracted still.
    frame_path = temp_path

    try:
        try:
            # A video has no still to score until one is pulled out of it; the
            # rest of this handler then treats that frame like any upload.
            if suffix in VIDEO_SUFFIXES:
                frame_path = extract_first_frame(temp_path)

            detections = detect_cracks(frame_path)
            annotated_base64, width, height = annotate_image(frame_path, detections)
        except FileNotFoundError as error:
            # The YOLO weights are missing from vision/.
            raise HTTPException(status_code=500, detail=str(error)) from error
        except ValueError as error:
            raise HTTPException(status_code=400, detail=str(error)) from error

        # Box-area ratios, so the real frame size matters.
        severity = calculate_severity(detections, image_width=width, image_height=height)
        weather = current_weather(
            lat if lat is not None else DEFAULT_LAT,
            lon if lon is not None else DEFAULT_LON,
        )
        assessment = get_fallback_risk(
            structure.type,
            severe_count=severity["severe"],
            moderate_count=severity["moderate"],
            minor_count=severity["minor"],
            weather_text=weather["description"],
        )
        fields = parse_assessment(assessment)

        scan_id = f"CS-{uuid.uuid4().hex[:6].upper()}"
        timestamp = datetime.now(timezone.utc).isoformat(timespec="seconds")

        # Log the verdict for GET /scans. The random id keeps rows distinct
        # without needing a database sequence.
        scan_history.append(
            {
                "id": scan_id,
                "timestamp": timestamp,
                "priority": fields["priority"],
                "reason": fields["reason"],
            }
        )
    finally:
        # The temp copy has served its purpose; the annotated frame is already
        # encoded into `annotated_base64`, so there is no file left to keep.
        temp_path.unlink(missing_ok=True)
        # A video leaves a second temp file behind: the frame pulled out of it.
        if frame_path != temp_path:
            frame_path.unlink(missing_ok=True)

    return AnalyzeResponse(
        scan_id=scan_id,
        timestamp=timestamp,
        annotated_image_base64=annotated_base64,
        priority=fields["priority"],
        risk_score=risk_score(fields["priority"], severity, weather["description"]),
        engine=RULES_ENGINE,
        reason=fields["reason"],
        action=fields["action"],
        crack_count=len(detections),
        severity=Severity(**severity),
        detections=[Detection(**detection) for detection in detections],
        image_width=width,
        image_height=height,
        structure=structure,
        weather=Weather(**weather),
    )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
