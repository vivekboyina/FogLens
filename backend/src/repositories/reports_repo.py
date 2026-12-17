import math
import os
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Protocol

from src.common.validation import ValidationError, validate_coordinate

CELL_STEP_DEGREES = 0.02
VISIBILITY_BANDS = ("lt100", "100to199", "200to499", "500to999", "gte1000", "unknown")
REPORT_TTL_SECONDS = 24 * 3600
RATE_LIMIT_BUCKET_SECONDS = 10 * 60


class RateLimitError(RuntimeError):
    """Raised when a user submits more than one report per cell per 10-minute bucket."""


class NotFoundError(RuntimeError):
    """Raised when a report does not exist or is not owned by the caller."""


@dataclass(frozen=True)
class ReportRecord:
    report_id: str
    owner_sub: str
    lat: float
    lon: float
    band: str
    created_at: str
    expires_at: int
    accuracy_m: float | None = None

    def to_public_dto(self) -> dict[str, Any]:
        dto: dict[str, Any] = {
            "id": self.report_id,
            "lat": self.lat,
            "lon": self.lon,
            "band": self.band,
            "createdAt": self.created_at,
            "expiresAt": self.expires_at,
        }
        if self.accuracy_m is not None:
            dto["accuracyM"] = self.accuracy_m
        return dto


def quantize_cell(lat: float, lon: float, step: float = CELL_STEP_DEGREES) -> tuple[int, int, float, float]:
    """Quantize coordinates to an approximate spatial cell and return (lat_idx, lon_idx, center_lat, center_lon)."""
    coord = validate_coordinate(lat, lon)
    lat_idx = math.floor(coord.lat / step)
    lon_idx = math.floor(coord.lon / step)
    center_lat = round((lat_idx + 0.5) * step, 5)
    center_lon = round((lon_idx + 0.5) * step, 5)
    return lat_idx, lon_idx, center_lat, center_lon


def adjacent_cell_keys(lat: float, lon: float, step: float = CELL_STEP_DEGREES) -> list[str]:
    """Return bounded 3x3 cell PKs around the given coordinate."""
    lat_idx, lon_idx, _, _ = quantize_cell(lat, lon, step=step)
    keys: list[str] = []
    for d_lat in (-1, 0, 1):
        for d_lon in (-1, 0, 1):
            keys.append(f"CELL#{lat_idx + d_lat}#{lon_idx + d_lon}")
    return keys


class ReportsRepository(Protocol):
    def create_report(
        self,
        owner_sub: str,
        lat: float,
        lon: float,
        band: str,
        accuracy_m: float | None = None,
        now: datetime | None = None,
    ) -> ReportRecord: ...

    def list_nearby_reports(
        self,
        lat: float,
        lon: float,
        now: datetime | None = None,
        max_age_minutes: int = 60,
        limit: int = 50,
    ) -> list[ReportRecord]: ...

    def delete_report(self, owner_sub: str, report_id: str) -> None: ...


