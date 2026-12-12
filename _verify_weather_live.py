"""Checks that the OpenWeatherMap key is found, used, and explained when it fails."""

import logging
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import integration  # noqa: E402

failures = []


def check(name, passed, detail=""):
    print(("PASS  " if passed else "FAIL  ") + name + (f"  [{detail}]" if detail else ""))
    if not passed:
        failures.append(name)


class Capture(logging.Handler):
    def __init__(self):
        super().__init__()
        self.messages = []

    def emit(self, record):
        self.messages.append(record.getMessage())


capture = Capture()
integration.logger.addHandler(capture)
integration.logger.setLevel(logging.WARNING)

# ── 1. the key is found without the shell exporting it ───────────────────────
check("key resolved from the project's .env files", bool(integration.openweather_api_key()))
check("the .env loader ran at import", isinstance(integration.LOADED_ENV_KEYS, list))
check("frontend/.env.local is one of the files read",
      any("frontend" in str(p) for p in integration.ENV_FILES))

# ── 2. os.environ.get is read per call, not frozen at import ─────────────────
before = integration.openweather_api_key()
os.environ["OPENWEATHER_API_KEY"] = "a-different-key-set-after-import"
check("a key set after import is picked up", integration.openweather_api_key() == "a-different-key-set-after-import")
os.environ["OPENWEATHER_API_KEY"] = before

# ── 3. the live path really reaches OpenWeatherMap ───────────────────────────
live = integration.get_real_weather(56.0004, -3.3884)
check("live reading is flagged as live", live["source"] == "live", live["source"])
check("live reading carries a description", bool(live["description"]), live["description"])
check("live reading carries numbers", live["temperature_c"] is not None and live["wind_kph"] is not None,
      f"{live['temperature_c']}C, {live['humidity_pct']}%, {live['wind_kph']}kph")
check("nothing was logged for a successful call", not capture.messages, str(capture.messages))

# ── 4. a rejected key logs the exact error and falls back ────────────────────
capture.messages.clear()
os.environ["OPENWEATHER_API_KEY"] = "0" * 32
rejected = integration.get_real_weather(56.0004, -3.3884)
check("a rejected key falls back to mock", rejected["source"] == "mock", rejected["source"])
check("the fallback still has the full shape",
      set(rejected) == {"description", "temperature_c", "humidity_pct", "wind_kph", "source"},
      str(sorted(rejected)))
check("the exact error is logged", len(capture.messages) == 1, str(capture.messages))
logged = capture.messages[0] if capture.messages else ""
check("the log names the status code", "HTTP 401" in logged, logged)
check("the log never contains the key", "0" * 32 not in logged)

# ── 5. a missing key explains itself instead of guessing ────────────────────
capture.messages.clear()
del os.environ["OPENWEATHER_API_KEY"]
missing = integration.get_real_weather(56.0004, -3.3884)
check("a missing key falls back to mock", missing["source"] == "mock", missing["source"])
check("the log names the missing variable", any("OPENWEATHER_API_KEY is not set" in m for m in capture.messages),
      str(capture.messages))

print()
print(f"ALL CHECKS PASSED ({len(failures) == 0})" if not failures else f"{len(failures)} FAILED: {failures}")
sys.exit(1 if failures else 0)
