"""Fail when the collector has not run for too long, so a skipped schedule shows up as a failed run.

python collector/health.py data/health.csv --hours 3
"""

import argparse
import csv
import sys
from datetime import datetime, timezone


def last_run(path):
    """Start time of the newest run in the health log, or None if there is none."""
    with open(path, encoding="utf-8", newline="") as rows:
        ids = [row["run_id"] for row in csv.DictReader(rows)]
    if not ids:
        return None
    return datetime.strptime(max(ids), "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)


def main(argv=None, now=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("log")
    parser.add_argument("--hours", type=float, default=3)
    args = parser.parse_args(argv)
    now = now or datetime.now(timezone.utc)
    started = last_run(args.log)
    if started is None:
        print("::error::The health log has no runs")
        return 1
    gap = (now - started).total_seconds() / 3600
    if gap > args.hours:
        print(f"::error::The last collection started {gap:.1f} hours ago, at {started:%d %b %H:%M} UTC, more than {args.hours:g} hours")
        return 1
    print(f"last collection {gap:.1f} hours ago, at {started:%d %b %H:%M} UTC")
    return 0


if __name__ == "__main__":
    sys.exit(main())
