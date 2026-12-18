import json
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from src.common.validation import ProviderError
from src.handlers.plan import plan_handler
from src.handlers.reports import (
    create_report_handler,
    delete_report_handler,
    list_reports_handler,
)
from src.repositories.reports_repo import InMemoryReportsRepository
from src.services.open_meteo import PointForecast
from src.services.osrm import RouteResult


def _auth_event(sub: str, body: dict | None = None, path_params: dict | None = None) -> dict:
    return {
        "requestContext": {"authorizer": {"jwt": {"claims": {"sub": sub}}}},
        "body": json.dumps(body) if body is not None else None,
        "pathParameters": path_params or {},
    }


class TestReportsHandlers(unittest.TestCase):
    def setUp(self) -> None:
        self.repo = InMemoryReportsRepository()

    def test_create_list_delete_report_flow(self) -> None:
        # Unauthenticated rejected
        unauth = create_report_handler({"body": "{}"}, None, repo=self.repo)
        self.assertEqual(unauth["statusCode"], 401)

        # Missing consent or stationaryOrPassenger rejected
        no_consent = create_report_handler(
            _auth_event("user-1", {"lat": 28.61, "lon": 77.20, "band": "lt100", "consent": False, "stationaryOrPassenger": True}),
            None,
            repo=self.repo,
        )
        self.assertEqual(no_consent["statusCode"], 400)

        not_stationary = create_report_handler(
            _auth_event("user-1", {"lat": 28.61, "lon": 77.20, "band": "lt100", "consent": True, "stationaryOrPassenger": False}),
            None,
            repo=self.repo,
        )
        self.assertEqual(not_stationary["statusCode"], 400)

        # Valid create
        created = create_report_handler(
            _auth_event(
                "user-1",
                {
                    "lat": 28.6139,
                    "lon": 77.2090,
                    "band": "200to499",
                    "accuracyM": 25.0,
                    "consent": True,
                    "stationaryOrPassenger": True,
                },
            ),
            None,
            repo=self.repo,
        )
        self.assertEqual(created["statusCode"], 201)
        report_dto = json.loads(created["body"])["report"]
        self.assertNotIn("ownerSub", report_dto)
        self.assertEqual(report_dto["band"], "200to499")
        self.assertEqual(report_dto["accuracyM"], 25.0)

        # Duplicate in same 10-min cell bucket -> 409
        dup = create_report_handler(
            _auth_event(
                "user-1",
                {
                    "lat": 28.6140,
                    "lon": 77.2091,
                    "band": "lt100",
                    "consent": True,
                    "stationaryOrPassenger": True,
                },
            ),
            None,
            repo=self.repo,
        )
        self.assertEqual(dup["statusCode"], 409)

        # Public list
        listed = list_reports_handler(
            {"queryStringParameters": {"lat": "28.61", "lon": "77.20"}},
            None,
            repo=self.repo,
        )
        self.assertEqual(listed["statusCode"], 200)
        items = json.loads(listed["body"])["reports"]
        self.assertEqual(len(items), 1)
        self.assertNotIn("ownerSub", items[0])

        # Non-owner cannot delete -> 404
        wrong_del = delete_report_handler(
            _auth_event("user-2", path_params={"id": report_dto["id"]}),
            None,
            repo=self.repo,
        )
        self.assertEqual(wrong_del["statusCode"], 404)

        # Owner can delete -> 204
        ok_del = delete_report_handler(
            _auth_event("user-1", path_params={"id": report_dto["id"]}),
            None,
            repo=self.repo,
        )
        self.assertEqual(ok_del["statusCode"], 204)

    def test_missing_or_invalid_authorization_rejected(self) -> None:
        # Missing requestContext on create & delete
        self.assertEqual(create_report_handler({"body": "{}"}, None, repo=self.repo)["statusCode"], 401)
        self.assertEqual(delete_report_handler({"pathParameters": {"id": "r1"}}, None, repo=self.repo)["statusCode"], 401)

        # Empty sub claim rejected
        empty_sub_event = {
            "requestContext": {"authorizer": {"jwt": {"claims": {"sub": ""}}}},
            "body": "{}",
            "pathParameters": {"id": "r1"},
        }
        self.assertEqual(create_report_handler(empty_sub_event, None, repo=self.repo)["statusCode"], 401)
        self.assertEqual(delete_report_handler(empty_sub_event, None, repo=self.repo)["statusCode"], 401)


class TestPlanHandler(unittest.TestCase):
    def test_plan_returns_three_windows(self) -> None:
        now_utc = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
        times = [now_utc + timedelta(hours=h) for h in range(6)]
        mock_route = RouteResult(
            geometry=[[77.20, 28.61], [77.30, 28.68]],
            distance_meters=15000.0,
            duration_seconds=1200.0,
        )
        mock_forecasts = [
            PointForecast(lat=28.61, lon=77.20, times=times, visibility_m=[300.0] * 6)
            for _ in range(12)
        ]

        with patch("src.handlers.plan.fetch_route", return_value=mock_route), patch(
            "src.handlers.plan.fetch_visibility_forecasts", return_value=mock_forecasts
        ):
            resp = plan_handler(
                {
                    "body": json.dumps(
                        {
                            "origin": {"lat": 28.61, "lon": 77.20},
                            "destination": {"lat": 28.68, "lon": 77.30},
                            "departureAt": now_utc.isoformat(),
                        }
                    )
                },
                None,
            )

        self.assertEqual(resp["statusCode"], 200)
        data = json.loads(resp["body"])
        self.assertEqual(len(data["windows"]), 3)
        self.assertIsNotNone(data["recommendation"])

    def test_plan_provider_unavailable_returns_503(self) -> None:
        now_utc = datetime.now(timezone.utc).isoformat()
        with patch("src.handlers.plan.fetch_route", side_effect=ProviderError("osrm", "down")):
            resp = plan_handler(
                {
                    "body": json.dumps(
                        {
                            "origin": {"lat": 28.61, "lon": 77.20},
                            "destination": {"lat": 28.68, "lon": 77.30},
                            "departureAt": now_utc,
                        }
                    )
                },
                None,
            )
        self.assertEqual(resp["statusCode"], 503)

    def test_plan_slow_provider_returns_503(self) -> None:
        now_utc = datetime.now(timezone.utc).isoformat()
        with patch("src.handlers.plan.fetch_route", side_effect=ProviderError("osrm", "Routing request failed: timed out")):
            resp = plan_handler(
                {
                    "body": json.dumps(
                        {
                            "origin": {"lat": 28.61, "lon": 77.20},
                            "destination": {"lat": 28.68, "lon": 77.30},
                            "departureAt": now_utc,
                        }
                    )
                },
                None,
            )
        self.assertEqual(resp["statusCode"], 503)
        self.assertEqual(json.loads(resp["body"])["error"]["code"], "PROVIDER_UNAVAILABLE")


if __name__ == "__main__":
    unittest.main()

