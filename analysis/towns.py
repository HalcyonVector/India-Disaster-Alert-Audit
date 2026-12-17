"""Make analysis/towns.csv, the list of Indian towns people can look up.

The towns come from GeoNames, which is open under CC BY 4.0. The list changes slowly,
so it is kept in the repository. To renew it: python analysis/towns.py
"""

import csv
import io
import zipfile
from pathlib import Path

import httpx

SOURCE = "https://download.geonames.org/export/dump/"
OUT = Path(__file__).with_name("towns.csv")
SMALLEST = 5000
# Seats of a state or district are kept whatever their size. Suburbs and abandoned places are not.
SEATS = {"PPLC", "PPLA", "PPLA2"}
LEFT_OUT = {"PPLX", "PPLQ"}


def names_by_code(text):
    """{code: plain name} for the states or districts of India."""
    rows = (line.split("\t") for line in text.splitlines() if line.startswith("IN."))
    return {row[0]: row[2].removesuffix(" Division").removesuffix(" district") for row in rows}


def pick(text, states, districts):
    """[name, district, state, lon, lat, people] for each town, largest first."""
    towns = []
    for line in text.splitlines():
        row = line.split("\t")
        people, kind = int(row[14]), row[7]
        if row[8] != "IN" or kind in LEFT_OUT or (people < SMALLEST and kind not in SEATS):
            continue
        state = states.get(f"IN.{row[10]}")
        if state:
            district = districts.get(f"IN.{row[10]}.{row[11]}", "")
            towns.append([row[2], district, state, round(float(row[5]), 3), round(float(row[4]), 3), people])
    return sorted(towns, key=lambda town: (-town[5], town[0]))


def main():
    with httpx.Client(timeout=120, follow_redirects=True) as client:
        read = lambda name: client.get(SOURCE + name).raise_for_status()  # noqa: E731
        states = names_by_code(read("admin1CodesASCII.txt").text)
        districts = names_by_code(read("admin2Codes.txt").text)
        with zipfile.ZipFile(io.BytesIO(read("cities1000.zip").content)) as archive:
            towns = pick(archive.read("cities1000.txt").decode("utf-8"), states, districts)
    with OUT.open("w", encoding="utf-8", newline="") as out:
        writer = csv.writer(out, lineterminator="\n")
        writer.writerow(["name", "district", "state", "lon", "lat", "people"])
        writer.writerows(towns)
    print(len(towns), "towns in", len({(town[1], town[2]) for town in towns}), "districts")


if __name__ == "__main__":
    main()
