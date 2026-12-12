"""Reproduction for the reported crash in backend.main.current_weather.

The traceback was `TypeError: 'str' object is not a mapping` at the line that
merges the weather lookup result. A lookup that answers with a bare description
string (an older build of get_real_weather did exactly that, and a long-running
process keeps the module it imported) must not take the whole endpoint down.

Run from the repository root:  python _repro_weather.py
"""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

import backend.main as main  # noqa: E402
import integration  # noqa: E402
from integration import WeatherLookupError  # noqa: E402

failures = []


def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + (f"  -> {detail}" if detail else ""))
    if not ok:
        failures.append(name)


# 1. The reported failure: the lookup answers with a bare string.
main.get_real_weather = lambda lat, lon: "heavy rain"
try:
    weather = main.current_weather(56.0004, -3.3884)
except TypeError as error:
    check("string reading does not raise", False, f"TypeError: {error}")
    weather = {}

check("string reading is a dict", isinstance(weather, dict), type(weather).__name__)
check("string reading keeps the description", weather.get("description") == "heavy rain", weather)
check(
    "string reading has the numeric keys",
    set(weather) >= {"description", "temperature_c", "humidity_pct", "wind_kph", "source"},
    sorted(weather),
)
check("string reading counts as live", weather.get("source") == "live", weather.get("source"))

# The response model has to accept it, otherwise /analyze still 500s.
try:
    model = main.Weather(**weather)
    check("response model accepts it", model.description == "heavy rain", model)
except Exception as error:  # noqa: BLE001 - any validation error is a failure here
    check("response model accepts it", False, f"{type(error).__name__}: {error}")

# 2. A proper dict reading still passes straight through.
main.get_real_weather = lambda lat, lon: {
    "description": "light rain",
    "temperature_c": 5.05,
    "humidity_pct": 98,
    "wind_kph": 3.708,
}
dict_weather = main.current_weather(56.0004, -3.3884)
check("dict reading keeps its numbers", dict_weather.get("temperature_c") == 5.05, dict_weather)
check("dict reading is live", dict_weather.get("source") == "live", dict_weather.get("source"))

# 3. A failed lookup still falls back to the mock sentence.
def boom(lat, lon):
    raise WeatherLookupError("offline")


main.get_real_weather = boom
mock_weather = main.current_weather(56.0004, -3.3884)
check("lookup failure falls back to mock", mock_weather.get("source") == "mock", mock_weather)
check("mock fallback still has a description", bool(mock_weather.get("description")), mock_weather)

# 4. get_real_weather must never hand back a bare string or raise at its caller:
#    an unreachable API yields a fallback dict carrying the same keys.
def unreachable(*args, **kwargs):
    raise integration.requests.ConnectionError("network is down")


original_get = integration.requests.get
integration.requests.get = unreachable
try:
    offline = integration.get_real_weather(56.0004, -3.3884)
except WeatherLookupError as error:
    check("offline lookup returns a dict instead of raising", False, f"WeatherLookupError: {error}")
    offline = {}
finally:
    integration.requests.get = original_get

check("offline lookup is a dict", isinstance(offline, dict), type(offline).__name__)
check(
    "offline lookup has every weather key",
    set(offline) >= {"description", "temperature_c", "humidity_pct", "wind_kph"},
    sorted(offline),
)
check("offline lookup keeps the numbers unknown", offline.get("temperature_c") is None, offline.get("temperature_c"))
check("offline lookup marks itself as mock", offline.get("source") == "mock", offline.get("source"))
check("offline lookup still has a description", bool(offline.get("description")), offline.get("description"))

# The whole point: a caller can merge it without a TypeError.
check("offline reading merges cleanly", {**offline}.get("source") == "mock", offline)

print()
print("ALL CHECKS PASSED" if not failures else f"{len(failures)} CHECK(S) FAILED: {failures}")
sys.exit(1 if failures else 0)
