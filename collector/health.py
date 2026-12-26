"""Fail when alerts may have been lost, and warn when a schedule was merely skipped.

The national feed lists the latest 100 alerts, so a gap loses something only if about
100 new ones arrive before the next run.

python collector/health.py data/health.csv          time since the last run
python collector/health.py data/health.csv --new    how much of the national list was new to it
"""

import argparse
import csv
import sys
from datetime import datetime, timezone

WARN_HOURS = 3
FAIL_HOURS = 12
FAIL_NEW = 50


def last_run(path):
    """Start time of the newest run in the health log, or None if there is none."""
    with open(path, encoding="utf-8", newline="") as rows:
        ids = [row["run_id"] for row in csv.DictReader(rows)]
    if not ids:
        return None
    return datetime.strptime(max(ids), "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)


def check_gap(path, now):
    started = last_run(path)
    if started is None:
        print("::error::The health log has no runs")
        return 1
    gap = (now - started).total_seconds() / 3600
    mark = "::error::" if gap > FAIL_HOURS else "::warning::" if gap > WARN_HOURS else ""
    print(f"{mark}The last collection started {gap:.1f} hours ago, at {started:%d %b %H:%M} UTC")
    return int(gap > FAIL_HOURS)


def check_new(path):
    with open(path, encoding="utf-8", newline="") as rows:
        runs = sorted(csv.DictReader(rows), key=lambda row: row["run_id"])
    # Everything is new to the very first run.
    if len(runs) < 2:
        return 0
    new = int(runs[-1]["national_new"])
    if new >= FAIL_NEW:
        print(f"::error::{new} alerts on the 100-alert national list were new, so others may have dropped off unseen")
        return 1
    print(f"{new} alerts on the national list were new")
    return 0


def main(argv=None, now=None):
    parser = argparse.ArgumentParser(description="Check that collection is keeping up.")
    parser.add_argument("log")
    parser.add_argument("--new", action="store_true", help="check the newest run instead of the time since it")
    args = parser.parse_args(argv)
    return check_new(args.log) if args.new else check_gap(args.log, now or datetime.now(timezone.utc))


if __name__ == "__main__":
    sys.exit(main())
