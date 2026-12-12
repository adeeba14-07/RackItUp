"""Verify the geocoding path and the 0.35 confidence threshold.

Run from the repo root:  python _verify_geo.py
"""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402

import integration  # noqa: E402
from backend.main import app  # noqa: E402
from backend.vision.detect import CONFIDENCE_THRESHOLD  # noqa: E402

failures: list[str] = []


def check(name: str, condition: bool, detail: object = "") -> None:
    if condition:
        print(f"PASS  {name}")
    else:
        failures.append(name)
        print(f"FAIL  {name}  {detail}")


# ── the threshold ────────────────────────────────────────────────────────────
check("threshold is 0.35", CONFIDENCE_THRESHOLD == 0.35, CONFIDENCE_THRESHOLD)

with TestClient(app) as client:
    health = client.get("/health")
    check("/health is 200", health.status_code == 200, health.status_code)
    check(
        "/health reports 0.35",
        health.json()["model"]["confidence_threshold"] == 0.35,
        health.json()["model"],
    )

# ── geocoding itself ─────────────────────────────────────────────────────────
try:
    match = integration.geocode_location("South Queensferry, Scotland")
    check("geocode finds a known place", isinstance(match, dict), match)
    if isinstance(match, dict):
        check(
            "geocode returns plausible coordinates",
            abs(match["latitude"] - 55.99) < 0.5 and abs(match["longitude"] + 3.39) < 0.5,
            match,
        )
        check("geocode names the match", bool(match["name"]), match)
except integration.GeocodeLookupError as error:
    check("geocode finds a known place", False, f"geocoder unreachable: {error}")

check("blank place is not geocoded", integration.geocode_location("   ") is None)
try:
    check("unknown place returns None", integration.geocode_location("zzqqxxnotaplace") is None)
except integration.GeocodeLookupError as error:
    check("unknown place returns None", False, f"geocoder unreachable: {error}")

# ── the endpoint ─────────────────────────────────────────────────────────────
image = ROOT / "test.jpg"
check("test.jpg exists", image.is_file(), image)

FORM = {"structure_name": "North Girder Span 7", "structure_type": "Road Bridge"}


def post(**extra: str):
    with image.open("rb") as handle:
        return client.post(
            "/analyze",
            files={"file": ("test.jpg", handle, "image/jpeg")},
            data={**FORM, **extra},
        )


with TestClient(app) as client:
    # A real place name drives the weather lookup for that place.
    response = post(location="Edinburgh")
    check("location=Edinburgh is 200", response.status_code == 200, response.status_code)
    if response.status_code == 200:
        body = response.json()
        site = body["structure"]
        check("structure.location echoes the input", site["location"] == "Edinburgh", site)
        check(
            "structure carries the geocoded coordinates",
            site["latitude"] is not None and abs(site["latitude"] - 55.95) < 0.5,
            site,
        )
        check("weather still comes back", bool(body["weather"]["description"]), body["weather"])
        check(
            "detections respect the 0.35 floor",
            all(detection["confidence"] >= 0.35 for detection in body["detections"]),
            [d["confidence"] for d in body["detections"]],
        )

    # A place the geocoder cannot find is the user's typo, not a server error.
    response = post(location="zzqqxxnotaplace")
    check("unknown location is 422", response.status_code == 422, response.status_code)
    if response.status_code == 422:
        detail = response.json().get("detail", "")
        check("unknown location explains itself", "Could not find" in detail, detail)

    # No location at all still works, and claims no coordinates it does not have.
    response = post()
    check("no location is 200", response.status_code == 200, response.status_code)
    if response.status_code == 200:
        check("no location leaves coordinates empty", response.json()["structure"]["latitude"] is None)

    # Explicit coordinates keep working for scripted callers.
    response = post(latitude="56.0004", longitude="-3.3884")
    check("explicit coordinates still work", response.status_code == 200, response.status_code)
    if response.status_code == 200:
        check(
            "explicit coordinates are echoed",
            abs(response.json()["structure"]["latitude"] - 56.0004) < 1e-6,
            response.json()["structure"],
        )

print()
if failures:
    print(f"{len(failures)} CHECK(S) FAILED: {', '.join(failures)}")
    sys.exit(1)
print("ALL CHECKS PASSED")
