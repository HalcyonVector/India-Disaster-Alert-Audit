"""Compare rain and thunderstorm alerts with satellite rainfall and airport thunder reports.

The rules are fixed in docs/rain_method.md. Run analysis/sources.py and
analysis/rainfall.py first, then python analysis/rain.py. Writes results/rain.json.
"""

import argparse
import json
import re
from bisect import bisect_left, bisect_right
from datetime import datetime, time, timedelta
from pathlib import Path

import numpy as np

import fog
from rainfall import Rainfall, cell_at, cells_inside, centre_of
from sources import CACHE, load_reports
from warning_chain import START, load, share, when

RAIN_DAY, STRONG, HEAVY = 2.5, 10, 64.5
BLOCK = timedelta(hours=3)
WEATHER = re.compile(
    r"^(VC|[-+])?(MI|BC|PR|DR|BL|SH|TS|FZ)?((?:DZ|RA|SN|SG|PL|GR|GS|UP|BR|FG|FU|HZ|DU|SA|SQ|FC|SS|DS|PO)*)$"
)


def weather(report):
    """(thunder, rain) in the present weather of a METAR, or None if it cannot be read."""
    tokens = report.split()
    start = next((i for i, token in enumerate(tokens) if fog.REPORT_TIME.match(token)), None)
    if start is None or len(tokens) == start + 1:
        return None
    thunder = rain = False
    for token in tokens[start + 1 :]:
        if token in fog.TREND:
            break
        match = WEATHER.match(token)
        if match:
            thunder |= match.group(2) == "TS"
            rain |= "RA" in match.group(3) or "DZ" in match.group(3)
    return thunder, rain


