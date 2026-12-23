"""Gather everything the dashboard shows into the files in web/public/.

data.json is built into the page. airfields.json (fog nights at other airports) and
places.json (warnings by town) are larger and load only when someone asks for them.

Run after warning_chain.py, fog.py, rain.py and outcomes.py: python analysis/build_site.py
"""

import json
from collections import Counter
from datetime import datetime, time
from itertools import groupby
from pathlib import Path

import numpy as np

import fog
import outcomes
import pages
import places
import rain
from hazards import WORDS, types_of
from rainfall import DEGREES, NORTH, SHAPE, WEST, Rainfall, cells_inside
from sources import CACHE, load_reports
from warning_chain import START, is_relay, load, relay_times, when

# Two real warnings shown in full, chosen by hand.
EXAMPLE_LATE = "1797034281638024"
EXAMPLE_TWO_LANGUAGES = "1797204365562036"
NIGHTS_AIRPORT = "VIAR"
CELL = 0.5
# The rain map joins two satellite cells each way and keeps the latest month.
JOIN = 2
RAIN_DAYS = 30
# Daily rain classes, mostly the India Meteorological Department's, in millimetres.
RAIN_CLASSES = (0.5, 2.5, 7.5, 15.6, 35.5, 64.5, 115.6)
# Corrections and clearer names for airports as the weather archive lists them.
AIRPORT_NAMES = {
    "VIPT": "Pantnagar",
    "VILD": "Ludhiana",
    "VOBL": "Bengaluru",
    "VOBG": "Bengaluru HAL",
    "VIDN": "Dehradun",
    "VIDP": "Delhi",
}


def state_name(sender):
    return sender.rsplit("-", 1)[0].replace("-", " ")


def local(value):
    return value.astimezone(fog.IST).isoformat(timespec="minutes")


def relay_points(rows):
    """One compact entry per relay, with state and event names held once."""
    relays = sorted((row for row in rows if is_relay(row)), key=lambda row: when(row["ref_sent"]))
    states = sorted({state_name(row["sender"]) for row in relays})
    events = sorted({row["info"][0]["event"] for row in relays})
    kinds = list(WORDS)
    points = []
    for row in relays:
        minutes, lost = relay_times(row)
        points.append(
            [
                local(when(row["ref_sent"]))[:16],
                round(minutes, 2),
                None if lost is None else round(100 * lost),
                states.index(state_name(row["sender"])),
                events.index(row["info"][0]["event"]),
                [kinds.index(name) for name in types_of(row)],
            ]
        )
    return {"states": states, "events": events, "types": kinds, "points": points}


def example(rows, url_id):
    row = next((row for row in rows if row["url_id"] == url_id), None)
    if row is None:
        return None
    minutes, lost = relay_times(row)
    return {
        "state": state_name(row["sender"]),
        "agency": row["ref_sender"],
        "event": row["info"][0]["event"],
        "issued": local(when(row["ref_sent"])),
        "relayed": local(when(row["sent"])),
        "expires": local(when(row["info"][0]["expires"])),
        "minutes": round(minutes),
        "lost_percent": round(100 * lost),
        "instruction": row["info"][0]["instruction"],
        "texts": [
            {"language": block["language"], "text": block["headline"]} for block in row["info"]
        ],
    }


