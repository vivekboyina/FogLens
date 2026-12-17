from datetime import datetime, timedelta, timezone
from typing import Any

from src.common.http import error_response, json_response, parse_json_body
from src.common.validation import Coordinate, ProviderError, ValidationError, validate_coordinate
from src.repositories.reports_repo import ReportRecord, ReportsRepository, get_reports_repository
from src.services.intelligence import detect_discrepancy, summarize_segment_observations
from src.services.open_meteo import fetch_visibility_forecasts, interpolate_visibility
from src.services.osrm import fetch_route, sample_route_points

WINDOW_OFFSETS_MINUTES = (0, 60, 120)
LOW_VISIBILITY_THRESHOLD_M = 500.0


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
        route = fetch_route(origin, dest)
        sampled = sample_route_points(route, max_points=12)
        forecasts = fetch_visibility_forecasts([Coordinate(p.lat, p.lon) for p in sampled])
    except ValidationError as exc:
        return error_response(400, "INVALID_INPUT", str(exc))
    except ProviderError as exc:
        return error_response(503, "PROVIDER_UNAVAILABLE", exc.message)

    seg_duration_min = (route.duration_seconds / 60.0) / max(1, len(sampled))
    now_utc = datetime.now(timezone.utc)
    nearby_reports: list[ReportRecord] = []
    try:
        active_repo = repo or get_reports_repository()
        for pt in sampled:
            nearby_reports.extend(active_repo.list_nearby_reports(pt.lat, pt.lon, now=now_utc))
    except Exception:
        # Forecast-only operation when reports repository is unavailable
        nearby_reports = []

    windows: list[dict[str, Any]] = []

    for offset_min in WINDOW_OFFSETS_MINUTES:
        win_dep = departure_utc + timedelta(minutes=offset_min)
        segments: list[dict[str, Any]] = []
        valid_count = 0
        min_vis: float | None = None
        low_vis_minutes = 0.0

        for pt, fc in zip(sampled, forecasts):
            passage_at = win_dep + timedelta(seconds=pt.elapsed_seconds)
            vis_m, status = interpolate_visibility(fc, passage_at)
            if vis_m is not None:
                valid_count += 1
                min_vis = vis_m if min_vis is None else min(min_vis, vis_m)
                if vis_m < LOW_VISIBILITY_THRESHOLD_M:
                    low_vis_minutes += seg_duration_min

            obs_summary = None
            discrepancy = None
            if offset_min == 0:
                obs_summary = summarize_segment_observations(
                    Coordinate(pt.lat, pt.lon),
                    nearby_reports,
                    now=now_utc,
                )
                discrepancy = detect_discrepancy(vis_m, obs_summary)

            segments.append(
                {
                    "lat": pt.lat,
                    "lon": pt.lon,
                    "passageAt": passage_at.isoformat(),
                    "forecastVisibilityM": vis_m,
                    "forecastStatus": status,
                    "observationSummary": obs_summary,
                    "discrepancy": discrepancy,
                }
            )

        coverage = valid_count / len(sampled) if sampled else 0.0
        windows.append(
            {
                "departureAt": win_dep.isoformat(),
                "coverage": round(coverage, 3),
                "minimumForecastVisibilityM": min_vis,
                "lowVisibilityExposureMinutes": round(low_vis_minutes, 1),
                "segments": segments,
            }
        )

    eligible = [w for w in windows if w["coverage"] >= 0.8]
    recommendation = None
    if eligible:
        best = min(eligible, key=lambda w: (w["lowVisibilityExposureMinutes"], w["departureAt"]))
        recommendation = {
            "departureAt": best["departureAt"],
            "reason": "Lowest modelled low-visibility exposure among windows with >=80% coverage (advisory only).",
        }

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

