from datetime import datetime, timedelta, timezone
from typing import Any

from src.common.validation import Coordinate
from src.repositories.reports_repo import ReportRecord
from src.services.intelligence import detect_discrepancy, summarize_segment_observations
from src.services.open_meteo import PointForecast, forecast_fog_status, interpolate_visibility
from src.services.osrm import RouteResult, SampledPoint

WINDOW_OFFSETS_MINUTES = (0, 60, 120)
LOW_VISIBILITY_THRESHOLD_M = 500.0
MIN_ELIGIBLE_COVERAGE = 0.8


def evaluate_departure_windows(
    route: RouteResult,
    sampled: list[SampledPoint],
    forecasts: list[PointForecast],
    departure_utc: datetime,
    nearby_reports: list[ReportRecord] | None = None,
    now_utc: datetime | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any] | None]:
    """Compare 0, 60, and 120 minute departure windows and return (windows, recommendation)."""
    now = (now_utc or datetime.now(timezone.utc)).astimezone(timezone.utc)
    reports = nearby_reports or []
    seg_duration_min = (route.duration_seconds / 60.0) / max(1, len(sampled))
    windows: list[dict[str, Any]] = []

    for offset_min in WINDOW_OFFSETS_MINUTES:
        win_dep = departure_utc + timedelta(minutes=offset_min)
        segments: list[dict[str, Any]] = []
        valid_count = 0
        min_vis: float | None = None
        low_vis_minutes = 0.0
        discrepancy_count = 0

        for pt, fc in zip(sampled, forecasts):
            passage_at = win_dep + timedelta(seconds=pt.elapsed_seconds)
            vis_m, status = interpolate_visibility(fc, passage_at)
            fog_status = forecast_fog_status(fc, passage_at)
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
                    reports,
                    now=now,
                )
                discrepancy = detect_discrepancy(vis_m, obs_summary)
                if discrepancy is not None:
                    discrepancy_count += 1

            segments.append(
                {
                    "lat": pt.lat,
                    "lon": pt.lon,
                    "passageAt": passage_at.isoformat(),
                    "forecastVisibilityM": vis_m,
                    "forecastStatus": status,
                    "forecastFogStatus": fog_status,
                    "observationSummary": obs_summary,
                    "discrepancy": discrepancy,
                }
            )

        coverage = round(valid_count / len(sampled), 3) if sampled else 0.0
        eligible = coverage >= MIN_ELIGIBLE_COVERAGE
        windows.append(
            {
                "offsetMinutes": offset_min,
                "departureAt": win_dep.isoformat(),
                "coverage": coverage,
                "eligible": eligible,
                "minimumForecastVisibilityM": round(min_vis, 1) if min_vis is not None else None,
                "lowVisibilityExposureMinutes": round(low_vis_minutes, 1),
                "discrepancyCount": discrepancy_count if offset_min == 0 else None,
                "segments": segments,
            }
        )

    eligible_windows = [w for w in windows if w["eligible"]]
    if not eligible_windows:
        return windows, None

    ranked = sorted(
        eligible_windows,
        key=lambda w: (w["lowVisibilityExposureMinutes"], w["offsetMinutes"]),
    )
    for rank_idx, win in enumerate(ranked, start=1):
        win["rank"] = rank_idx

    best = ranked[0]
    tied = [
        w["offsetMinutes"]
        for w in ranked[1:]
        if w["lowVisibilityExposureMinutes"] == best["lowVisibilityExposureMinutes"]
    ]

    reasons = [
        f"Lowest modelled low-visibility (<500 m) exposure ({best['lowVisibilityExposureMinutes']} min) among windows with >=80% forecast coverage."
    ]
    if tied:
        reasons.append(f"Tied on modelled exposure with +{', +'.join(str(t) for t in tied)} min window(s); earliest eligible window selected.")
    if best["offsetMinutes"] == 0 and (best["discrepancyCount"] or 0) > 0:
        reasons.append("Current community observations disagree with the forecast on one or more segments.")

    limitations = [
        "Forecasts are regional model estimates, not road-level visibility sensors.",
        "Advisory comparison only; does not guarantee safe driving conditions.",
        "Community observations apply only to current conditions and are not projected into future windows.",
    ]

    recommendation = {
        "departureAt": best["departureAt"],
        "offsetMinutes": best["offsetMinutes"],
        "isTied": len(tied) > 0,
        "tiedOffsetsMinutes": tied,
        "reasons": reasons,
        "limitations": limitations,
    }
    return windows, recommendation

