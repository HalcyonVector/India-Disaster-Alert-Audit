"""Satellite rainfall over India, every half hour, from NASA's IMERG estimate.

The Iowa Environmental Mesonet keeps one world image per half hour. Only India is
kept here, one file per day in cache/rain/, so each image is downloaded once.
Run before analysis/rain.py: python analysis/rainfall.py
"""

import io
import time
from datetime import datetime, timedelta, timezone

import httpx
import numpy as np
from PIL import Image

from sources import CACHE, FIRST_DAY

ARCHIVE = "https://mesonet.agron.iastate.edu/archive/data/{0:%Y/%m/%d}/GIS/imerg/p30m_{0:%Y%m%d%H%M}"
DAY = timedelta(days=1)
SLOT = timedelta(minutes=30)
SLOTS = 48
PAUSE = 0.5
RETRY_WAITS = (10, 30, 60, 120)
# Cells of 0.1 degrees, counted from 180 W and 90 N. The slice covers 67-98.5 E and 6-38 N.
DEGREES = 0.1
WEST, NORTH = 67.0, 38.0
ROWS, COLUMNS = slice(520, 840), slice(2470, 2785)
SHAPE = (320, 315)
MISSING = 255

# The archive stores 0.25 mm steps up to 50 mm, then 1 mm steps up to 102 mm.
MILLIMETRES = np.array(
    [value * 0.25 if value <= 200 else value - 151.0 for value in range(255)] + [np.nan],
    dtype=np.float32,
)


def read_image(content):
    """The India part of one world image, as stored values."""
    with Image.open(io.BytesIO(content)) as image:
        if image.size != (3600, 1800):
            raise ValueError(f"unexpected image size {image.size}")
        return np.asarray(image, dtype=np.uint8)[ROWS, COLUMNS]


def get(client, url):
    """One file, or None if the archive does not have it. Dropped connections are tried again,
    and a request to slow down waits as long as the archive asks, up to five minutes."""
    for wait in (*RETRY_WAITS, None):
        try:
            reply = client.get(url)
            if reply.status_code == 404:
                return None
            return reply.raise_for_status()
        except httpx.HTTPError as error:
            if wait is None:
                raise
            asked = getattr(getattr(error, "response", None), "headers", {}).get("retry-after", "")
            time.sleep(min(int(asked), 300) if asked.isdigit() else wait)


def is_late_run(client, day):
    """Is the whole day in the more complete "Late" version? The last half hour settles it."""
    reply = get(client, ARCHIVE.format(day + DAY - SLOT) + ".json")
    return reply is not None and reply.json()["source"] in ("L", "F")


def fetch_day(client, day):
    """All 48 half hours of one UTC day. Images the archive does not have are marked missing."""
    grid = np.full((SLOTS, *SHAPE), MISSING, dtype=np.uint8)
    for slot in range(SLOTS):
        time.sleep(PAUSE)
        reply = get(client, ARCHIVE.format(day + slot * SLOT) + ".png")
        if reply is not None:
            grid[slot] = read_image(reply.content)
    return grid


def fetch_rainfall(client, cache=CACHE):
    """Save every finished day not saved before. Returns the number of days held."""
    folder = cache / "rain"
    folder.mkdir(parents=True, exist_ok=True)
    day = FIRST_DAY
    while day < datetime.now(timezone.utc) - DAY:
        path = folder / f"{day:%Y%m%d}.npz"
        if not path.exists():
            # If the archive keeps refusing, stop here: the days already saved are still used,
            # and the next run carries on from this day.
            try:
                if not is_late_run(client, day):
                    break
                grid = fetch_day(client, day)
            except httpx.HTTPError as error:
                print(f"rain archive unavailable from {day:%d %b}, trying again next run: {error}")
                break
            # Written under another name first, so a stopped run never leaves half a file.
            part = path.with_suffix(".part")
            with part.open("wb") as out:
                np.savez_compressed(out, rain=grid)
            part.replace(path)
            print(f"rain {day:%d %b}")
        day += DAY
    return len(list(folder.glob("*.npz")))


class Rainfall:
    """Rain by half hour and cell, from the first saved day with no gaps between days."""

    def __init__(self, values, begins):
        self.values = values
        self.begins = begins
        self.ends = begins + len(values) * SLOT

    @classmethod
    def load(cls, cache=CACHE):
        days = []
        while (path := cache / "rain" / f"{FIRST_DAY + len(days) * DAY:%Y%m%d}.npz").exists():
            with np.load(path) as saved:
                days.append(saved["rain"])
        if not days:
            raise SystemExit("no rainfall saved: run analysis/rainfall.py first")
        return cls(np.concatenate(days), FIRST_DAY)

    def totals(self, cells, opens, closes):
        """Millimetres in each cell over the window, or None if under half of it is available."""
        # Half hours that start inside the window, so both ends round up.
        first = -((self.begins - opens) // SLOT)
        last = -((self.begins - closes) // SLOT)
        wanted = last - first
        if wanted <= 0 or first < 0 or last > len(self.values):
            return None
        rows, columns = cells
        rain = MILLIMETRES[self.values[first:last, rows, columns]]
        if (~np.isnan(rain)).any(axis=1).sum() < wanted / 2:
            return None
        return np.nansum(rain, axis=0)


def cell_at(lon, lat):
    """(row, column) of the cell holding a place, or None outside the saved area."""
    row, column = int((NORTH - lat) / DEGREES), int((lon - WEST) / DEGREES)
    return (row, column) if 0 <= row < SHAPE[0] and 0 <= column < SHAPE[1] else None


def centre_of(row, column):
    """(lon, lat) of a cell's centre."""
    return WEST + (column + 0.5) * DEGREES, NORTH - (row + 0.5) * DEGREES


def cells_inside(rings):
    """(rows, columns) of the cells whose centre is in any ring, or the middle cell of a tiny area."""
    found = set()
    for ring in rings:
        lats = [lat for _, lat in ring]
        top = max(int((NORTH - max(lats)) / DEGREES), 0)
        bottom = min(int((NORTH - min(lats)) / DEGREES) + 1, SHAPE[0])
        for row in range(top, bottom):
            lat = centre_of(row, 0)[1]
            crossings = sorted(
                (x2 - x1) * (lat - y1) / (y2 - y1) + x1
                for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1])
                if (y1 > lat) != (y2 > lat)
            )
            for enters, leaves in zip(crossings[::2], crossings[1::2]):
                first = max(int(np.ceil((enters - WEST) / DEGREES - 0.5)), 0)
                last = min(int(np.ceil((leaves - WEST) / DEGREES - 0.5)), SHAPE[1])
                found.update((row, column) for column in range(first, last))
    if not found and rings:
        points = [point for ring in rings for point in ring]
        middle = cell_at(
            (min(lon for lon, _ in points) + max(lon for lon, _ in points)) / 2,
            (min(lat for _, lat in points) + max(lat for _, lat in points)) / 2,
        )
        found = {middle} if middle else set()
    if not found:
        return None
    rows, columns = zip(*sorted(found))
    return np.array(rows), np.array(columns)


def main():
    with httpx.Client(timeout=60, follow_redirects=True) as client:
        print(fetch_rainfall(client), "days of rainfall")


if __name__ == "__main__":
    main()
