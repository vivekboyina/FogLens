from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from src.common.validation import Coordinate, haversine_meters
from src.repositories.reports_repo import ReportRecord

BAND_ORDINAL: dict[str, int] = {
    "lt100": 0,
    "100to199": 1,
    "200to499": 2,
    "500to999": 3,
    "gte1000": 4,
}


def forecast_meters_to_band(visibility_m: float | None) -> str | None:
    """Map modelled visibility in meters to an ordinal band for comparison only."""
    if visibility_m is None:
        return None
    if visibility_m < 100.0:
        return "lt100"
    if visibility_m < 200.0:
        return "100to199"
    if visibility_m < 500.0:
        return "200to499"
    if visibility_m < 1000.0:
        return "500to999"
    return "gte1000"


def _freshness_weight(age_minutes: float) -> float:
    return max(0.0, 1.0 - (age_minutes / 60.0))


def _distance_weight(distance_m: float) -> float:
    return max(0.0, 1.0 - (distance_m / 5000.0))


def _accuracy_weight(accuracy_m: float | None) -> float:
    if accuracy_m is None:
        return 0.85
    if accuracy_m <= 50.0:
        return 1.0
    return max(0.5, min(1.0, 1.0 - (accuracy_m - 50.0) / 900.0))


@dataclass(frozen=True)
class WeightedObservation:
    report: ReportRecord
    age_minutes: float
    distance_m: float
    weight: float


def summarize_segment_observations(
    segment_coord: Coordinate,
    reports: list[ReportRecord],
    now: datetime | None = None,
    max_distance_m: float = 5000.0,
    max_age_minutes: float = 60.0,
) -> dict[str, Any]:
    """Summarize nearby community observations for a segment without fabricating values."""
    now_utc = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)

    # Keep most recent valid report per distinct owner_sub (independent reporter corroboration)
    latest_by_owner: dict[str, tuple[ReportRecord, datetime, float]] = {}
    for rep in reports:
        created = datetime.fromisoformat(rep.created_at).astimezone(timezone.utc)
        age_min = (now_utc - created).total_seconds() / 60.0
        if age_min < 0.0 or age_min > max_age_minutes:
            continue
        dist_m = haversine_meters(segment_coord, Coordinate(rep.lat, rep.lon))
        if dist_m > max_distance_m:
            continue
        owner_key = rep.owner_sub or rep.report_id
        existing = latest_by_owner.get(owner_key)
        if existing is None or created > existing[1]:
            latest_by_owner[owner_key] = (rep, created, dist_m)

    if not latest_by_owner:
        return {
            "status": "none",
            "confidence": "none",
            "dominantBand": None,
            "distinctReporters": 0,
            "newestAgeMinutes": None,
            "reasons": ["No recent nearby community reports"],
        }

    weighted: list[WeightedObservation] = []
    for rep, created, dist_m in latest_by_owner.values():
        age_min = (now_utc - created).total_seconds() / 60.0
        w = _freshness_weight(age_min) * _distance_weight(dist_m) * _accuracy_weight(rep.accuracy_m)
        weighted.append(
            WeightedObservation(
                report=rep,
                age_minutes=age_min,
                distance_m=dist_m,
                weight=w,
            )
        )

    newest_age = min(w.age_minutes for w in weighted)
    known = [w for w in weighted if w.report.band in BAND_ORDINAL]
    if not known:
        return {
            "status": "single" if len(weighted) == 1 else "mixed",
            "confidence": "low",
            "dominantBand": "unknown",
            "distinctReporters": len(weighted),
            "newestAgeMinutes": round(newest_age, 1),
            "reasons": ["Nearby report(s) marked visibility as unknown"],
        }

    band_weights: dict[str, float] = {}
    for w in known:
        band_weights[w.report.band] = band_weights.get(w.report.band, 0.0) + w.weight
    dominant_band = max(band_weights.items(), key=lambda item: item[1])[0]

    ordinals = [BAND_ORDINAL[w.report.band] for w in known]
    spread = max(ordinals) - min(ordinals)
    recent_agreeing = [
        w for w in known
        if w.age_minutes <= 30.0 and abs(BAND_ORDINAL[w.report.band] - BAND_ORDINAL[dominant_band]) <= 1
    ]

    reasons: list[str] = []
    if len(weighted) == 1:
        status = "single"
        confidence = "low"
        reasons.append("Single nearby community report")
    elif spread >= 2:
        status = "conflicting"
        confidence = "low"
        reasons.append("Conflicting nearby community reports")
    elif len(recent_agreeing) >= 2:
        status = "corroborated"
        confidence = "high" if len(recent_agreeing) >= 3 else "moderate"
        reasons.append(f"{len(recent_agreeing)} recent independent reporters agree")
    else:
        status = "mixed"
        confidence = "low"
        reasons.append("Multiple reports with older timestamps")

    return {
        "status": status,
        "confidence": confidence,
        "dominantBand": dominant_band,
        "distinctReporters": len(weighted),
        "newestAgeMinutes": round(newest_age, 1),
        "reasons": reasons,
    }


def detect_discrepancy(
    forecast_visibility_m: float | None,
    observation_summary: dict[str, Any],
) -> dict[str, Any] | None:
    """Compare current forecast band vs dominant reported band; flag >=2 ordinal band difference."""
    forecast_band = forecast_meters_to_band(forecast_visibility_m)
    obs_band = observation_summary.get("dominantBand")
    if forecast_band is None or obs_band not in BAND_ORDINAL:
        return None

    diff = abs(BAND_ORDINAL[forecast_band] - BAND_ORDINAL[obs_band])
    if diff < 2:
        return None

    status = observation_summary.get("status")
    kind = "corroborated_discrepancy" if status == "corroborated" else "possible_discrepancy"
    return {
        "kind": kind,
        "forecastBand": forecast_band,
        "observedBand": obs_band,
        "bandDifference": diff,
    }

