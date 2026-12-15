"""Recover alerts sent before collection started. Run once: python collector/backfill.py

The india-disaster-alerts-api project (MIT) has listed SACHET alert IDs since
26 November 2026. Only its IDs are used: each alert and polygon is downloaded
from SACHET, which still serves alerts after they leave the feed.
https://github.com/shrinivas-sn/india-disaster-alerts-api
"""

import json
import sys

import httpx

from collect import collect_many, now
from sachet import Client
from store import Store

ARCHIVE = "https://raw.githubusercontent.com/shrinivas-sn/india-disaster-alerts-api/archive/archive/"
MONTHS = ("2026-11", "2026-12")


def mirror_ids():
    ids = {}
    for month in MONTHS:
        response = httpx.get(f"{ARCHIVE}{month}.ndjson", timeout=30)
        response.raise_for_status()
        for line in response.text.splitlines():
            if line.strip():
                url_id = str(json.loads(line)["feedId"])
                if url_id.isdigit():
                    ids[url_id] = ["backfill"]
    return ids


def main():
    store = Store("data", "raw", now().strftime("%Y%m%dT%H%M%SZ") + "-backfill")
    listed = mirror_ids()
    missing = {i: feeds for i, feeds in listed.items() if i not in store.latest}
    print(f"{len(listed)} IDs listed, {len(missing)} not collected yet")
    versions, polygons, failures = collect_many(Client(), store, missing)
    print(f"new_versions={versions} new_polygons={polygons} failures={failures}")
    return int(failures > 0)


if __name__ == "__main__":
    sys.exit(main())
