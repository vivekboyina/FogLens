import logging
import time
from datetime import datetime, timedelta, timezone
from typing import Any

logger = logging.getLogger(__name__)

from src.common.http import error_response, json_response, parse_json_body
from src.common.validation import Coordinate, ProviderError, ValidationError, validate_coordinate
from src.repositories.reports_repo import ReportRecord, ReportsRepository, get_reports_repository
from src.services.open_meteo import fetch_visibility_forecasts
from src.services.optimizer import evaluate_departure_windows
from src.services.osrm import fetch_route, sample_route_points


def _parse_departure(raw: Any) -> datetime:
    if not isinstance(raw, str) or not raw.strip():
        raise ValidationError("departureAt must be an ISO-8601 timestamp")
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValidationError("Invalid departureAt format") from exc
    if dt.tzinfo is None:
        raise ValidationError("departureAt must be timezone-aware")
    now_utc = datetime.now(timezone.utc)
    if dt.astimezone(timezone.utc) > now_utc + timedelta(hours=24):
        raise ValidationError("departureAt must be within 24 hours")
    return dt.astimezone(timezone.utc)


def plan_handler(
    event: dict[str, Any],
    context: Any,
    repo: ReportsRepository | None = None,
) -> dict[str, Any]:
    """Handle POST /api/v1/plan."""
    try:
        body = parse_json_body(event)
        origin_raw = body.get("origin") or {}
        dest_raw = body.get("destination") or {}
        origin = validate_coordinate(origin_raw.get("lat"), origin_raw.get("lon"), "origin")
        dest = validate_coordinate(dest_raw.get("lat"), dest_raw.get("lon"), "destination")
        departure_utc = _parse_departure(body.get("departureAt"))
    except (ValueError, ValidationError) as exc:
        return error_response(400, "INVALID_INPUT", str(exc))

    try:
        t0 = time.monotonic()
        route = fetch_route(origin, dest, timeout_seconds=5.0)
        logger.info("plan_timing step=routing duration_ms=%.1f", (time.monotonic() - t0) * 1000.0)

        sampled = sample_route_points(route, max_points=12)

        t1 = time.monotonic()
        forecasts = fetch_visibility_forecasts(
            [Coordinate(p.lat, p.lon) for p in sampled],
            timeout_seconds=5.0,
        )
        logger.info("plan_timing step=forecast_fetching duration_ms=%.1f", (time.monotonic() - t1) * 1000.0)
    except ValidationError as exc:
        return error_response(400, "INVALID_INPUT", str(exc))
    except ProviderError as exc:
        return error_response(503, "PROVIDER_UNAVAILABLE", exc.message)

    now_utc = datetime.now(timezone.utc)
    nearby_reports: list[ReportRecord] = []
    t2 = time.monotonic()
    try:
        active_repo = repo or get_reports_repository()
        for pt in sampled:
            nearby_reports.extend(active_repo.list_nearby_reports(pt.lat, pt.lon, now=now_utc))
    except Exception:
        # Forecast-only operation when reports repository is unavailable
        nearby_reports = []
    logger.info("plan_timing step=report_lookup duration_ms=%.1f", (time.monotonic() - t2) * 1000.0)

    t3 = time.monotonic()
    windows, recommendation = evaluate_departure_windows(
        route=route,
        sampled=sampled,
        forecasts=forecasts,
        departure_utc=departure_utc,
        nearby_reports=nearby_reports,
        now_utc=now_utc,
    )
    logger.info("plan_timing step=optimization duration_ms=%.1f", (time.monotonic() - t3) * 1000.0)

    return json_response(
        200,
        {
            "route": {
                "geometry": route.geometry,
                "distanceMeters": route.distance_meters,
                "durationSeconds": route.duration_seconds,
            },
            "windows": windows,
            "recommendation": recommendation,
            "source": {"routing": "osrm", "weather": "open-meteo"},
            "generatedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

