import unittest
from datetime import datetime, timedelta, timezone

from src.repositories.reports_repo import ReportRecord
from src.services.open_meteo import PointForecast
from src.services.optimizer import evaluate_departure_windows
from src.services.osrm import RouteResult, SampledPoint


class TestDepartureOptimizer(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 12, 17, 10, 0, tzinfo=timezone.utc)
        self.times = [self.now + timedelta(hours=h) for h in range(5)]
        self.route = RouteResult(
            geometry=[[77.20, 28.61], [77.30, 28.68]],
            distance_meters=20000.0,
            duration_seconds=1800.0,  # 30 min
        )
        self.sampled = [
            SampledPoint(lat=28.61, lon=77.20, elapsed_seconds=0.0),
            SampledPoint(lat=28.64, lon=77.25, elapsed_seconds=900.0),
            SampledPoint(lat=28.68, lon=77.30, elapsed_seconds=1800.0),
        ]

    def test_prefers_later_window_with_lower_exposure(self) -> None:
        # 10:00 (0m) has dense fog (200m), 11:00 (+60m) has 300m, 12:00 (+120m) clears to 1200m
        vis = [200.0, 300.0, 1200.0, 1500.0, 1500.0]
        forecasts = [
            PointForecast(lat=p.lat, lon=p.lon, times=self.times, visibility_m=vis)
            for p in self.sampled
        ]
        windows, rec = evaluate_departure_windows(
            self.route, self.sampled, forecasts, self.now, now_utc=self.now
        )
        self.assertIsNotNone(rec)
        self.assertEqual(rec["offsetMinutes"], 120)  # type: ignore[index]
        self.assertFalse(rec["isTied"])  # type: ignore[index]
        self.assertEqual(windows[2]["rank"], 1)

    def test_fog_code_is_separate_from_visibility_ranking(self) -> None:
        forecasts = [
            PointForecast(lat=p.lat, lon=p.lon, times=self.times, visibility_m=[2000.0] * 5,
                          weather_codes=[45, 0, 0, 0, 0])
            for p in self.sampled
        ]
        windows, rec = evaluate_departure_windows(
            self.route, self.sampled, forecasts, self.now, now_utc=self.now
        )
        self.assertEqual(windows[0]["segments"][0]["forecastFogStatus"], "fog")
        self.assertEqual(windows[1]["segments"][0]["forecastFogStatus"], "no_fog_code")
        self.assertEqual(windows[0]["lowVisibilityExposureMinutes"], 0)
        self.assertEqual(rec["offsetMinutes"], 0)

    def test_ties_pick_earliest_and_mark_tied(self) -> None:
        vis = [1200.0] * 5
        forecasts = [
            PointForecast(lat=p.lat, lon=p.lon, times=self.times, visibility_m=vis)
            for p in self.sampled
        ]
        _, rec = evaluate_departure_windows(
            self.route, self.sampled, forecasts, self.now, now_utc=self.now
        )
        self.assertIsNotNone(rec)
        self.assertEqual(rec["offsetMinutes"], 0)  # type: ignore[index]
        self.assertTrue(rec["isTied"])  # type: ignore[index]
        self.assertEqual(rec["tiedOffsetsMinutes"], [60, 120])  # type: ignore[index]

    def test_all_incomplete_coverage_returns_no_recommendation(self) -> None:
        vis = [None, None, None, None, None]
        forecasts = [
            PointForecast(lat=p.lat, lon=p.lon, times=self.times, visibility_m=vis)
            for p in self.sampled
        ]
        windows, rec = evaluate_departure_windows(
            self.route, self.sampled, forecasts, self.now, now_utc=self.now
        )
        self.assertIsNone(rec)
        self.assertTrue(all(not w["eligible"] for w in windows))

    def test_observations_only_in_current_window(self) -> None:
        vis = [1500.0] * 5
        forecasts = [
            PointForecast(lat=p.lat, lon=p.lon, times=self.times, visibility_m=vis)
            for p in self.sampled
        ]
        rep = ReportRecord(
            report_id="r1",
            owner_sub="u1",
            lat=28.61,
            lon=77.20,
            band="lt100",
            created_at=(self.now - timedelta(minutes=5)).isoformat(),
            expires_at=int((self.now + timedelta(hours=24)).timestamp()),
            accuracy_m=20.0,
        )
        windows, rec = evaluate_departure_windows(
            self.route, self.sampled, forecasts, self.now, nearby_reports=[rep], now_utc=self.now
        )
        self.assertIsNotNone(windows[0]["segments"][0]["discrepancy"])
        self.assertIsNone(windows[1]["segments"][0]["observationSummary"])
        self.assertIsNone(windows[2]["segments"][0]["observationSummary"])
        self.assertIsNotNone(rec)


if __name__ == "__main__":
    unittest.main()

