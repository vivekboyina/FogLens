import json
import os
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from src.handlers.health import handler as health_handler
from src.handlers.plan import plan_handler
from src.handlers.reports import (
    create_report_handler,
    delete_report_handler,
    list_reports_handler,
)
from src.repositories.reports_repo import InMemoryReportsRepository

_LOCAL_REPO = InMemoryReportsRepository()


class LocalLambdaHandler(BaseHTTPRequestHandler):
    def _send_lambda_response(self, resp: dict[str, Any]) -> None:
        status = int(resp.get("statusCode", 200))
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.end_headers()
        body = resp.get("body") or ""
        if body:
            self.wfile.write(body.encode("utf-8"))

    def do_OPTIONS(self) -> None:
        self._send_lambda_response({"statusCode": 204, "body": ""})

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/v1/health":
            self._send_lambda_response(health_handler({}, None))
            return
        if parsed.path == "/api/v1/reports":
            qs = urllib.parse.parse_qs(parsed.query)
            params = {k: v[0] for k, v in qs.items() if v}
            self._send_lambda_response(
                list_reports_handler({"queryStringParameters": params}, None, repo=_LOCAL_REPO)
            )
            return
        self._send_lambda_response(
            {"statusCode": 404, "body": json.dumps({"error": {"code": "NOT_FOUND", "message": "Route not found"}})}
        )

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        if parsed.path == "/api/v1/plan":
            self._send_lambda_response(plan_handler({"body": body}, None, repo=_LOCAL_REPO))
            return
        if parsed.path == "/api/v1/reports":
            self._send_lambda_response(
                create_report_handler({"body": body, "requestContext": {}}, None, repo=_LOCAL_REPO)
            )
            return
        self._send_lambda_response(
            {"statusCode": 404, "body": json.dumps({"error": {"code": "NOT_FOUND", "message": "Route not found"}})}
        )

    def do_DELETE(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/api/v1/reports/"):
            report_id = parsed.path.rsplit("/", 1)[-1]
            self._send_lambda_response(
                delete_report_handler(
                    {"pathParameters": {"id": report_id}, "requestContext": {}},
                    None,
                    repo=_LOCAL_REPO,
                )
            )
            return
        self._send_lambda_response(
            {"statusCode": 404, "body": json.dumps({"error": {"code": "NOT_FOUND", "message": "Route not found"}})}
        )


def run_local_server(port: int = 3000) -> None:
    if os.environ.get("APP_ENV", "local") != "local":
        raise RuntimeError("local_server.py is only for explicit local mode (APP_ENV=local)")
    server = ThreadingHTTPServer(("127.0.0.1", port), LocalLambdaHandler)
    print(f"FogLens local HTTP adapter listening on http://127.0.0.1:{port}")
    server.serve_forever()


if __name__ == "__main__":
    os.environ.setdefault("APP_ENV", "local")
    run_local_server()

