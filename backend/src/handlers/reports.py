import math
from datetime import datetime, timezone
from typing import Any

from src.common.http import (
    error_response,
    extract_cognito_sub,
    json_response,
    parse_json_body,
)
from src.common.validation import ValidationError, validate_coordinate
from src.repositories.reports_repo import (
    NotFoundError,
    RateLimitError,
    ReportsRepository,
    VISIBILITY_BANDS,
    get_reports_repository,
)


def list_reports_handler(
    event: dict[str, Any],
    context: Any,
    repo: ReportsRepository | None = None,
) -> dict[str, Any]:
    """Handle GET /api/v1/reports?lat=&lon=."""
    params = event.get("queryStringParameters") or {}
    try:
        coord = validate_coordinate(params.get("lat"), params.get("lon"), "query")
    except ValidationError as exc:
        return error_response(400, "INVALID_INPUT", str(exc))

    repository = repo or get_reports_repository()
    reports = repository.list_nearby_reports(coord.lat, coord.lon)
    return json_response(
        200,
        {
            "reports": [r.to_public_dto() for r in reports],
            "generatedAt": datetime.now(timezone.utc).isoformat(),
        },
    )


def create_report_handler(
    event: dict[str, Any],
    context: Any,
    repo: ReportsRepository | None = None,
) -> dict[str, Any]:
    """Handle POST /api/v1/reports (Cognito authenticated)."""
    owner_sub = extract_cognito_sub(event)
    if not owner_sub:
        return error_response(401, "UNAUTHENTICATED", "Authentication required")

    try:
        body = parse_json_body(event)
        coord = validate_coordinate(body.get("lat"), body.get("lon"), "location")
    except (ValueError, ValidationError) as exc:
        return error_response(400, "INVALID_INPUT", str(exc))

    if body.get("consent") is not True:
        return error_response(400, "CONSENT_REQUIRED", "Explicit location consent is required")
    if body.get("stationaryOrPassenger") is not True:
        return error_response(
            400,
            "STATIONARY_OR_PASSENGER_REQUIRED",
            "Only stationary observers or passengers may submit reports",
        )

    band = body.get("band")
    if band not in VISIBILITY_BANDS:
        return error_response(400, "INVALID_BAND", "Invalid visibility band")

    accuracy_m = body.get("accuracyM")
    if accuracy_m is not None:
        if isinstance(accuracy_m, bool) or not isinstance(accuracy_m, (int, float)) or not math.isfinite(float(accuracy_m)) or float(accuracy_m) < 0:
            return error_response(400, "INVALID_INPUT", "accuracyM must be a non-negative finite number")
        accuracy_m = float(accuracy_m)

    repository = repo or get_reports_repository()
    try:
        record = repository.create_report(
            owner_sub=owner_sub,
            lat=coord.lat,
            lon=coord.lon,
            band=band,
            accuracy_m=accuracy_m,
        )
    except RateLimitError:
        return error_response(409, "RATE_LIMITED", "One report per cell per 10 minutes")
    except ValidationError as exc:
        return error_response(400, "INVALID_INPUT", str(exc))

    return json_response(201, {"report": record.to_public_dto()})


def delete_report_handler(
    event: dict[str, Any],
    context: Any,
    repo: ReportsRepository | None = None,
) -> dict[str, Any]:
    """Handle DELETE /api/v1/reports/{id} (Cognito authenticated, owner only)."""
    owner_sub = extract_cognito_sub(event)
    if not owner_sub:
        return error_response(401, "UNAUTHENTICATED", "Authentication required")

    path_params = event.get("pathParameters") or {}
    report_id = path_params.get("id")
    if not report_id:
        return error_response(400, "INVALID_INPUT", "Report id is required")

    repository = repo or get_reports_repository()
    try:
        repository.delete_report(owner_sub=owner_sub, report_id=str(report_id))
    except NotFoundError:
        return error_response(404, "NOT_FOUND", "Report not found")

    return json_response(204, None)

