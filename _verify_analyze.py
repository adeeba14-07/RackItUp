"""End-to-end check of POST /analyze against the fixed code.

Runs the real FastAPI app in-process (no server, no port) and posts test.jpg,
so the whole handler is exercised: detection, severity, live weather, the rules
engine and the response model. Run from the repository root:

    python _verify_analyze.py
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from fastapi.testclient import TestClient  # noqa: E402

import integration  # noqa: E402
from backend.main import app  # noqa: E402

failures = []


def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f"  -> {detail}" if detail else ""))
    if not ok:
        failures.append(name)


with TestClient(app) as client:
    health = client.get("/health")
    check("/health is 200", health.status_code == 200, health.status_code)
    check("/health metrics are null", health.json().get("metrics") is None, health.json().get("metrics"))

    with open("test.jpg", "rb") as handle:
        response = client.post(
            "/analyze",
            files={"file": ("test.jpg", handle, "image/jpeg")},
            data={
                "structure_name": "North Girder Span 7",
                "structure_type": "Road Bridge",
                "location": "Forth Bridge, Scotland",
                "latitude": "56.0004",
                "longitude": "-3.3884",
            },
        )

    # Offline: with OpenWeatherMap unreachable, the same post must still be 200
    # and fall back to the mock reading rather than 500-ing on the weather lookup.
    def unreachable(*args, **kwargs):
        raise integration.requests.ConnectionError("network is down")

    original_get = integration.requests.get
    integration.requests.get = unreachable
    try:
        with open("test.jpg", "rb") as handle:
            offline = client.post(
                "/analyze",
                files={"file": ("test.jpg", handle, "image/jpeg")},
                data={"structure_name": "Offline check", "structure_type": "Road Bridge"},
            )
    finally:
        integration.requests.get = original_get

    check("offline /analyze is 200", offline.status_code == 200, offline.text[:400])
    offline_weather = (offline.json() if offline.status_code == 200 else {}).get("weather") or {}
    check("offline weather is a dict", isinstance(offline_weather, dict), type(offline_weather).__name__)
    check("offline weather falls back to mock", offline_weather.get("source") == "mock", offline_weather)
    check("offline weather still has a description", bool(offline_weather.get("description")), offline_weather.get("description"))

check("/analyze is 200", response.status_code == 200, response.text[:400])

body = response.json() if response.status_code == 200 else {}
print(json.dumps(body, indent=2)[:1200])

expected = [
    "scan_id", "timestamp", "annotated_image_url", "priority", "risk_score",
    "engine", "reason", "action", "crack_count", "severity", "detections",
    "image_width", "image_height", "structure", "weather",
]
check("response has the new shape", all(key in body for key in expected), sorted(body))

weather = body.get("weather") or {}
check("weather is a dict", isinstance(weather, dict), type(weather).__name__)
check(
    "weather has its keys",
    set(weather) >= {"description", "temperature_c", "humidity_pct", "wind_kph", "source"},
    weather,
)
check("weather source is live or mock", weather.get("source") in {"live", "mock"}, weather.get("source"))
check("engine is named", body.get("engine") in {"Rules engine", "Adaption model"}, body.get("engine"))
check("structure is echoed back", (body.get("structure") or {}).get("name") == "North Girder Span 7", body.get("structure"))
check("risk score is 0-100", isinstance(body.get("risk_score"), int) and 0 <= body["risk_score"] <= 100, body.get("risk_score"))
check("crack_count matches detections", body.get("crack_count") == len(body.get("detections") or []), body.get("crack_count"))

print()
print("ALL CHECKS PASSED" if not failures else f"{len(failures)} CHECK(S) FAILED: {failures}")
sys.exit(1 if failures else 0)