class Station:
    def __init__(self, reports):
        readings = [(moment, weather(text)) for moment, text in reports]
        readings = [(moment, seen) for moment, seen in readings if seen is not None]
        self.times = [moment for moment, _ in readings]
        self.seen = [seen for _, seen in readings]

    def reported(self, opens, closes):
        """(thunder, rain) at any time in the window, or None if under half its hours have a report."""
        first, last = bisect_left(self.times, opens), bisect_right(self.times, closes)
        hours = (closes - opens).total_seconds() / 3600
        covered = {int((moment - opens).total_seconds() // 3600) for moment in self.times[first:last]}
        if hours <= 0 or len(covered) < hours / 2:
            return None
        return tuple(any(kind) for kind in zip(*self.seen[first:last]))


def kind_of(row):
    """'thunder', 'rain' or None, from the event name."""
    event = row["info"][0]["event"].lower()
    if "thunder" in event or "lightning" in event:
        return "thunder"
    return "rain" if "rain" in event else None


def rain_seen(rainfall, cells, opens, closes):
    """The three rain measures for an area and window, or None if it cannot be judged."""
    totals = rainfall.totals(cells, opens, closes)
    if totals is None:
        return None
    return {
        "rain": bool(totals.max() >= RAIN_DAY),
        "strong": bool(totals.max() >= STRONG),
        "area": float((totals >= RAIN_DAY).mean()),
    }


def thunder_seen(stations, names, opens, closes):
    heard = [stations[name].reported(opens, closes) for name in names]
    heard = [item[0] for item in heard if item is not None]
    return any(heard) if heard else None


def other_days(opens, closes, last_time):
    """The same clock hours on every other day of the study."""
    shift = -((opens - START) // fog.DAY)
    while closes + shift * fog.DAY <= last_time:
        if shift:
            yield opens + shift * fog.DAY, closes + shift * fog.DAY
        shift += 1


def average(values):
    values = [value for value in values if value is not None]
    return sum(values) / len(values) if values else None


def score_alerts(alerts, areas, covers, rainfall, stations, last_thunder):
    """One record per alert whose window has ended, with whatever could be judged."""
    scored = []
    for row in alerts:
        opens, closes = fog.window(row)
        cells, names = areas[row["url_id"]], covers[row["url_id"]]
        issued = when(row["ref_sent"] or row["sent"])
        record = {
            "url_id": row["url_id"],
            "sender": row["sender"],
            "event": row["info"][0]["event"],
            "kind": kind_of(row),
            "issued": issued.isoformat(),
            "opens": opens.isoformat(),
            "closes": closes.isoformat(),
            "day": opens.astimezone(fog.IST).date().isoformat(),
            "cells": len(cells[0]) if cells else 0,
        }
        seen = rain_seen(rainfall, cells, opens, closes) if cells else None
        if seen:
            usual = [rain_seen(rainfall, cells, *days) for days in other_days(opens, closes, rainfall.ends)]
            for name, value in seen.items():
                record[f"seen_{name}"] = value
                record[f"chance_{name}"] = average([day and day[name] for day in usual])
            before = rain_seen(rainfall, cells, issued - (closes - opens), issued)
            record["rain_before"] = before and before["rain"]
        if kind_of(row) == "thunder" and names and closes <= last_thunder:
            heard = thunder_seen(stations, names, opens, closes)
            if heard is not None:
                record["airports"] = names
                record["seen_thunder"] = heard
                record["chance_thunder"] = average(
                    thunder_seen(stations, names, *days)
                    for days in other_days(opens, closes, last_thunder)
                )
        if "seen_rain" in record or "seen_thunder" in record:
            scored.append(record)
    return scored


def compare(scored, name):
    """Observed and chance rates, with intervals from resampled days."""
    usable = [item for item in scored if f"seen_{name}" in item]
    return fog.compare(usable, name, group="day")


def already_raining(scored):
    """How often the event already held before the warning was first issued."""
    pairs = [item for item in scored if item.get("rain_before") is not None]
    return share(sum(item["rain_before"] for item in pairs), len(pairs))


def heavy_rain(rows, alerts, rainfall):
    """Every cell and rain day with heavy rain, and whether an alert covered it."""
    known = np.zeros(rainfall.values.shape[1:], dtype=bool)
    areas = {}
    for digest in {row["polygon_hash"] for row in rows if row["polygon_hash"]}:
        areas[digest] = cells_inside(fog.load_rings(digest))
        if areas[digest]:
            known[areas[digest]] = True
    everywhere = np.nonzero(known)
    begins = datetime.combine(START.date(), time(8, 30), fog.IST)
    places, days = [], 0
    while begins + fog.DAY <= rainfall.ends:
        ends = begins + fog.DAY
        totals = rainfall.totals(everywhere, begins, ends)
        if totals is not None:
            days += 1
            warned = np.zeros_like(known)
            for row in alerts:
                opens, closes = fog.window(row)
                if max(opens, when(row["sent"])) < ends and closes > begins:
                    if areas.get(row["polygon_hash"]):
                        warned[areas[row["polygon_hash"]]] = True
            for index in np.nonzero(totals >= HEAVY)[0]:
                cell = int(everywhere[0][index]), int(everywhere[1][index])
                lon, lat = centre_of(*cell)
                places.append(
                    {
                        "day_ending": ends.date().isoformat(),
                        "lon": round(lon, 2),
                        "lat": round(lat, 2),
                        "millimetres": round(float(totals[index])),
                        "warned": bool(warned[cell]),
                    }
                )
        begins = ends
    return {
        "days": days,
        "cells": int(known.sum()),
        "warned": share(sum(place["warned"] for place in places), len(places)),
        "places": places,
    }


def check_satellite(rainfall, stations, places):
    """How well satellite rain and airport rain reports agree, in three-hour blocks."""
    wet_satellite, wet_airport = [], []
    for name, station in stations.items():
        cell = cell_at(places[name]["lon"], places[name]["lat"])
        if cell is None or not station.times:
            continue
        rows, columns = np.meshgrid(*(np.arange(i - 1, i + 2) for i in cell), indexing="ij")
        inside = (
            (rows >= 0)
            & (columns >= 0)
            & (rows < rainfall.values.shape[1])
            & (columns < rainfall.values.shape[2])
        )
        near = rows[inside], columns[inside]
        opens = START
        while opens + BLOCK <= rainfall.ends:
            closes = opens + BLOCK
            reported = station.reported(opens, closes - timedelta(minutes=1))
            totals = rainfall.totals(near, opens, closes)
            if reported is not None and totals is not None:
                if totals.max() >= RAIN_DAY:
                    wet_satellite.append(reported[1])
                if reported[1]:
                    wet_airport.append(bool(totals.max() > 0))
            opens = closes
    return {
        "airport_reported_when_satellite_wet": share(sum(wet_satellite), len(wet_satellite)),
        "satellite_wet_when_airport_reported": share(sum(wet_airport), len(wet_airport)),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", default="data")
    parser.add_argument("--out", default="results/rain.json")
    args = parser.parse_args()

    places = json.loads((CACHE / "stations.json").read_text(encoding="utf-8"))
    stations = {name: Station(load_reports(name)) for name in places}
    last_thunder = max(station.times[-1] for station in stations.values() if station.times)
    rainfall = Rainfall.load()
    rows = [row for row in load(args.data) if when(row["ref_sent"] or row["sent"]) >= START]
    alerts = [row for row in rows if kind_of(row) and row["msg_type"] != "Cancel"]

    areas, covers, held = {}, {}, {}
    for row in alerts:
        digest = row["polygon_hash"]
        if digest not in held:
            rings = fog.load_rings(digest) if digest else []
            held[digest] = cells_inside(rings), [
                name
                for name, place in places.items()
                if any(fog.inside(place["lon"], place["lat"], ring) for ring in rings)
            ]
        areas[row["url_id"]], covers[row["url_id"]] = held[digest]

    scored = score_alerts(alerts, areas, covers, rainfall, stations, last_thunder)
    groups = {}
    for kind in ("rain", "thunder"):
        chosen = [item for item in scored if item["kind"] == kind]
        groups[kind] = {
            "alerts": sum(kind_of(row) == kind for row in alerts),
            "rain_over_2.5mm": compare(chosen, "rain"),
            "rain_over_10mm": compare(chosen, "strong"),
            "area_over_2.5mm": compare(chosen, "area"),
            "already_raining": already_raining(chosen),
        }
    groups["thunder"]["thunder_at_airport"] = compare(scored, "thunder")
    result = {
        "from": START.isoformat(),
        "rain_to": rainfall.ends.isoformat(),
        "thunder_to": last_thunder.isoformat(),
        **groups,
        "heavy_rain": heavy_rain(rows, alerts, rainfall),
        "satellite_check": check_satellite(rainfall, stations, places),
        "alerts": scored,
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8", newline="\n")
    summary = {key: value for key, value in result.items() if key != "alerts"}
    summary["heavy_rain"] = {k: v for k, v in result["heavy_rain"].items() if k != "places"}
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
