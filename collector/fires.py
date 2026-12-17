"""Keep NASA's satellite fire detections, whose open files cover only the last seven days.

Run after collect.py: python collector/fires.py
Writes data/fires/YYYY-MM-DD.csv once for each finished day.
"""

import argparse
import csv
import io
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx

FILES = "https://firms.modaps.eosdis.nasa.gov/data/active_fire/{}_South_Asia_7d.csv"
SATELLITES = ("noaa-20-viirs-c2/csv/J1_VIIRS_C2", "noaa-21-viirs-c2/csv/J2_VIIRS_C2")
WEST, EAST, SOUTH, NORTH = 67, 98.5, 6, 38
# Detections can arrive some hours after the satellite has passed.
SETTLED = timedelta(hours=6)
HEADER = ("time", "lat", "lon", "satellite", "confidence", "power_mw")


def read(text):
    """{day: rows} for confident detections in the box around India."""
    days = {}
    for row in csv.DictReader(io.StringIO(text)):
        lat, lon = float(row["latitude"]), float(row["longitude"])
        days.setdefault(row["acq_date"], [])
        if row["confidence"] == "low" or not (WEST <= lon < EAST and SOUTH < lat <= NORTH):
            continue
        hours = row["acq_time"].zfill(4)
        days[row["acq_date"]].append(
            (
                f"{hours[:2]}:{hours[2:]}",
                f"{lat:.3f}",
                f"{lon:.3f}",
                row["satellite"],
                row["confidence"],
                row["frp"],
            )
        )
    return days


def save(folder, files, now):
    """Write each finished day that every satellite's file covers and that is not held yet."""
    folder.mkdir(parents=True, exist_ok=True)
    saved = []
    for day in sorted(set.intersection(*(set(days) for days in files))):
        ended = datetime.fromisoformat(day).replace(tzinfo=timezone.utc) + timedelta(days=1)
        path = folder / f"{day}.csv"
        if path.exists() or now < ended + SETTLED:
            continue
        with path.open("w", encoding="utf-8", newline="") as out:
            writer = csv.writer(out, lineterminator="\n")
            writer.writerow(HEADER)
            writer.writerows(sorted(row for days in files for row in days[day]))
        saved.append(day)
    return saved


def is_waiting(folder, now):
    """Is the latest finished day still missing?"""
    latest = (now - SETTLED - timedelta(days=1)).date()
    return not (folder / f"{latest.isoformat()}.csv").exists()


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", default="data")
    folder = Path(parser.parse_args().data, "fires")
    now = datetime.now(timezone.utc)
    if not is_waiting(folder, now):
        print("fires are up to date")
        return
    with httpx.Client(timeout=120, follow_redirects=True) as client:
        files = [
            read(client.get(FILES.format(name)).raise_for_status().text) for name in SATELLITES
        ]
    print("saved fires for", ", ".join(save(folder, files, now)) or "no new day")


if __name__ == "__main__":
    main()
