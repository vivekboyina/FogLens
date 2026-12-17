import os
import unittest
from datetime import datetime, timezone

from src.common.validation import Coordinate
from src.services.open_meteo import fetch_visibility_forecasts, interpolate_visibility
from src.services.osrm import fetch_route, sample_route_points


@unittest.skipUnless(
    os.environ.get("FOGLENS_LIVE_SMOKE") == "1",
    "Set FOGLENS_LIVE_SMOKE=1 to run live OSRM and Open-Meteo smoke tests",
)
class TestLiveProvidersSmoke(unittest.TestCase):
    def test_live_osrm_and_open_meteo(self) -> None:
        origin = Coordinate(28.6139, 77.2090)
        dest = Coordinate(28.7041, 77.1025)
        route = fetch_route(origin, dest, timeout_seconds=10.0, use_cache=False)
        self.assertGreater(route.distance_meters, 0.0)
        self.assertGreater(route.duration_seconds, 0.0)
        self.assertGreaterEqual(len(route.geometry), 2)

        sampled = sample_route_points(route, max_points=6)
        self.assertEqual(len(sampled), 6)

        coords = [Coordinate(p.lat, p.lon) for p in sampled]
        forecasts = fetch_visibility_forecasts(coords, timeout_seconds=10.0, use_cache=False)
        self.assertEqual(len(forecasts), 6)

        now_utc = datetime.now(timezone.utc)
        val, status = interpolate_visibility(forecasts[0], now_utc)
        self.assertIn(status, {"ok", "missing"})
        if status == "ok":
            self.assertIsNotNone(val)


if __name__ == "__main__":
    unittest.main()