class InMemoryReportsRepository:
    """Deterministic in-memory repository for unit tests and explicit local mode."""

    def __init__(self) -> None:
        self._reports_by_cell: dict[str, list[ReportRecord]] = {}
        self._owner_index: dict[tuple[str, str], tuple[str, ReportRecord]] = {}
        self._rate_buckets: set[tuple[str, str, int]] = set()

    def create_report(
        self,
        owner_sub: str,
        lat: float,
        lon: float,
        band: str,
        accuracy_m: float | None = None,
        now: datetime | None = None,
    ) -> ReportRecord:
        if band not in VISIBILITY_BANDS:
            raise ValidationError("Invalid visibility band")
        now_utc = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        lat_idx, lon_idx, center_lat, center_lon = quantize_cell(lat, lon)
        cell_pk = f"CELL#{lat_idx}#{lon_idx}"
        bucket = int(now_utc.timestamp()) // RATE_LIMIT_BUCKET_SECONDS

        rate_key = (owner_sub, cell_pk, bucket)
        if rate_key in self._rate_buckets:
            raise RateLimitError("Duplicate report in 10-minute cell bucket")

        self._rate_buckets.add(rate_key)
        report_id = str(uuid.uuid4())
        expires_at = int(now_utc.timestamp()) + REPORT_TTL_SECONDS
        record = ReportRecord(
            report_id=report_id,
            owner_sub=owner_sub,
            lat=center_lat,
            lon=center_lon,
            band=band,
            created_at=now_utc.isoformat(),
            expires_at=expires_at,
            accuracy_m=accuracy_m,
        )
        self._reports_by_cell.setdefault(cell_pk, []).append(record)
        self._owner_index[(owner_sub, report_id)] = (cell_pk, record)
        return record

    def list_nearby_reports(
        self,
        lat: float,
        lon: float,
        now: datetime | None = None,
        max_age_minutes: int = 60,
        limit: int = 50,
    ) -> list[ReportRecord]:
        now_utc = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        cutoff = now_utc - timedelta(minutes=max_age_minutes)
        results: list[ReportRecord] = []
        for cell_pk in adjacent_cell_keys(lat, lon):
            for rec in self._reports_by_cell.get(cell_pk, []):
                created = datetime.fromisoformat(rec.created_at)
                if created >= cutoff:
                    results.append(rec)
                    if len(results) >= limit:
                        return results
        return results

    def delete_report(self, owner_sub: str, report_id: str) -> None:
        entry = self._owner_index.pop((owner_sub, report_id), None)
        if entry is None:
            raise NotFoundError("Report not found")
        cell_pk, record = entry
        cell_list = self._reports_by_cell.get(cell_pk, [])
        self._reports_by_cell[cell_pk] = [r for r in cell_list if r.report_id != record.report_id]


