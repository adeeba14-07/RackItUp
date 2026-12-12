import logging
import os
from pathlib import Path

import requests
from adaption import Adaption

logger = logging.getLogger("cracksight.weather")

_client = None  # Built on first use by _get_client().

def _get_client() -> Adaption:
    """Build the Adaption client on first use.

    Constructing it at import time made this whole module unimportable without
    ADAPTION_API_KEY, which took the API down before it could fall back.
    """
    global _client
    if _client is None:
        _client = Adaption(api_key=os.environ.get("ADAPTION_API_KEY"))
    return _client

def get_weather_mock():
    """For the hackathon, we use mock weather to save API limits. 
    In production, plug in OpenWeatherMap API here."""
    return "140mm rain last week, coastal, high traffic"


# OpenWeatherMap current conditions. The key is never committed: it comes from the
# environment, or from one of the .env files that load_env_files() reads below.
OPENWEATHER_URL = "https://api.openweathermap.org/data/2.5/weather"
ENV_FILE_HINT = ".env, .env.local or frontend/.env.local"

# Where the backend looks for settings the shell did not provide. The dashboard
# keeps its secrets in frontend/.env.local, so the API reads that file too rather
# than the same key having to be configured twice.
ENV_FILES = (
    Path(__file__).resolve().parent / ".env",
    Path(__file__).resolve().parent / ".env.local",
    Path(__file__).resolve().parent / "frontend" / ".env.local",
)


def load_env_files() -> list[str]:
    """Fill ``os.environ`` from the project's .env files, never overriding it.

    A value already present in the real environment always wins, so exporting
    ``OPENWEATHER_API_KEY`` in the shell still beats whatever a file holds.

    Returns:
        The names of the keys that were loaded, for logging. Values are never
        returned, logged or echoed anywhere.
    """
    loaded: list[str] = []
    for path in ENV_FILES:
        try:
            lines = path.read_text(encoding="utf-8").splitlines()
        except (OSError, UnicodeDecodeError):
            continue
        for line in lines:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            key = key.strip()
            if not key or key in os.environ:
                continue
            os.environ[key] = value.strip().strip('"').strip("'")
            loaded.append(key)
    return loaded


# Runs at import, so the key is available however the server was started —
# including a bare `uvicorn backend.main:app` from a shell with nothing exported.
LOADED_ENV_KEYS = load_env_files()


def openweather_api_key() -> str:
    """The OpenWeatherMap key, read at call time instead of cached at import.

    A module-level constant froze whatever the environment held when the module
    was first imported. Setting the key afterwards, or restarting uvicorn from a
    shell that had not exported it, therefore kept the live lookup switched off
    with no visible reason. Reading it per call removes that whole trap.
    """
    return (os.environ.get("OPENWEATHER_API_KEY") or "").strip()

# A stalled weather call must not hold up the whole /analyze response.
WEATHER_TIMEOUT_SECONDS = 8


class WeatherLookupError(RuntimeError):
    """Raised when the live weather lookup cannot produce a description."""


def _number(value, cast, scale: float = 1.0):
    """Convert an optional numeric payload field, returning None when unusable."""
    if value is None:
        return None
    try:
        return cast(float(value) * scale)
    except (TypeError, ValueError):
        return None


def _redact(text: str) -> str:
    """Remove the API key from a message before it reaches a log or a user.

    ``requests`` builds its exception text out of the request URL, and that URL
    carries ``appid=<key>``, so printing the raw text would print the secret.
    """
    key = openweather_api_key()
    return text.replace(key, "***") if key else text


def _api_error_detail(response) -> str:
    """OpenWeatherMap's own explanation for a refused call.

    A rejected key answers ``{"cod": 401, "message": "Invalid API key..."}``,
    which names the real problem; the status code alone does not.
    """
    if response is None:
        return "no response"
    try:
        payload = response.json()
    except ValueError:
        body = (response.text or "").strip()
        return _redact(body)[:200] if body else "no response body"
    if isinstance(payload, dict) and payload.get("message"):
        code = payload.get("cod")
        return f"{payload['message']}" + (f" (cod {code})" if code is not None else "")
    return _redact(str(payload))[:200]


def fallback_weather() -> dict:
    """The stand-in reading used when the live lookup cannot answer.

    Carries every key a real reading has, so a caller can merge it without
    checking the type, and flags itself as ``"mock"`` so the dashboard never
    presents it as a live observation.
    """
    return {
        "description": get_weather_mock(),
        "temperature_c": None,
        "humidity_pct": None,
        "wind_kph": None,
        "source": "mock",
    }


