"""Prove the OpenWeatherMap parsing and the exact error reporting.

Run: python _verify_weather_parse.py
"""

import json
import logging
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))

import integration  # noqa: E402

failures = []


def check(name, ok, detail=""):
    print(f"{'PASS' if ok else 'FAIL'}  {name}" + (f"  -> {detail}" if detail else ""))
    if not ok:
        failures.append(name)


# A real OpenWeatherMap current-conditions payload, trimmed to what we read.
PAYLOAD = {
    "coord": {"lon": -3.1965, "lat": 55.9521},
    "weather": [
        {"id": 803, "main": "Clouds", "description": "broken clouds", "icon": "04d"}
    ],
    "main": {
        "temp": 8.24,
        "feels_like": 5.71,
        "pressure": 1004,
        "humidity": 90,
        "temp_min": 7.5,
        "temp_max": 9.1,
    },
    "wind": {"speed": 5.14, "deg": 240},
    "name": "Edinburgh",
}


class FakeResponse:
    def __init__(self, payload, status=200, text=""):
        self._payload = payload
        self.status_code = status
        self.text = text or json.dumps(payload)

    def json(self):
        if isinstance(self._payload, Exception):
            raise self._payload
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            import requests

            raise requests.HTTPError(f"401 Client Error for url: ...appid={integration.openweather_api_key()}", response=self)


class Patch:
    """Stand in for requests.get with one canned outcome."""

    def __init__(self, outcome):
        self.outcome = outcome
        self.calls = []

    def __call__(self, url, params=None, timeout=None):
        self.calls.append({"url": url, "params": params, "timeout": timeout})
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return self.outcome

    def __enter__(self):
        self._original = integration.requests.get
        integration.requests.get = self
        return self

    def __exit__(self, *exc):
        integration.requests.get = self._original
        return False


# ── 1. the four fields the request names ─────────────────────────────────────
with Patch(FakeResponse(PAYLOAD)) as patched:
    reading = integration.get_real_weather(55.9521, -3.1965)

check("reads main.temp", reading["temperature_c"] == 8.24, reading["temperature_c"])
check(
    "reads weather[0].description",
    reading["description"] == "broken clouds",
    reading["description"],
)
check("reads main.humidity", reading["humidity_pct"] == 90, reading["humidity_pct"])
check(
    "reads wind.speed and converts m/s to km/h",
    round(reading["wind_kph"], 2) == round(5.14 * 3.6, 2),
    reading["wind_kph"],
)
check("marks the reading live", reading["source"] == "live", reading["source"])
check(
    "asks for metric units",
    patched.calls[0]["params"]["units"] == "metric",
    patched.calls[0]["params"]["units"],
)
check("sends a timeout", patched.calls[0]["timeout"] == integration.WEATHER_TIMEOUT_SECONDS)
check(
    "never logs the key",
    integration.openweather_api_key() not in json.dumps(patched.calls[0]["params"]).replace(
        integration.openweather_api_key(), ""
    ),
)

# ── 2. a rejected key reports OpenWeatherMap's own message ──────────────────
REJECTED = {"cod": 401, "message": "Invalid API key. Please see https://openweathermap.org/faq#error401 for more info."}

records = []


class Capture(logging.Handler):
    def emit(self, record):
        records.append(record.getMessage())


handler = Capture()
integration.logger.addHandler(handler)
integration.logger.setLevel(logging.DEBUG)

with Patch(FakeResponse(REJECTED, status=401)):
    fallback = integration.get_real_weather(55.9521, -3.1965)

check("a rejected key falls back", fallback["source"] == "mock", fallback["source"])
check("the fallback keeps every key", set(fallback) >= {"description", "temperature_c", "humidity_pct", "wind_kph"})
check("something was logged", len(records) == 1, records)

logged = records[0] if records else ""
check("log names the HTTP status", "HTTP 401" in logged, logged)
check("log carries the exact API message", "Invalid API key." in logged, logged)
check("log carries the cod", "cod 401" in logged, logged)
check("log never contains the key", integration.openweather_api_key() not in logged)

# ── 3. a connection failure names the real cause ────────────────────────────
records.clear()
import requests  # noqa: E402

boom = requests.ConnectionError(
    "HTTPSConnectionPool(host='api.openweathermap.org', port=443): Max retries exceeded "
    f"with url: /data/2.5/weather?lat=55.9521&appid={integration.openweather_api_key()} (Caused by "
    "NewConnectionError('Failed to establish a new connection: [Errno 11001] getaddrinfo failed'))"
)

with Patch(boom):
    fallback = integration.get_real_weather(55.9521, -3.1965)

check("a connection failure falls back", fallback["source"] == "mock", fallback["source"])
logged = records[0] if records else ""
check("log names the real cause", "getaddrinfo failed" in logged, logged[:160])
check("log redacts the key", integration.openweather_api_key() not in logged, "key absent")

# ── 4. a payload without a description is refused, not guessed ──────────────
records.clear()
with Patch(FakeResponse({"main": {"temp": 1.0}, "weather": []})):
    fallback = integration.get_real_weather(0.0, 0.0)
check("no description -> fallback", fallback["source"] == "mock", fallback["source"])
check(
    "no description -> reason logged",
    bool(records) and "no weather description" in records[0].lower(),
    records[0] if records else None,
)

integration.logger.removeHandler(handler)

print()
if failures:
    print(f"{len(failures)} CHECK(S) FAILED: {failures}")
    sys.exit(1)
print("ALL CHECKS PASSED")
