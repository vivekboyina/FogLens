import json
import os
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Callable

from src.common.cache import TTLCache
from src.common.validation import Coordinate, ProviderError, ValidationError, validate_coordinate

ALLOWED_OPEN_METEO_HOSTS = {"api.open-meteo.com"}


@dataclass(frozen=True)
class PointForecast:
    lat: float
    lon: float
    times: list[datetime]
    visibility_m: list[float | None]
    weather_codes: list[int | None] | None = None


_forecast_cache: TTLCache[list[PointForecast]] = TTLCache(ttl_seconds=300.0, max_entries=64)


def _get_open_meteo_base_url() -> str:
    raw = os.environ.get("OPEN_METEO_BASE_URL", "https://api.open-meteo.com").strip().rstrip("/")
    parsed = urllib.parse.urlparse(raw)
    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_OPEN_METEO_HOSTS:
        raise ProviderError("open-meteo", "Disallowed Open-Meteo host")
    return raw


def _default_http_get(url: str, timeout: float) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "FogLens-MVP/0.1"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _parse_utc_timestamp(raw: str) -> datetime:
    dt = datetime.fromisoformat(raw)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def fetch_visibility_forecasts(
    points: list[Coordinate],
    timeout_seconds: float = 5.0,
    http_get: Callable[[str, float], bytes] | None = None,
    use_cache: bool = True,
) -> list[PointForecast]:
    """Fetch batched hourly visibility forecasts in UTC from Open-Meteo."""
    if not points:
        raise ValidationError("At least one coordinate is required")

    validated = [validate_coordinate(p.lat, p.lon, f"points[{i}]") for i, p in enumerate(points)]
    cache_key = ";".join(f"{p.lat:.3f},{p.lon:.3f}" for p in validated)
    if use_cache:
        cached = _forecast_cache.get(cache_key)
        if cached is not None:
            return cached

    base_url = _get_open_meteo_base_url()
    lats = ",".join(f"{p.lat:.5f}" for p in validated)
    lons = ",".join(f"{p.lon:.5f}" for p in validated)
    url = (
        f"{base_url}/v1/forecast"
        f"?latitude={lats}&longitude={lons}"
        "&hourly=visibility,weather_code&timezone=UTC&forecast_days=2"
    )

    getter = http_get or _default_http_get
    try:
        raw_bytes = getter(url, timeout_seconds)
        payload = json.loads(raw_bytes.decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ProviderError("open-meteo", f"Forecast request failed: {exc}") from exc

    entries = payload if isinstance(payload, list) else [payload]
    if len(entries) != len(validated):
        raise ProviderError("open-meteo", "Unexpected batch response length")

    forecasts: list[PointForecast] = []
    for coord, entry in zip(validated, entries):
        hourly = entry.get("hourly") if isinstance(entry, dict) else None
        if not isinstance(hourly, dict):
            raise ProviderError("open-meteo", "Missing hourly forecast block")
        raw_times = hourly.get("time")
        raw_vis = hourly.get("visibility")
        raw_codes = hourly.get("weather_code")
        if not isinstance(raw_times, list) or not isinstance(raw_vis, list) or len(raw_times) != len(raw_vis):
            raise ProviderError("open-meteo", "Invalid hourly time/visibility arrays")
        if raw_codes is not None and (not isinstance(raw_codes, list) or len(raw_codes) != len(raw_times)):
            raw_codes = None

        times = [_parse_utc_timestamp(t) for t in raw_times]
        vis: list[float | None] = [
            None if v is None else float(v) for v in raw_vis
        ]
        codes = [int(v) if isinstance(v, int) and not isinstance(v, bool) else None for v in raw_codes] if raw_codes is not None else None
        forecasts.append(
            PointForecast(
                lat=coord.lat,
                lon=coord.lon,
                times=times,
                visibility_m=vis,
                weather_codes=codes,
            )
        )

    if use_cache:
        _forecast_cache.set(cache_key, forecasts)
    return forecasts


def interpolate_visibility(
    forecast: PointForecast,
    target_time: datetime,
) -> tuple[float | None, str]:
    """Interpolate visibility (meters) at target_time; never fabricate missing values."""
    if target_time.tzinfo is None:
        raise ValidationError("target_time must be timezone-aware")
    target_utc = target_time.astimezone(timezone.utc)

    times = forecast.times
    values = forecast.visibility_m
    if not times:
        return None, "missing"

    if target_utc < times[0] or target_utc > times[-1]:
        return None, "missing"

    for idx, t in enumerate(times):
        if t == target_utc:
            val = values[idx]
            return (val, "ok") if val is not None else (None, "missing")
        if t > target_utc:
            prev_t = times[idx - 1]
            prev_v = values[idx - 1]
            curr_v = values[idx]
            if prev_v is None or curr_v is None:
                return None, "missing"
            span = (t - prev_t).total_seconds()
            if span <= 0:
                return None, "missing"
            weight = (target_utc - prev_t).total_seconds() / span
            return prev_v + (curr_v - prev_v) * weight, "ok"

    return None, "missing"


def forecast_fog_status(forecast: PointForecast, target_time: datetime) -> str:
    """Use the nearest hourly WMO code; unknown if no code within 30 minutes."""
    if target_time.tzinfo is None:
        raise ValidationError("target_time must be timezone-aware")
    if not forecast.times or forecast.weather_codes is None:
        return "unavailable"
    target_utc = target_time.astimezone(timezone.utc)
    idx = min(range(len(forecast.times)), key=lambda i: abs(forecast.times[i] - target_utc))
    if abs(forecast.times[idx] - target_utc) > timedelta(minutes=30) or idx >= len(forecast.weather_codes):
        return "unavailable"
    code = forecast.weather_codes[idx]
    if code is None:
        return "unavailable"
    return "fog" if code in (45, 48) else "no_fog_code"