def cells_of(rings):
    """Half-degree squares a warned area touches: those on its edge and those inside it."""
    touched = set()
    for ring in rings:
        touched |= {(int(lon // CELL), int(lat // CELL)) for lon, lat in ring}
        columns = [int(lon // CELL) for lon, _ in ring]
        lines = [int(lat // CELL) for _, lat in ring]
        for column in range(min(columns), max(columns) + 1):
            for line in range(min(lines), max(lines) + 1):
                if (column, line) not in touched and fog.inside(
                    (column + 0.5) * CELL, (line + 0.5) * CELL, ring
                ):
                    touched.add((column, line))
    return touched


def warned_cells(rows):
    """[[column, line, warnings, fog warnings]] over all warned areas."""
    uses, fog_uses = Counter(), Counter()
    for row in rows:
        if row["polygon_hash"]:
            uses[row["polygon_hash"]] += 1
            fog_uses[row["polygon_hash"]] += "fog" in row["info"][0]["event"].lower()
    total, foggy = Counter(), Counter()
    for digest, count in uses.items():
        for cell in cells_of(fog.load_rings(digest)):
            total[cell] += count
            foggy[cell] += fog_uses[digest]
    return [[*cell, total[cell], foggy[cell]] for cell in sorted(total)]


def airport_places(stations, fog_result):
    """[[name, lon, lat, nights under 200 m, of which unwarned]] for every airport."""
    nights = {
        name: (item["fog_nights"], item["fog_nights"] - item["warned"])
        for name, item in fog_result["missed_fog"].items()
    }
    nights |= {
        name: (count, count)
        for name, count in fog_result["fog_nights_at_airports_never_in_an_alert"].items()
    }
    # The archive lists a few airports under two codes, so the one with more fog nights is kept.
    places = {}
    for code, place in stations.items():
        name = AIRPORT_NAMES.get(code, place["name"])
        spot = (name, round(place["lon"], 1), round(place["lat"], 1))
        row = [name, round(place["lon"], 2), round(place["lat"], 2), *nights.get(code, (0, 0))]
        if spot not in places or row[3] > places[spot][3]:
            places[spot] = row
    return list(places.values())


def fog_alerts_at(rows, stations):
    """{airport code: the fog alerts whose outline holds the airport}."""
    lons, lats = (np.array([place[key] for place in stations.values()]) for key in ("lon", "lat"))
    result = {code: [] for code in stations}
    for row in rows:
        if "fog" in row["info"][0]["event"].lower() and row["polygon_hash"]:
            covered = places.inside(lons, lats, fog.load_rings(row["polygon_hash"]))
            for code, is_covered in zip(stations, covered):
                if is_covered:
                    result[code].append(row)
    return result


def night_rows(alerts, reports, last_time):
    """Visibility and alerts in force at one airport, for each noon-to-noon night."""
    airport = fog.Airport(reports)
    result = []
    night = START.date()
    while True:
        begins = datetime.combine(night, time(12), fog.IST)
        ends = begins + fog.DAY
        if ends > last_time:
            return result

        def hours(moment, begins=begins):
            return round((moment - begins).total_seconds() / 3600, 2)

        readings = [
            [hours(moment), min(metres, 9999)]
            for moment, metres in zip(airport.times, airport.metres)
            if begins <= moment < ends
        ]
        in_force = []
        for row in alerts:
            opens, closes = fog.window(row)
            opens = max(opens, when(row["sent"]))
            if opens < ends and closes > begins and opens < closes:
                in_force.append([max(hours(opens), 0), min(hours(closes), 24)])
        result.append({"night": night.isoformat(), "readings": readings, "alerts": sorted(in_force)})
        night += fog.DAY


def airfields(fog_result, stations, alerts, reports, last_time):
    """Nights at every airport that had fog on at least one, most foggy nights first."""
    counts = {
        code: (item["fog_nights"], item["warned"])
        for code, item in fog_result["missed_fog"].items()
        if item["fog_nights"]
    }
    counts |= {
        code: (count, 0)
        for code, count in fog_result["fog_nights_at_airports_never_in_an_alert"].items()
    }
    return [
        {
            "name": AIRPORT_NAMES.get(code, stations[code]["name"]),
            "fog_nights": nights,
            "warned": warned,
            "nights": night_rows(alerts[code], reports[code], last_time),
        }
        for code, (nights, warned) in sorted(counts.items(), key=lambda item: -item[1][0])
        if code != NIGHTS_AIRPORT
    ]


def save(name, data):
    out = Path("web/public", name)
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"{out}: {out.stat().st_size / 1024:.0f} KB")


def pack(values):
    """Runs of equal classes as a letter and a count: a12bc3."""
    runs = ((chr(97 + int(value)), len(list(run))) for value, run in groupby(values.ravel()))
    return "".join(letter + (str(count) if count > 1 else "") for letter, count in runs)


def joined(grid, how):
    rows, columns = SHAPE[0] // JOIN, SHAPE[1] // JOIN
    blocks = grid[: rows * JOIN, : columns * JOIN].reshape(rows, JOIN, columns, JOIN)
    return how(blocks, axis=(1, 3))


def rain_map(rows, rain_result):
    """Daily rain over India with the areas under a rain or thunder alert, and the heavy spots."""
    rainfall = Rainfall.load()
    alerts = [row for row in rows if rain.kind_of(row) and row["msg_type"] != "Cancel"]
    everywhere = tuple(index.ravel() for index in np.indices(SHAPE))
    areas = {
        digest: cells_inside(fog.load_rings(digest))
        for digest in {row["polygon_hash"] for row in alerts if row["polygon_hash"]}
    }
    heavy = {}
    for place in rain_result["heavy_rain"]["places"]:
        heavy.setdefault(place["day_ending"], []).append(
            [place["lon"], place["lat"], place["millimetres"], int(place["warned"])]
        )
    days = []
    begins = datetime.combine(START.date(), time(8, 30), fog.IST)
    while begins + fog.DAY <= rainfall.ends:
        ends = begins + fog.DAY
        totals = rainfall.totals(everywhere, begins, ends)
        if totals is not None:
            warned = np.zeros(SHAPE, dtype=bool)
            count = 0
            for row in alerts:
                opens, closes = fog.window(row)
                if max(opens, when(row["sent"])) < ends and closes > begins:
                    count += 1
                    if areas.get(row["polygon_hash"]):
                        warned[areas[row["polygon_hash"]]] = True
            days.append(
                {
                    "ends": ends.date().isoformat(),
                    "rain": pack(np.digitize(joined(totals.reshape(SHAPE), np.mean), RAIN_CLASSES)),
                    "warned": pack(joined(warned, np.max)),
                    "alerts": count,
                    "heavy": heavy.get(ends.date().isoformat(), []),
                }
            )
        begins = ends
    return {
        "west": WEST,
        "north": NORTH,
        "cell": round(DEGREES * JOIN, 2),
        "rows": SHAPE[0] // JOIN,
        "columns": SHAPE[1] // JOIN,
        "days": days[-RAIN_DAYS:],
    }


def main():
    chain = json.loads(Path("results/warning_chain.json").read_text(encoding="utf-8"))
    fog_result = json.loads(Path("results/fog.json").read_text(encoding="utf-8"))
    rain_result = json.loads(Path("results/rain.json").read_text(encoding="utf-8"))
    other = json.loads(Path("results/outcomes.json").read_text(encoding="utf-8"))
    stations = json.loads((CACHE / "stations.json").read_text(encoding="utf-8"))
    fires = outcomes.Fires(Path("data", "fires"))
    reports = {name: load_reports(name) for name in stations}
    heat, air = (
        {name: outcomes.Series(items, read) for name, items in reports.items()}
        for read in (outcomes.temperature, outcomes.wind)
    )
    last = max(items[-1][0] for items in reports.values() if items)
    rows = [row for row in load("data") if when(row["ref_sent"] or row["sent"]) >= START]
    fog_alerts, fog_to = fog_alerts_at(rows, stations), when(fog_result["to"])
    delays = chain["relay_delay"]["by_state"]
    script = chain["no_indian_script"]["by_state"]
    not_relayed = chain["not_relayed"]["by_state"]
    names = {state_name(name) for name in (*delays, *script)} | set(not_relayed)
    by_name = lambda table: {state_name(key): value for key, value in table.items()}  # noqa: E731
    delays, script = by_name(delays), by_name(script)

    data = {
        "as_of": chain["as_of"],
        "from": chain["from"],
        "newest": local(max(when(row["sent"]) for row in rows)),
        "warnings": chain["warnings"],
        "relay": chain["relay_delay"]["all"],
        "relays": relay_points(rows),
        "slowest": chain["relay_delay"]["slowest"],
        "states": [
            {
                "name": name,
                "delay": delays.get(name),
                "not_relayed": not_relayed.get(name),
                "no_script": script.get(name),
            }
            for name in sorted(names - {"Unknown"})
        ],
        "not_relayed": chain["not_relayed"]["all"],
        "no_script": chain["no_indian_script"]["all"],
        "instruction": chain["instruction_field"],
        "late": example(load("data"), EXAMPLE_LATE),
        "two_languages": example(load("data"), EXAMPLE_TWO_LANGUAGES),
        "fog": {
            key: fog_result[key]
            for key in (
                "fog_alerts",
                "scored",
                "to",
                "dense_alerts_under_200m",
                "very_dense_alerts_under_200m",
                "very_dense_alerts_under_50m",
            )
        },
        "amritsar": {
            "name": stations[NIGHTS_AIRPORT]["name"],
            **fog_result["missed_fog"].get(NIGHTS_AIRPORT, {}),
            "nights": night_rows(fog_alerts[NIGHTS_AIRPORT], reports[NIGHTS_AIRPORT], fog_to),
        },
        "rain": {
            "to": rain_result["rain_to"],
            "rain": rain_result["rain"],
            "thunder": rain_result["thunder"],
            "heavy": {
                key: value for key, value in rain_result["heavy_rain"].items() if key != "places"
            },
            "check": rain_result["satellite_check"],
            "map": rain_map(rows, rain_result),
        },
        "types": chain["by_type"],
        "waiting": pages.waiting(chain["by_type"]),
        "board": pages.board(rows, when(chain["as_of"])),
        "bolts": pages.bolts(rows, rain_result),
        "avalanches": pages.avalanches(rows),
        "fire": pages.fire_page(rows, other, fires, pack, joined),
        "cold": pages.cold_page(rows, other, AIRPORT_NAMES, stations, heat, last),
        "wind": pages.wind_page(rows, other, air, last),
        "cell_degrees": CELL,
        "cells": warned_cells(rows),
        "airports": airport_places(stations, fog_result),
    }
    save("data.json", data)
    save("airfields.json", airfields(fog_result, stations, fog_alerts, reports, fog_to))
    heard = {
        code: AIRPORT_NAMES.get(code, place["name"])
        for code, place in stations.items()
        if reports[code]
    }
    scores = {"fog": fog_result, "rain": rain_result, "outcomes": other}
    save("places.json", places.look_up(rows, when(chain["as_of"]), Rainfall.load(), scores, heard))


if __name__ == "__main__":
    main()