def _fetch_weather(lat: float, lon: float) -> dict:
    """Call OpenWeatherMap and return the reading, raising when it is unusable.

    Returns:
        The conditions at that point, ready to merge into the API response:
        ``{"description", "temperature_c", "humidity_pct", "wind_kph", "source"}``.
        The numeric fields are ``None`` when OpenWeatherMap omits them.

    Raises:
        WeatherLookupError: The API was unreachable, rejected the key, timed
            out, or answered without a usable description.
    """
    key = openweather_api_key()
    if not key:
        raise WeatherLookupError(
            f"OPENWEATHER_API_KEY is not set: nothing in the environment and nothing in {ENV_FILE_HINT}."
        )

    try:
        response = requests.get(
            OPENWEATHER_URL,
            params={"lat": lat, "lon": lon, "units": "metric", "appid": key},
            timeout=WEATHER_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        payload = response.json()
    except requests.HTTPError as error:
        # requests puts the whole URL - key included - in its own message, so the
        # explanation is taken from OpenWeatherMap's error body instead.
        status = error.response.status_code if error.response is not None else "unknown"
        raise WeatherLookupError(
            f"OpenWeatherMap rejected the request (HTTP {status}): {_api_error_detail(error.response)}"
        ) from error
    except requests.RequestException as error:
        # Timeouts, DNS and refused connections: the text names the real cause,
        # with the key stripped back out of the URL it embeds.
        raise WeatherLookupError(f"OpenWeatherMap could not be reached: {_redact(str(error))}") from error
    except ValueError as error:  # requests' JSON decode errors are ValueErrors
        raise WeatherLookupError(f"OpenWeatherMap returned a non-JSON response: {error}") from error

    if not isinstance(payload, dict):
        raise WeatherLookupError("OpenWeatherMap returned an unexpected payload.")

    conditions = payload.get("weather") or []
    description = conditions[0].get("description") if conditions and isinstance(conditions[0], dict) else None
    if not description:
        raise WeatherLookupError("OpenWeatherMap response had no weather description.")

    main = payload.get("main") or {}
    wind = payload.get("wind") or {}

    return {
        "description": str(description),
        "temperature_c": _number(main.get("temp"), float),
        "humidity_pct": _number(main.get("humidity"), int),
        # OpenWeatherMap reports wind in m/s; the dashboard speaks km/h.
        "wind_kph": _number(wind.get("speed"), float, scale=3.6),
        "source": "live",
    }


def get_real_weather(lat: float, lon: float) -> dict:
    """Return the current conditions at ``lat``/``lon``, never raising.

    Always answers with a dict carrying ``description``, ``temperature_c``,
    ``humidity_pct``, ``wind_kph`` and ``source``. When the live lookup cannot
    produce a reading, ``fallback_weather()`` is returned instead — same keys,
    unknown numbers, ``source`` set to ``"mock"``.

    This is the contract callers rely on: the result is a dict, so it can be
    merged straight into a response. An earlier build returned the bare
    description string here, and unpacking that raised
    ``TypeError: 'str' object is not a mapping`` and took ``/analyze`` down.
    """
    try:
        return _fetch_weather(lat, lon)
    except WeatherLookupError as error:
        # Log the exact reason instead of falling back silently. A mock reading
        # differs from a live one only in `source`, so a quiet fallback is what
        # made "why is the weather still fake?" hard to answer.
        logger.error("Live weather failed at %s,%s - %s (serving the mock reading)", lat, lon, error)
        return fallback_weather()


# Open-Meteo's geocoder turns the place name the inspector typed into the
# coordinates the weather lookup needs. It takes no API key, and it is kept
# separate from the weather call so "no such place" and "service is down" stay
# distinguishable.
GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search"
GEOCODE_TIMEOUT_SECONDS = 8


class GeocodeLookupError(RuntimeError):
    """Raised when a place name could not be turned into coordinates."""


def geocode_location(place: str) -> dict | None:
    """Resolve a place name to coordinates using Open-Meteo's geocoder.

    Returns:
        ``{"name", "country", "latitude", "longitude"}`` for the best match, or
        ``None`` when the geocoder knows no such place. "Nothing matched" is not
        an error: it means the caller should ask the user to fix the name.

    Raises:
        GeocodeLookupError: The geocoder was unreachable, timed out, or answered
            with something unusable.
    """
    place = place.strip()
    if not place:
        return None

    try:
        response = requests.get(
            GEOCODE_URL,
            params={"name": place, "count": 1, "language": "en", "format": "json"},
            timeout=GEOCODE_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        payload = response.json()
    except requests.HTTPError as error:
        status = error.response.status_code if error.response is not None else "unknown"
        raise GeocodeLookupError(f"The geocoder rejected the request (HTTP {status}).") from error
    except requests.RequestException as error:
        raise GeocodeLookupError(f"The geocoder could not be reached: {type(error).__name__}.") from error
    except ValueError as error:  # requests' JSON decode errors are ValueErrors
        raise GeocodeLookupError("The geocoder returned a non-JSON response.") from error

    if not isinstance(payload, dict):
        raise GeocodeLookupError("The geocoder returned an unexpected payload.")

    # Open-Meteo omits "results" altogether when nothing matches.
    results = payload.get("results") or []
    if not results or not isinstance(results[0], dict):
        return None

    best = results[0]
    try:
        latitude = float(best["latitude"])
        longitude = float(best["longitude"])
    except (KeyError, TypeError, ValueError) as error:
        raise GeocodeLookupError("The geocoder returned a match without coordinates.") from error

    return {
        "name": str(best.get("name") or place),
        "country": str(best.get("country") or ""),
        "latitude": latitude,
        "longitude": longitude,
    }


def calculate_severity(detections: list[dict], image_width: int = 1920, image_height: int = 1080) -> dict:
    """Takes the YOLO output and calculates severity based on bounding box size."""
    severe_count = 0
    mod_count = 0
    minor_count = 0
    
    frame_area = image_width * image_height
    
    for det in detections:
        x1, y1, x2, y2 = det["bbox"]
        box_area = (x2 - x1) * (y2 - y1)
        
        # Calculate the percentage of the frame the crack takes up
        ratio = box_area / frame_area
        
        # These thresholds are rough estimates. You can tweak them.
        if ratio > 0.05: 
            severe_count += 1
        elif ratio > 0.01:
            mod_count += 1
        else:
            minor_count += 1
            
    return {"severe": severe_count, "moderate": mod_count, "minor": minor_count}

def format_prompt(structure_type: str, severity_dict: dict, weather_str: str) -> str:
    """Formats the data into the exact string Adaption was trained on."""
    crack_str = []
    if severity_dict["severe"] > 0: crack_str.append(f"Severe ({severity_dict['severe']} locations)")
    if severity_dict["moderate"] > 0: crack_str.append(f"Moderate ({severity_dict['moderate']} locations)")
    if severity_dict["minor"] > 0: crack_str.append(f"Minor ({severity_dict['minor']} locations)")
    
    if not crack_str:
        crack_str = ["No visible cracks"]
        
    final_crack_text = ", ".join(crack_str)
    return f"Structure: {structure_type}. Crack Severity: {final_crack_text}. Weather: {weather_str}."

def get_risk_assessment(structure_type: str, yolo_detections: list[dict]):
    """The main function Person 4 will call."""
    weather = get_weather_mock()
    severity = calculate_severity(yolo_detections)
    prompt = format_prompt(structure_type, severity, weather)
    
    print(f"Prompt being sent to Adaption: {prompt}")
    
    try:
        # REPLACE 'YOUR_MODEL_ID' with the ID from your Adaption dashboard
        response = _get_client().completions.create(
            model="YOUR_MODEL_ID", 
            prompt=prompt,
            max_tokens=100
        )
        return response.choices[0].text
    except Exception as e:
        print(f"Adaption failed: {e}. Using fallback.")
        return fallback_rules(severity, weather)

def fallback_rules(severity: dict, weather: str):
    severe = severity["severe"]
    has_rain = "rain" in weather.lower() or "mm" in weather
    
    if severe > 0 and has_rain:
        return "Priority: Urgent. Reason: Severe cracks combined with heavy rain. Action: Inspect within 48 hours."
    elif severe > 0:
        return "Priority: High. Reason: Severe structural cracking requires immediate attention. Action: Inspect within 7 days."
    elif severity["moderate"] > 0:
        return "Priority: Medium. Reason: Moderate cracks detected. Action: Schedule inspection within 30 days."
    else:
        return "Priority: Low. Reason: Minor or no cracks observed. Action: Monitor during next routine inspection."

# --- TEST BLOCK (Simulating exactly what her script returns) ---
if __name__ == "__main__":
    mock_yolo_output = [
        {"bbox": [100.5, 200.0, 700.0, 800.0], "confidence": 0.87, "class_id": 0, "class_name": "crack"},
        {"bbox": [300.0, 400.0, 350.0, 450.0], "confidence": 0.92, "class_id": 0, "class_name": "crack"}
    ]
    
    result = get_risk_assessment(structure_type="Road Bridge", yolo_detections=mock_yolo_output)
    print("\n--- Adaption Brain Output ---")
    print(result)