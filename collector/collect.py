"""Collect new and updated SACHET alerts. Run hourly: python collector/collect.py"""

import argparse
import sys
import time
from datetime import datetime, timedelta, timezone

from sachet import (
    FEEDS,
    Client,
    FeedError,
    content_hash,
    feed_ids,
    parse_alert,
    parse_polygons,
    polygon_hash,
)
from store import Store, sent_time

# A state can update an alert hours after it was issued, so recent ones are re-read.
REFETCH_WINDOW = timedelta(hours=24)
# Above this many unseen alerts in the 100-item national feed, hourly polling is too slow.
NATIONAL_NEW_WARNING = 50


def now():
    return datetime.now(timezone.utc)


def collect_alert(client, store, url_id, feeds):
    """Fetch one alert and save it if this version is new. Returns (versions, polygons) added."""
    raw = client.alert(url_id)
    digest = content_hash(raw)
    known = store.latest.get(url_id)
    if known and known["content_hash"] == digest and known["polygon_hash"] is not None:
        return 0, 0

    store.save_raw("alerts", f"{url_id}_{digest}.xml", raw)
    alert = parse_alert(raw)
    try:
        sent_time(alert)
    except ValueError as exc:
        raise FeedError(f"{url_id}: bad sent time {alert['sent']!r}") from exc
    if not store.needs_saving(alert["identifier"], digest):
        return 0, 0

    # None means the polygon could not be read and should be tried again.
    shape, rings, new_polygon = None, [], 0
    try:
        raw_polygon = client.polygon(url_id)
        polygon_id, rings = parse_polygons(raw_polygon)
        if polygon_id != alert["identifier"]:
            raise FeedError(f"polygon belongs to {polygon_id}")
        shape = polygon_hash(rings)
        if shape and shape not in store.polygons:
            store.save_raw("polygons", f"{shape}.xml", raw_polygon)
            new_polygon = 1
    except (FeedError, ValueError) as exc:
        print(f"polygon for {url_id}: {exc}", file=sys.stderr)

    already_stored = (alert["identifier"], digest) in store.versions
    if already_stored and shape is None:
        return 0, 0
    store.add(
        {
            "url_id": url_id,
            **alert,
            "content_hash": digest,
            "polygon_hash": shape,
            "polygon_rings": len(rings) if shape is not None else None,
            "source_feeds": feeds,
            "first_seen": now().isoformat(timespec="seconds"),
        }
    )
    return int(not already_stored), new_polygon


def collect_many(client, store, listed):
    """Collect every ID in {url_id: [feeds]}. One bad alert does not stop the run."""
    versions = polygons = failures = 0
    for url_id, feeds in listed.items():
        try:
            added = collect_alert(client, store, url_id, feeds)
            versions += added[0]
            polygons += added[1]
        except FeedError as exc:
            failures += 1
            print(f"alert {url_id}: {exc}", file=sys.stderr)
    return versions, polygons, failures


def read_feeds(client, store):
    """Read every feed. Returns ({url_id: [feeds]}, national IDs, number of failed feeds)."""
    listed, national, failed = {}, [], 0
    for name in FEEDS:
        try:
            page = client.feed(name)
        except FeedError as exc:
            failed += 1
            print(f"feed {name}: {exc}", file=sys.stderr)
            continue
        store.save_raw("feeds", f"{name}.html", page)
        ids = feed_ids(page)
        if name == "india":
            national = ids
        for url_id in ids:
            listed.setdefault(url_id, []).append(name)
    return listed, national, failed


def run(client, store, run_id):
    started = time.monotonic()
    listed, national, feeds_failed = read_feeds(client, store)
    national_new = sum(url_id not in store.latest for url_id in national)

    cutoff = now() - REFETCH_WINDOW
    wanted = {i: feeds for i, feeds in listed.items() if i not in store.latest}
    for url_id, row in store.latest.items():
        if sent_time(row) >= cutoff:
            wanted[url_id] = listed.get(url_id, row["source_feeds"])

    versions, polygons, failures = collect_many(client, store, wanted)
    health = {
        "run_id": run_id,
        "seconds": round(time.monotonic() - started),
        "feeds_ok": len(FEEDS) - feeds_failed,
        "feeds_failed": feeds_failed,
        "ids_listed": len(listed),
        "national_new": national_new,
        "fetched": len(wanted),
        "new_versions": versions,
        "new_polygons": polygons,
        "failures": failures,
    }
    store.log_health(health)
    print(" ".join(f"{key}={value}" for key, value in health.items()))

    if national_new > NATIONAL_NEW_WARNING and len(store.latest) > len(national):
        print(f"::warning::{national_new} of {len(national)} national alerts were new")
    if store.latest:
        newest = max(sent_time(row) for row in store.latest.values())
        if now() - newest > timedelta(hours=24):
            print(f"::warning::no new alert since {newest.isoformat()}")
    if not national:
        print("::error::the national feed listed no alerts")
        return 1
    if wanted and failures == len(wanted):
        print("::error::every alert failed")
        return 1
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", default="data", help="folder for parsed alerts and the log")
    parser.add_argument("--raw", default="raw", help="folder for untouched downloads")
    args = parser.parse_args()
    run_id = now().strftime("%Y%m%dT%H%M%SZ")
    return run(Client(), Store(args.data, args.raw, run_id), run_id)


if __name__ == "__main__":
    sys.exit(main())
