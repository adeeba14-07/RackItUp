import os

import requests
from adaption import Adaption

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


# OpenWeatherMap current conditions. The key lives only in the environment, so it
# is never committed; without it the live lookup is skipped and the mock is used.
OPENWEATHER_URL = "https://api.openweathermap.org/data/2.5/weather"
OPENWEATHER_API_KEY = os.environ.get("OPENWEATHER_API_KEY")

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
    if not OPENWEATHER_API_KEY:
        raise WeatherLookupError("OPENWEATHER_API_KEY is not set, so live weather is unavailable.")

    try:
        response = requests.get(
            OPENWEATHER_URL,
            params={"lat": lat, "lon": lon, "units": "metric", "appid": OPENWEATHER_API_KEY},
            timeout=WEATHER_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        payload = response.json()
    except requests.HTTPError as error:
        # The HTTPError message embeds the full URL, key included, so only the
        # status code is carried into the exception.
        status = error.response.status_code if error.response is not None else "unknown"
        raise WeatherLookupError(f"OpenWeatherMap rejected the request (HTTP {status}).") from error
    except requests.RequestException as error:
        # Timeouts and connection errors: report the type, never the URL.
        raise WeatherLookupError(f"OpenWeatherMap could not be reached: {type(error).__name__}.") from error
    except ValueError as error:  # requests' JSON decode errors are ValueErrors
        raise WeatherLookupError("OpenWeatherMap returned a non-JSON response.") from error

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
    except WeatherLookupError:
        return fallback_weather()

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