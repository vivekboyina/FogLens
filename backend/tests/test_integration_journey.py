import json
import os
import unittest
from datetime import datetime, timezone

from src.handlers.plan import plan_handler
from src.repositories.reports_repo import InMemoryReportsRepository


@unittest.skipUnless(
    os.environ.get("FOGLENS_LIVE_SMOKE") == "1",
    "Set FOGLENS_LIVE_SMOKE=1 to run end-to-end live OSRM + Open-Meteo journey test",
)
class TestLiveJourneyIntegration(unittest.TestCase):
    def test_complete_live_journey(self) -> None:
        repo = InMemoryReportsRepository()
        now_utc = datetime.now(timezone.utc)
        repo.create_report(
            owner_sub="smoke-user-1",
            lat=28.6139,
            lon=77.2090,
            band="lt100",
            accuracy_m=20.0,
            now=now_utc,
        )

        event = {
            "body": json.dumps(
                {
                    "origin": {"lat": 28.6139, "lon": 77.2090},
                    "destination": {"lat": 28.4950, "lon": 77.0895},
                    "departureAt": now_utc.isoformat(),
                }
            )
        }
        resp = plan_handler(event, None, repo=repo)
        self.assertEqual(resp["statusCode"], 200)
        data = json.loads(resp["body"])
        self.assertEqual(len(data["windows"]), 3)
        self.assertGreater(data["route"]["distanceMeters"], 0)
        self.assertGreater(data["route"]["durationSeconds"], 0)
        self.assertIsNotNone(data["windows"][0]["segments"][0]["observationSummary"])


if __name__ == "__main__":
    unittest.main()

