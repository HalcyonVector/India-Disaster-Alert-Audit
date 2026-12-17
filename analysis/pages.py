"""The parts of the dashboard data that belong to one disaster type."""

import re
from collections import Counter
from datetime import datetime, time, timedelta

import numpy as np

import fog
from hazards import WORDS, types_of
from rainfall import SHAPE
from warning_chain import (
    RELAY_WAIT,
    START,
    is_agency,
    is_relay,
    relay_times,
    warned_state,
    when,
)

BOARD_DAYS = 30
LATE = 60
LEVELS = ("low", "medium", "high", "extreme")
AVALANCHE = re.compile(r"with (.+?) danger level .*?above (\d{4}) met", re.IGNORECASE)
WEEK = re.compile(r"7 (?:days|दिन)")
GUST = re.compile(r"gusting to (\d+)", re.IGNORECASE)
FIRE_CLASSES = (1, 2, 4, 8, 16)
COLD_AIRPORTS = 5
WIND_AIRPORTS = {"VOPB": "Port Blair", "VOAT": "Agatti"}


def local(value):
    return value.astimezone(fog.IST).isoformat(timespec="minutes")[:16]


def issued(row):
    return when(row["ref_sent"] or row["sent"])


def fate(row, as_of):
    """0 for a warning passed on or sent by a state, 1 for one passed on late, 2 for no relay."""
    if is_relay(row):
        return int(relay_times(row)[0] > LATE)
    if is_agency(row["sender"]) and as_of - issued(row) >= RELAY_WAIT:
        return 2
    return 0


def board(rows, as_of):
    """{type: [[issued, fate]]} for the latest month."""
    newest = max(issued(row) for row in rows)
    result = {}
    for row in sorted(rows, key=issued):
        if newest - issued(row) <= timedelta(days=BOARD_DAYS):
            for name in types_of(row):
                result.setdefault(name, []).append([local(issued(row)), fate(row, as_of)])
    return result


def waiting(by_type):
    return [name for name in WORDS if name not in by_type]


def bolts(rows, rain_result):
    """Each thunder alert: [issued, valid minutes, minutes waited, rain seen, thunder heard, state]."""
    scored = {item["url_id"]: item for item in rain_result["alerts"]}
    result = []
    for row in sorted(rows, key=issued):
        if "thunder" not in types_of(row) or row["msg_type"] == "Cancel":
            continue
        opens, closes = fog.window(row)
        item = scored.get(row["url_id"], {})
        result.append(
            [
                local(issued(row)),
                round((closes - opens).total_seconds() / 60),
                round(relay_times(row)[0], 1) if is_relay(row) else None,
                item.get("seen_rain"),
                item.get("seen_thunder"),
                warned_state(row),
            ]
        )
    return result


def avalanches(rows):
    """[issued, metres, danger level, state, places] for alerts that state a height."""
    result = []
    for row in sorted(rows, key=issued):
        if "avalanche" not in row["info"][0]["event"].lower():
            continue
        text = next((b["headline"] for b in row["info"] if AVALANCHE.search(b["headline"])), None)
        if text is None:
            continue
        level, metres = AVALANCHE.search(text).groups()
        level = next((i for i, name in enumerate(LEVELS) if name in level.lower()), 0)
        places = text.split(" over ")[-1].split(" in next")[0]
        result.append([local(issued(row)), int(metres), level, warned_state(row), places])
    return result


def middle(rings):
    """The middle of the largest ring's bounding box."""
    ring = max(rings, key=len)
    return [round((min(p[i] for p in ring) + max(p[i] for p in ring)) / 2, 2) for i in (0, 1)]


