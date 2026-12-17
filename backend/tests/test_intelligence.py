import unittest
from datetime import datetime, timedelta, timezone

from src.common.validation import Coordinate
from src.repositories.reports_repo import ReportRecord
from src.services.intelligence import detect_discrepancy, summarize_segment_observations


def _make_report(
    owner_sub: str,
    band: str,
    age_minutes: float,
    now: datetime,
    lat: float = 28.6139,
    lon: float = 77.2090,
    accuracy_m: float | None = 20.0,
    report_id: str | None = None,
) -> ReportRecord:
    created = now - timedelta(minutes=age_minutes)
    return ReportRecord(
        report_id=report_id or f"rep-{owner_sub}-{age_minutes}",
        owner_sub=owner_sub,
        lat=lat,
        lon=lon,
        band=band,
        created_at=created.isoformat(),
        expires_at=int((created + timedelta(hours=24)).timestamp()),
        accuracy_m=accuracy_m,
    )


class TestIntelligenceEngine(unittest.TestCase):
    def setUp(self) -> None:
        self.now = datetime(2026, 12, 17, 12, 0, tzinfo=timezone.utc)
        self.seg = Coordinate(28.6139, 77.2090)

    def test_no_reports_returns_none(self) -> None:
        summary = summarize_segment_observations(self.seg, [], now=self.now)
        self.assertEqual(summary["status"], "none")
        self.assertEqual(summary["confidence"], "none")
        self.assertEqual(summary["distinctReporters"], 0)

    def test_stale_reports_ignored(self) -> None:
        stale = _make_report("u1", "lt100", age_minutes=65.0, now=self.now)
        summary = summarize_segment_observations(self.seg, [stale], now=self.now)
        self.assertEqual(summary["status"], "none")

    def test_duplicate_reporter_counted_once(self) -> None:
        r1 = _make_report("u1", "lt100", age_minutes=15.0, now=self.now, report_id="r1")
        r2 = _make_report("u1", "lt100", age_minutes=5.0, now=self.now, report_id="r2")
        summary = summarize_segment_observations(self.seg, [r1, r2], now=self.now)
        self.assertEqual(summary["distinctReporters"], 1)
        self.assertEqual(summary["status"], "single")
        self.assertEqual(summary["confidence"], "low")

    def test_corroborated_agreement_and_discrepancy(self) -> None:
        r1 = _make_report("u1", "lt100", age_minutes=10.0, now=self.now)
        r2 = _make_report("u2", "100to199", age_minutes=12.0, now=self.now)
        summary = summarize_segment_observations(self.seg, [r1, r2], now=self.now)
        self.assertEqual(summary["status"], "corroborated")
        self.assertEqual(summary["confidence"], "moderate")
        self.assertEqual(summary["distinctReporters"], 2)

        # Forecast says 1500m (gte1000), observed is lt100/100to199 -> corroborated_discrepancy
        disc = detect_discrepancy(1500.0, summary)
        self.assertIsNotNone(disc)
        self.assertEqual(disc["kind"], "corroborated_discrepancy")  # type: ignore[index]

    def test_conflicting_reports(self) -> None:
        r1 = _make_report("u1", "lt100", age_minutes=10.0, now=self.now)
        r2 = _make_report("u2", "gte1000", age_minutes=10.0, now=self.now)
        summary = summarize_segment_observations(self.seg, [r1, r2], now=self.now)
        self.assertEqual(summary["status"], "conflicting")
        self.assertEqual(summary["confidence"], "low")

    def test_missing_forecast_returns_no_discrepancy(self) -> None:
        r1 = _make_report("u1", "lt100", age_minutes=10.0, now=self.now)
        summary = summarize_segment_observations(self.seg, [r1], now=self.now)
        self.assertIsNone(detect_discrepancy(None, summary))


if __name__ == "__main__":
    unittest.main()

