"""Append-only storage for alert versions, raw files and the health log.

data/alerts/YYYY-MM.ndjson   one line per alert version, by month sent
data/health.csv              one line per run
raw/<run id>/                untouched downloads, gzipped, published as release assets
"""

import csv
import gzip
import json
from datetime import datetime
from pathlib import Path

HEALTH_FIELDS = (
    "run_id seconds feeds_ok feeds_failed ids_listed national_new fetched "
    "new_versions new_polygons failures"
).split()


class Store:
    def __init__(self, data_dir, raw_dir, run_id):
        self.alerts_dir = Path(data_dir) / "alerts"
        self.health_file = Path(data_dir) / "health.csv"
        self.raw_dir = Path(raw_dir) / run_id
        self.versions = {}  # (identifier, content hash) -> row
        self.latest = {}  # url_id -> most recently sent row
        self.polygons = set()
        for path in sorted(self.alerts_dir.glob("*.ndjson")):
            with path.open(encoding="utf-8") as lines:
                for line in lines:
                    self._remember(json.loads(line))

    def _remember(self, row):
        self.versions[(row["identifier"], row["content_hash"])] = row
        current = self.latest.get(row["url_id"])
        if current is None or sent_time(row) >= sent_time(current):
            self.latest[row["url_id"]] = row
        if row["polygon_hash"]:
            self.polygons.add(row["polygon_hash"])

    def needs_saving(self, identifier, content_hash):
        """True for a new version, or one whose polygon could not be read before."""
        row = self.versions.get((identifier, content_hash))
        return row is None or row["polygon_hash"] is None

    def add(self, row):
        self.alerts_dir.mkdir(parents=True, exist_ok=True)
        path = self.alerts_dir / f"{row['sent'][:7]}.ndjson"
        with path.open("a", encoding="utf-8", newline="\n") as out:
            out.write(json.dumps(row, ensure_ascii=False) + "\n")
        self._remember(row)

    def save_raw(self, kind, name, data):
        path = self.raw_dir / kind / f"{name}.gz"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(gzip.compress(data, mtime=0))

    def log_health(self, values):
        self.health_file.parent.mkdir(parents=True, exist_ok=True)
        is_new = not self.health_file.exists()
        with self.health_file.open("a", encoding="utf-8", newline="") as out:
            writer = csv.DictWriter(out, HEALTH_FIELDS, lineterminator="\n")
            if is_new:
                writer.writeheader()
            writer.writerow(values)


def sent_time(row):
    return datetime.fromisoformat(row["sent"])