class DynamoDBReportsRepository:
    """DynamoDB single-table repository for community visibility reports."""

    def __init__(self, table_name: str, boto3_client: Any = None) -> None:
        if not table_name:
            raise RuntimeError("REPORTS_TABLE_NAME is required")
        self._table_name = table_name
        if boto3_client is not None:
            self._client = boto3_client
        else:
            import boto3  # type: ignore[import-not-found]

            self._client = boto3.client("dynamodb")

    def create_report(
        self,
        owner_sub: str,
        lat: float,
        lon: float,
        band: str,
        accuracy_m: float | None = None,
        now: datetime | None = None,
    ) -> ReportRecord:
        if band not in VISIBILITY_BANDS:
            raise ValidationError("Invalid visibility band")
        now_utc = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        now_epoch = int(now_utc.timestamp())
        lat_idx, lon_idx, center_lat, center_lon = quantize_cell(lat, lon)
        cell_pk = f"CELL#{lat_idx}#{lon_idx}"
        bucket = now_epoch // RATE_LIMIT_BUCKET_SECONDS
        report_id = str(uuid.uuid4())
        created_at = now_utc.isoformat()
        expires_at = now_epoch + REPORT_TTL_SECONDS
        report_sk = f"REPORT#{created_at}#{report_id}"

        report_item: dict[str, Any] = {
            "PK": {"S": cell_pk},
            "SK": {"S": report_sk},
            "reportId": {"S": report_id},
            "ownerSub": {"S": owner_sub},
            "lat": {"N": str(Decimal(str(center_lat)))},
            "lon": {"N": str(Decimal(str(center_lon)))},
            "band": {"S": band},
            "createdAt": {"S": created_at},
            "expiresAt": {"N": str(expires_at)},
        }
        if accuracy_m is not None:
            report_item["accuracyM"] = {"N": str(Decimal(str(accuracy_m)))}

        transact_items = [
            {
                "Put": {
                    "TableName": self._table_name,
                    "Item": {
                        "PK": {"S": f"USER#{owner_sub}"},
                        "SK": {"S": f"LIMIT#{cell_pk}#{bucket}"},
                        "expiresAt": {"N": str(now_epoch + RATE_LIMIT_BUCKET_SECONDS)},
                    },
                    "ConditionExpression": "attribute_not_exists(PK)",
                }
            },
            {"Put": {"TableName": self._table_name, "Item": report_item}},
            {
                "Put": {
                    "TableName": self._table_name,
                    "Item": {
                        "PK": {"S": f"USER#{owner_sub}"},
                        "SK": {"S": f"REPORT#{report_id}"},
                        "cellPK": {"S": cell_pk},
                        "reportSK": {"S": report_sk},
                        "expiresAt": {"N": str(expires_at)},
                    },
                }
            },
        ]
        try:
            self._client.transact_write_items(TransactItems=transact_items)
        except Exception as exc:
            if "TransactionCanceledException" in type(exc).__name__ or "ConditionalCheckFailed" in str(exc):
                raise RateLimitError("Duplicate report in 10-minute cell bucket") from exc
            raise

        return ReportRecord(
            report_id=report_id,
            owner_sub=owner_sub,
            lat=center_lat,
            lon=center_lon,
            band=band,
            created_at=created_at,
            expires_at=expires_at,
            accuracy_m=accuracy_m,
        )

    def list_nearby_reports(
        self,
        lat: float,
        lon: float,
        now: datetime | None = None,
        max_age_minutes: int = 60,
        limit: int = 50,
    ) -> list[ReportRecord]:
        now_utc = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        cutoff = (now_utc - timedelta(minutes=max_age_minutes)).isoformat()
        results: list[ReportRecord] = []
        for cell_pk in adjacent_cell_keys(lat, lon):
            resp = self._client.query(
                TableName=self._table_name,
                KeyConditionExpression="PK = :pk AND SK >= :sk_min",
                ExpressionAttributeValues={
                    ":pk": {"S": cell_pk},
                    ":sk_min": {"S": f"REPORT#{cutoff}"},
                },
                Limit=limit,
            )
            for item in resp.get("Items", []):
                results.append(
                    ReportRecord(
                        report_id=item["reportId"]["S"],
                        owner_sub="",
                        lat=float(item["lat"]["N"]),
                        lon=float(item["lon"]["N"]),
                        band=item["band"]["S"],
                        created_at=item["createdAt"]["S"],
                        expires_at=int(item["expiresAt"]["N"]),
                        accuracy_m=float(item["accuracyM"]["N"]) if "accuracyM" in item else None,
                    )
                )
                if len(results) >= limit:
                    return results
        return results

    def delete_report(self, owner_sub: str, report_id: str) -> None:
        resp = self._client.get_item(
            TableName=self._table_name,
            Key={"PK": {"S": f"USER#{owner_sub}"}, "SK": {"S": f"REPORT#{report_id}"}},
        )
        item = resp.get("Item")
        if not item:
            raise NotFoundError("Report not found")
        self._client.transact_write_items(
            TransactItems=[
                {
                    "Delete": {
                        "TableName": self._table_name,
                        "Key": {"PK": {"S": item["cellPK"]["S"]}, "SK": {"S": item["reportSK"]["S"]}},
                    }
                },
                {
                    "Delete": {
                        "TableName": self._table_name,
                        "Key": {"PK": {"S": f"USER#{owner_sub}"}, "SK": {"S": f"REPORT#{report_id}"}},
                    }
                },
            ]
        )


def get_reports_repository() -> ReportsRepository:
    """Return DynamoDB repository in production, or in-memory only when APP_ENV=local."""
    table_name = os.environ.get("REPORTS_TABLE_NAME", "").strip()
    if table_name:
        return DynamoDBReportsRepository(table_name=table_name)
    if os.environ.get("APP_ENV") == "local":
        return InMemoryReportsRepository()
    raise RuntimeError("REPORTS_TABLE_NAME must be configured outside local mode")

