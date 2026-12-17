import json
from typing import Any


def handler(event: dict[str, Any], context: Any) -> dict[str, Any]:
    """Handle GET /api/v1/health requests."""
    return {
        "statusCode": 200,
        "headers": {
            "Content-Type": "application/json",
        },
        "body": json.dumps({"status": "ok"}),
    }

