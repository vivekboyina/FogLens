import math
from dataclasses import dataclass


class ValidationError(ValueError):
    """Raised when caller-supplied coordinates or parameters are invalid."""


class ProviderError(RuntimeError):
    """Raised when an upstream routing or weather provider fails or is unavailable."""

    def __init__(self, provider: str, message: str) -> None:
        super().__init__(f"{provider}: {message}")
        self.provider = provider
        self.message = message


@dataclass(frozen=True)
class Coordinate:
    lat: float
    lon: float


def validate_coordinate(lat: float, lon: float, label: str = "coordinate") -> Coordinate:
    """Validate finite WGS84 latitude/longitude bounds."""
    if isinstance(lat, bool) or isinstance(lon, bool):
        raise ValidationError(f"{label} must be numeric")
    try:
        lat_f = float(lat)
        lon_f = float(lon)
    except (TypeError, ValueError) as exc:
        raise ValidationError(f"{label} must be numeric") from exc

    if not (math.isfinite(lat_f) and math.isfinite(lon_f)):
        raise ValidationError(f"{label} must be finite")
    if not (-90.0 <= lat_f <= 90.0):
        raise ValidationError(f"{label} latitude must be between -90 and 90")
    if not (-180.0 <= lon_f <= 180.0):
        raise ValidationError(f"{label} longitude must be between -180 and 180")
    return Coordinate(lat=lat_f, lon=lon_f)


def haversine_meters(a: Coordinate, b: Coordinate) -> float:
    """Great-circle distance between two coordinates in meters."""
    r = 6_371_000.0
    phi1 = math.radians(a.lat)
    phi2 = math.radians(b.lat)
    dphi = math.radians(b.lat - a.lat)
    dlambda = math.radians(b.lon - a.lon)
    h = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    return 2.0 * r * math.asin(min(1.0, math.sqrt(h)))

