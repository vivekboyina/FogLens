import json
import unittest
from datetime import datetime, timedelta, timezone

from src.common.validation import Coordinate, ProviderError, ValidationError, validate_coordinate
from src.services.open_meteo import fetch_visibility_forecasts, forecast_fog_status, interpolate_visibility
from src.services.osrm import fetch_route, sample_route_points


class TestValidation(unittest.TestCase):
    def test_valid_coordinate(self) -> None:
        c = validate_coordinate(28.6139, 77.2090)
        self.assertEqual(c, Coordinate(lat=28.6139, lon=77.2090))

    def test_invalid_coordinates(self) -> None:
        with self.assertRaises(ValidationError):
            validate_coordinate(91.0, 0.0)
        with self.assertRaises(ValidationError):
            validate_coordinate(0.0, 181.0)
        with self.assertRaises(ValidationError):
            validate_coordinate(float("nan"), 0.0)
        with self.assertRaises(ValidationError):
            validate_coordinate(True, 0.0)  # type: ignore[arg-type]


class TestOSRMIntegration(unittest.TestCase):
    def test_fetch_route_and_sampling(self) -> None:
        mock_payload = {
            "code": "Ok",
            "routes": [
                {
                    "distance": 12000.0,
                    "duration": 900.0,
                    "geometry": {
                        "coordinates": [
                            [77.2090, 28.6139],
                            [77.2500, 28.6400],
                            [77.3100, 28.6800],
                        ]
                    },
                }
            ],
        }
        calls: list[str] = []

        def fake_get(url: str, timeout: float) -> bytes:
            calls.append(url)
            return json.dumps(mock_payload).encode("utf-8")

        origin = Coordinate(28.6139, 77.2090)
        dest = Coordinate(28.6800, 77.3100)
        route = fetch_route(origin, dest, http_get=fake_get, use_cache=True)
        self.assertEqual(route.distance_meters, 12000.0)
        self.assertEqual(route.duration_seconds, 900.0)
        self.assertEqual(len(route.geometry), 3)

        # Second call should hit cache
        route2 = fetch_route(origin, dest, http_get=fake_get, use_cache=True)
        self.assertEqual(route2, route)
        self.assertEqual(len(calls), 1)

        sampled = sample_route_points(route, max_points=12)
        self.assertEqual(len(sampled), 12)
        self.assertAlmostEqual(sampled[0].elapsed_seconds, 0.0)
        self.assertAlmostEqual(sampled[-1].elapsed_seconds, 900.0)
        self.assertAlmostEqual(sampled[0].lat, 28.6139, places=4)
        self.assertAlmostEqual(sampled[-1].lat, 28.6800, places=4)

    def test_osrm_provider_error(self) -> None:
        def failing_get(url: str, timeout: float) -> bytes:
            raise TimeoutError("timed out")

        with self.assertRaises(ProviderError):
            fetch_route(
                Coordinate(28.61, 77.20),
                Coordinate(28.62, 77.21),
                http_get=failing_get,
                use_cache=False,
            )


class TestOpenMeteoIntegration(unittest.TestCase):
    def test_batched_forecast_and_interpolation(self) -> None:
        t0 = "2026-12-17T10:00"
        t1 = "2026-12-17T11:00"
        t2 = "2026-12-17T12:00"
        mock_payload = [
            {
                "hourly": {
                    "time": [t0, t1, t2],
                    "visibility": [400.0, 800.0, None],
                    "weather_code": [45, 0, None],
                }
            },
            {
                "hourly": {
                    "time": [t0, t1, t2],
                    "visibility": [1000.0, 1200.0, 1400.0],
                }
            },
        ]

        def fake_get(url: str, timeout: float) -> bytes:
            return json.dumps(mock_payload).encode("utf-8")

        forecasts = fetch_visibility_forecasts(
            [Coordinate(28.61, 77.20), Coordinate(28.68, 77.31)],
            http_get=fake_get,
            use_cache=False,
        )
        self.assertEqual(len(forecasts), 2)
        self.assertEqual(forecasts[0].times[0].tzinfo, timezone.utc)
        self.assertEqual(forecast_fog_status(forecasts[0], datetime(2026, 12, 17, 10, 0, tzinfo=timezone.utc)), "fog")
        self.assertEqual(forecast_fog_status(forecasts[0], datetime(2026, 12, 17, 11, 0, tzinfo=timezone.utc)), "no_fog_code")
        self.assertEqual(forecast_fog_status(forecasts[0], datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc)), "unavailable")

        mid_time = datetime(2026, 12, 17, 10, 30, tzinfo=timezone.utc)
        val, status = interpolate_visibility(forecasts[0], mid_time)
        self.assertEqual(status, "ok")
        self.assertAlmostEqual(val, 600.0)  # type: ignore[arg-type]

        # Missing adjacent hour must not fabricate a value
        missing_time = datetime(2026, 12, 17, 11, 30, tzinfo=timezone.utc)
        val_missing, status_missing = interpolate_visibility(forecasts[0], missing_time)
        self.assertIsNone(val_missing)
        self.assertEqual(status_missing, "missing")

        # Out-of-range timestamp
        out_time = datetime(2026, 12, 17, 10, 0, tzinfo=timezone.utc) - timedelta(hours=1)
        val_out, status_out = interpolate_visibility(forecasts[0], out_time)
        self.assertIsNone(val_out)
        self.assertEqual(status_out, "missing")


if __name__ == "__main__":
    unittest.main()

