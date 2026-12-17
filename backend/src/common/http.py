import json
from typing import Any


def json_response(status_code: int, body: Any) -> dict[str, Any]:
    """Return a standard JSON API Gateway HTTP API response."""
    return {
        "statusCode": status_code,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body) if body is not None else "",
    }


def error_response(status_code: int, code: str, message: str) -> dict[str, Any]:
    """Return a standard {error: {code, message}} response."""
    return json_response(status_code, {"error": {"code": code, "message": message}})


def parse_json_body(event: dict[str, Any]) -> dict[str, Any]:
    """Parse JSON object from API Gateway event body."""
    raw = event.get("body")
    if not raw:
        raise ValueError("Request body is required")
    data = json.loads(raw) if isinstance(raw, str) else raw
    if not isinstance(data, dict):
        raise ValueError("Request body must be a JSON object")
    return data


def extract_cognito_sub(event: dict[str, Any]) -> str | None:
    """Extract verified Cognito subject claim from API Gateway JWT authorizer."""
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )
    sub = claims.get("sub") if isinstance(claims, dict) else None
    return str(sub) if sub else None

