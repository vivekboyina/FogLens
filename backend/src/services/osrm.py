import json
import os
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from typing import Callable

from src.common.cache import TTLCache
from src.common.validation import (
    Coordinate,
    ProviderError,
    ValidationError,
    haversine_meters,
    validate_coordinate,
)

MAX_ROUTE_DISTANCE_METERS = 250_000.0
ALLOWED_OSRM_HOSTS = {"router.project-osrm.org"}


@dataclass(frozen=True)
class RouteResult:
    geometry: list[list[float]]  # [[lon, lat], ...]
    distance_meters: float
    duration_seconds: float


@dataclass(frozen=True)
class SampledPoint:
    lat: float
    lon: float
    elapsed_seconds: float


_route_cache: TTLCache[RouteResult] = TTLCache(ttl_seconds=300.0, max_entries=128)


def _get_osrm_base_url() -> str:
    raw = os.environ.get("OSRM_BASE_URL", "https://router.project-osrm.org").strip().rstrip("/")
    parsed = urllib.parse.urlparse(raw)
    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_OSRM_HOSTS:
        raise ProviderError("osrm", "Disallowed OSRM host")
    return raw


def _default_http_get(url: str, timeout: float) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "FogLens-MVP/0.1"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def fetch_route(
    origin: Coordinate,
    destination: Coordinate,
    timeout_seconds: float = 5.0,
    http_get: Callable[[str, float], bytes] | None = None,
    use_cache: bool = True,
) -> RouteResult:
    """Fetch a driving route from OSRM for distinct origin and destination."""
    origin = validate_coordinate(origin.lat, origin.lon, "origin")
    destination = validate_coordinate(destination.lat, destination.lon, "destination")

    if origin.lat == destination.lat and origin.lon == destination.lon:
        raise ValidationError("origin and destination must be distinct")

    cache_key = f"{origin.lat:.4f},{origin.lon:.4f}->{destination.lat:.4f},{destination.lon:.4f}"
    if use_cache:
        cached = _route_cache.get(cache_key)
        if cached is not None:
            return cached

    base_url = _get_osrm_base_url()
    url = (
        f"{base_url}/route/v1/driving/"
        f"{origin.lon:.6f},{origin.lat:.6f};{destination.lon:.6f},{destination.lat:.6f}"
        "?overview=full&geometries=geojson"
    )

    getter = http_get or _default_http_get
    try:
        raw_bytes = getter(url, timeout_seconds)
        payload = json.loads(raw_bytes.decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, UnicodeDecodeError) as exc:
        raise ProviderError("osrm", f"Routing request failed: {exc}") from exc

    if payload.get("code") != "Ok" or not payload.get("routes"):
        raise ProviderError("osrm", "No route returned by OSRM")

    route = payload["routes"][0]
    geometry = route.get("geometry", {}).get("coordinates")
    distance = route.get("distance")
    duration = route.get("duration")

    if not isinstance(geometry, list) or len(geometry) < 2:
        raise ProviderError("osrm", "Invalid route geometry")
    if not isinstance(distance, (int, float)) or not isinstance(duration, (int, float)):
        raise ProviderError("osrm", "Invalid route distance or duration")
    if float(distance) > MAX_ROUTE_DISTANCE_METERS:
        raise ValidationError("Route exceeds 250 km MVP limit")

    result = RouteResult(
        geometry=[[float(pt[0]), float(pt[1])] for pt in geometry],
        distance_meters=float(distance),
        duration_seconds=float(duration),
    )
    if use_cache:
        _route_cache.set(cache_key, result)
    return result


def sample_route_points(route: RouteResult, max_points: int = 12) -> list[SampledPoint]:
    """Sample up to max_points evenly spaced points along route geometry including endpoints."""
    if max_points < 2:
        raise ValidationError("max_points must be at least 2")

    coords = [Coordinate(lat=pt[1], lon=pt[0]) for pt in route.geometry]
    if len(coords) < 2:
        raise ValidationError("Route geometry must contain at least 2 points")

    cumulative: list[float] = [0.0]
    for i in range(1, len(coords)):
        cumulative.append(cumulative[-1] + haversine_meters(coords[i - 1], coords[i]))

    total_length = cumulative[-1]
    if total_length <= 0.0:
        return [
            SampledPoint(lat=coords[0].lat, lon=coords[0].lon, elapsed_seconds=0.0),
            SampledPoint(lat=coords[-1].lat, lon=coords[-1].lon, elapsed_seconds=route.duration_seconds),
        ]

    sampled: list[SampledPoint] = []
    seg_idx = 0
    for i in range(max_points):
        fraction = i / (max_points - 1)
        target_dist = fraction * total_length

        while seg_idx < len(cumulative) - 2 and cumulative[seg_idx + 1] < target_dist:
            seg_idx += 1

        seg_start = cumulative[seg_idx]
        seg_end = cumulative[seg_idx + 1]
        seg_len = seg_end - seg_start
        local_t = 0.0 if seg_len <= 0.0 else (target_dist - seg_start) / seg_len
        local_t = max(0.0, min(1.0, local_t))

        a = coords[seg_idx]
        b = coords[seg_idx + 1]
        lat = a.lat + (b.lat - a.lat) * local_t
        lon = a.lon + (b.lon - a.lon) * local_t
        sampled.append(
            SampledPoint(
                lat=lat,
                lon=lon,
                elapsed_seconds=route.duration_seconds * fraction,
            )
        )

    return sampled