def fire_page(rows, outcomes_result, fires, pack, joined):
    scored = {item["url_id"]: item for item in outcomes_result["records"]["fire"]}
    alerts = []
    for row in sorted(rows, key=issued):
        if "fire" not in types_of(row) or not row["polygon_hash"]:
            continue
        rings = fog.load_rings(row["polygon_hash"])
        if rings:
            opens, closes = fog.window(row)
            item = scored.get(row["url_id"], {})
            alerts.append(
                [*middle(rings), opens.date().isoformat(), closes.date().isoformat(),
                 warned_state(row), item.get("fires")]
            )  # fmt: skip
    repeats = Counter((*alert[:3], alert[4]) for alert in alerts)
    days = []
    for day in fires.days[-BOARD_DAYS:]:
        begins = datetime.fromisoformat(day).replace(tzinfo=fires.begins.tzinfo)
        grid = np.zeros(SHAPE, dtype=int)
        first, last = (np.searchsorted(np.array(fires.times), edge) for edge in (begins, begins + fog.DAY))
        np.add.at(grid, tuple(fires.cells[first:last].T), 1)
        days.append(
            {
                "day": day,
                "total": int(grid.sum()),
                "fires": pack(np.digitize(joined(grid, np.sum), FIRE_CLASSES)),
            }
        )
    group = [row for row in rows if "fire" in types_of(row)]
    hours = [(closes - opens).total_seconds() / 3600 for opens, closes in map(fog.window, group)]
    return {
        **outcomes_result["fire"],
        "week_text": sum(any(WEEK.search(b["headline"]) for b in row["info"]) for row in group),
        "one_day": sum(value <= 24 for value in hours),
        "spots": len({tuple(alert[:2]) for alert in alerts}),
        "most_repeated": max(
            ([count, state, day] for (_, _, day, state), count in repeats.items()), default=None
        ),
        "places": alerts,
        "days": days,
    }


def daily_range(series, first, last):
    """[[day, lowest, highest]] for Indian days with reports in at least half the hours."""
    result = []
    while first < last:
        begins = datetime.combine(first, time(0), fog.IST)
        values = series.within(begins, begins + fog.DAY - timedelta(minutes=1))
        if values:
            result.append([first.isoformat(), min(values), max(values)])
        first += fog.DAY
    return result


def cold_page(rows, outcomes_result, names, places, series, last):
    """Daily temperatures at the airports most often inside a cold or frost alert."""
    uses = Counter(
        airport["name"]
        for item in outcomes_result["records"]["cold"]
        for airport in item["airports"]
    )
    today = last.astimezone(fog.IST).date()
    windows = {}
    for item in outcomes_result["records"]["cold"]:
        for airport in item["airports"]:
            windows.setdefault(airport["name"], []).append([item["opens"][:16], item["closes"][:16]])
    records = outcomes_result["records"]["cold"]
    airports = [
        {
            "name": names.get(code, places[code]["name"]),
            "mark": 0 if places[code]["elevation"] > 1000 else 4,
            "days": daily_range(series[code], max(START.date(), today - BOARD_DAYS * fog.DAY), today),
            "alerts": windows[code],
        }
        for code, _ in uses.most_common()
    ]
    return {
        **outcomes_result["cold"],
        "colder": sum(item.get("seen_event", False) for item in records),
        "reached_mark": sum(any(a["reached_mark"] for a in item["airports"]) for item in records),
        # Some airports close at night, so they have no full day to show.
        "airports": [airport for airport in airports if airport["days"]][:COLD_AIRPORTS],
    }


def wind_page(rows, outcomes_result, air, last):
    """Wind reports at the two island airports, with the alerts that covered them."""
    records = outcomes_result["records"]["wind"]
    gusts = [
        int(match.group(1))
        for row in rows
        if "wind" in types_of(row)
        for block in row["info"]
        if (match := GUST.search(block["headline"]))
    ]
    begins = max(START, last - BOARD_DAYS * fog.DAY)
    return {
        **outcomes_result["wind"],
        "warned_kmh": max(gusts, default=None),
        "strongest_kmh": max((item["strongest_kmh"] for item in records), default=None),
        "from": local(begins),
        "airports": [
            {
                "name": name,
                "reports": [
                    [round((moment - begins).total_seconds() / 3600, 1), value]
                    for moment, value in zip(air[code].times, air[code].values)
                    if moment >= begins
                ],
                "alerts": [
                    [
                        round((when(item[edge]) - begins).total_seconds() / 3600, 1)
                        for edge in ("opens", "closes")
                    ]
                    for item in records
                    if code in item["airports"]
                ],
            }
            for code, name in WIND_AIRPORTS.items()
        ],
    }

