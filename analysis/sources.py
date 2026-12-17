"""Download the inputs the fog study needs: alert polygons and airport reports.

Run before analysis/fog.py: python analysis/sources.py
Everything is kept in cache/, so later runs fetch only what is new.
"""

import csv
import io
import json
import os
import tarfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx

REPO = "HalcyonVector/India-Disaster-Alert-Audit"
RELEASES = f"https://api.github.com/repos/{REPO}/releases"
STATIONS = "https://mesonet.agron.iastate.edu/geojson/network/IN__ASOS.geojson"
REPORTS = "https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py"
FIRST_DAY = datetime(2026, 11, 25, tzinfo=timezone.utc)
CACHE = Path("cache")
GROUP = 50
PAUSE = 30


def fetch_polygons(client, cache=CACHE):
    """Copy polygon files out of the raw release archives not read before."""
    folder = cache / "polygons"
    folder.mkdir(parents=True, exist_ok=True)
    done_file = cache / "archives_read.txt"
    done = set(done_file.read_text().split()) if done_file.exists() else set()
    # GitHub allows few anonymous requests, so a token is used where there is one.
    token = os.environ.get("GH_TOKEN")
    headers = {"Authorization": f"Bearer {token}"} if token else {}

    def listing(url, page=1):
        params = {"per_page": 100, "page": page}
        return client.get(url, params=params, headers=headers).raise_for_status().json()

    for release in listing(RELEASES):
        if not release["tag_name"].startswith("raw-"):
            continue
        page = 1
        while True:
            assets = listing(release["assets_url"], page)
            for asset in assets:
                if asset["name"] in done:
                    continue
                data = client.get(asset["browser_download_url"]).raise_for_status().content
                with tarfile.open(fileobj=io.BytesIO(data)) as archive:
                    for member in archive:
                        path = Path(member.name)
                        if member.isfile() and path.parent.name == "polygons":
                            (folder / path.name).write_bytes(archive.extractfile(member).read())
                with done_file.open("a") as out:
                    out.write(asset["name"] + "\n")
            if len(assets) < 100:
                break
            page += 1
    return len(list(folder.iterdir()))


def fetch_stations(client, cache=CACHE):
    """Indian airports that publish weather reports: {id: {name, lon, lat}}."""
    features = client.get(STATIONS).raise_for_status().json()["features"]
    stations = {
        item["properties"]["sid"]: {
            "name": item["properties"]["sname"],
            "lon": item["geometry"]["coordinates"][0],
            "lat": item["geometry"]["coordinates"][1],
            "elevation": item["properties"]["elevation"],
        }
        for item in features
    }
    (cache / "stations.json").write_text(json.dumps(stations, indent=1), encoding="utf-8")
    return stations


def fetch_reports(client, stations, cache=CACHE):
    """Save every report since the study began, one file per airport.

    The archive limits how often it can be asked, so airports are requested
    in a few large groups with a long pause between them.
    """
    folder = cache / "metar"
    folder.mkdir(parents=True, exist_ok=True)
    end = datetime.now(timezone.utc) + timedelta(days=1)
    names = sorted(stations)
    for start in range(0, len(names), GROUP):
        time.sleep(PAUSE)
        group = names[start : start + GROUP]
        params = {
            "station": group,
            "data": "metar",
            "tz": "Etc/UTC",
            "format": "onlycomma",
            "latlon": "no",
            "report_type": ["3", "4"],
            "year1": FIRST_DAY.year, "month1": FIRST_DAY.month, "day1": FIRST_DAY.day,
            "year2": end.year, "month2": end.month, "day2": end.day,
        }  # fmt: skip
        text = client.get(REPORTS, params=params).raise_for_status().text
        header, *lines = text.splitlines()
        if header != "station,valid,metar":
            raise RuntimeError(f"unexpected reply: {text[:100]!r}")
        by_station = {name: [header] for name in group}
        for line in lines:
            by_station[line.split(",", 1)[0]].append(line)
        for name, kept in by_station.items():
            (folder / f"{name}.csv").write_text("\n".join(kept) + "\n", encoding="utf-8")


def load_reports(station, cache=CACHE):
    """[(UTC time, report text)] in time order."""
    path = cache / "metar" / f"{station}.csv"
    if not path.exists():
        return []
    rows = csv.DictReader(io.StringIO(path.read_text(encoding="utf-8")))
    return sorted(
        (datetime.strptime(row["valid"], "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc), row["metar"])
        for row in rows
    )


def main():
    CACHE.mkdir(exist_ok=True)
    with httpx.Client(timeout=120, follow_redirects=True) as client:
        print(fetch_polygons(client), "polygons")
        stations = fetch_stations(client)
        print(len(stations), "airports")
        fetch_reports(client, stations)
    print("reports saved")


if __name__ == "__main__":
    main()
