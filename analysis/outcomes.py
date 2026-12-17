"""Compare fire, cold and wind alerts with satellite fire detections and airport reports.

The rules are fixed in docs/fire_cold_wind_method.md. Run analysis/sources.py first, then
python analysis/outcomes.py. Writes results/outcomes.json.
"""

import argparse
import csv
import json
import re
from bisect import bisect_left, bisect_right
from datetime import datetime, timezone
from pathlib import Path
from statistics import median

import numpy as np

import fog
from hazards import types_of
from rainfall import SHAPE, cell_at, cells_inside
from sources import CACHE, load_reports
from warning_chain import START, load, when

MIN_OTHER_DAYS = 10
MIN_GROUP = 20
HILLS = 1000
PLAINS_MARK, HILLS_MARK = 4, 0
STRONG_WIND = 40
KNOT = 1.852
TEMPERATURE = re.compile(r"^(M?)(\d{2})/(?:M?\d{2}|//)?$")
WIND = re.compile(r"^(?:\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?KT$")


def body(report):
    """The tokens of a METAR after its time, without any trend."""
    tokens = report.split()
    start = next((i for i, token in enumerate(tokens) if fog.REPORT_TIME.match(token)), None)
    if start is None:
        return []
    tokens = tokens[start + 1 :]
    return tokens[: next((i for i, token in enumerate(tokens) if token in fog.TREND), len(tokens))]


def temperature(report):
    """Air temperature in whole degrees, or None."""
    for token in body(report):
        match = TEMPERATURE.match(token)
        if match:
            return -int(match.group(2)) if match.group(1) else int(match.group(2))
    return None


def wind(report):
    """The stronger of steady wind and gust in km/h, or None."""
    for token in body(report):
        match = WIND.match(token)
        if match:
            return round(max(int(speed) for speed in match.groups() if speed) * KNOT)
    return None


class Series:
    """One measured value over time at one airport."""

    def __init__(self, reports, read):
        readings = [(moment, read(text)) for moment, text in reports]
        readings = [(moment, value) for moment, value in readings if value is not None]
        self.times = [moment for moment, _ in readings]
        self.values = [value for _, value in readings]

    def within(self, opens, closes):
        """Every value in the window, or None if under half its hours have a report."""
        first, last = bisect_left(self.times, opens), bisect_right(self.times, closes)
        hours = (closes - opens).total_seconds() / 3600
        covered = {int((moment - opens).total_seconds() // 3600) for moment in self.times[first:last]}
        if hours <= 0 or len(covered) < hours / 2:
            return None
        return self.values[first:last]


class Fires:
    """Satellite detections by time and 0.1 degree cell."""

    def __init__(self, folder):
        found = []
        self.days = []
        for path in sorted(Path(folder).glob("*.csv")):
            self.days.append(path.stem)
            with path.open(encoding="utf-8") as lines:
                for row in csv.DictReader(lines):
                    moment = datetime.fromisoformat(f"{path.stem}T{row['time']}+00:00")
                    cell = cell_at(float(row["lon"]), float(row["lat"]))
                    if cell:
                        found.append((moment, *cell))
        found.sort()
        self.times = [item[0] for item in found]
        self.cells = np.array([item[1:] for item in found], dtype=int).reshape(-1, 2)

    @property
    def begins(self):
        return datetime.fromisoformat(self.days[0]).replace(tzinfo=timezone.utc)

    @property
    def ends(self):
        return datetime.fromisoformat(self.days[-1]).replace(tzinfo=timezone.utc) + fog.DAY

    def count(self, area, opens, closes):
        """Detections inside a mask, or None outside the days held."""
        if opens < self.begins or closes > self.ends:
            return None
        first, last = bisect_left(self.times, opens), bisect_left(self.times, closes)
        rows, columns = self.cells[first:last].T
        return int(area[rows, columns].sum())


def other_days(opens, closes, first, last):
    shift = -((opens - first) // fog.DAY)
    while closes + shift * fog.DAY <= last:
        if shift:
            yield opens + shift * fog.DAY, closes + shift * fog.DAY
        shift += 1


def unusual(value, others, is_low=False):
    """(is the value beyond the median of the others, share of others that pass the same test)."""
    others = [other for other in others if other is not None]
    if value is None or len(others) < MIN_OTHER_DAYS:
        return None

    def beyond(item, rest):
        return item < median(rest) if is_low else item > median(rest)

    passes = [beyond(other, others[:i] + others[i + 1 :]) for i, other in enumerate(others)]
    return beyond(value, others), sum(passes) / len(passes)


def base(row):
    opens, closes = fog.window(row)
    return {
        "url_id": row["url_id"],
        "sender": row["sender"],
        "event": row["info"][0]["event"],
        "opens": opens.isoformat(),
        "closes": closes.isoformat(),
        "day": opens.astimezone(fog.IST).date().isoformat(),
    }


def area_of(row):
    mask = np.zeros(SHAPE, dtype=bool)
    cells = cells_inside(fog.load_rings(row["polygon_hash"])) if row["polygon_hash"] else None
    if cells:
        mask[cells] = True
    return mask


def score_fire(row, fires):
    opens, closes = fog.window(row)
    area = area_of(row)
    count = fires.count(area, opens, closes) if area.any() else None
    if count is None:
        return None
    others = [fires.count(area, *day) for day in other_days(opens, closes, fires.begins, fires.ends)]
    others = [other for other in others if other is not None]
    record = base(row) | {"fires": count, "other_days": len(others)}
    if others:
        record["usual_fires"] = median(others)
    result = unusual(count, others)
    if result:
        record["seen_event"], record["chance_event"] = result
    return record


def is_cold_day(row):
    return "cold day" in row["info"][0]["event"].lower()


def score_cold(row, names, places, series, last):
    """The covered airport that was furthest below its own usual temperature decides."""
    opens, closes = fog.window(row)
    pick = max if is_cold_day(row) else min
    days = list(other_days(opens, closes, START, last))

    def measure(name, window):
        values = series[name].within(*window)
        return None if values is None else pick(values)

    airports, tests = [], []
    for name in names:
        value = measure(name, (opens, closes))
        if value is None:
            continue
        others = [other for day in days if (other := measure(name, day)) is not None]
        hills = places[name]["elevation"] > HILLS
        lowest = min(series[name].within(opens, closes))
        airports.append(
            {
                "name": name,
                "degrees": value,
                "usual": median(others) if others else None,
                "lowest": lowest,
                "reached_mark": lowest <= (HILLS_MARK if hills else PLAINS_MARK),
            }
        )
        if result := unusual(value, others, is_low=True):
            tests.append(result)
    if not airports:
        return None
    record = base(row) | {"airports": airports}
    if tests:
        # Any airport passing counts, so the chance that at least one passes is used.
        record["seen_event"] = any(seen for seen, _ in tests)
        record["chance_event"] = any_by_chance(names, days, measure)
    return record


def any_by_chance(names, days, measure):
    """Share of the other days on which any covered airport passes the same test."""
    table = {name: {day: measure(name, day) for day in days} for name in names}
    hits = usable = 0
    for day in days:
        outcomes = []
        for name in names:
            rest = [value for key, value in table[name].items() if key != day and value is not None]
            if table[name][day] is not None and len(rest) >= MIN_OTHER_DAYS - 1:
                outcomes.append(table[name][day] < median(rest))
        if outcomes:
            usable += 1
            hits += any(outcomes)
    return hits / usable if usable else None


def score_wind(row, names, series, last):
    opens, closes = fog.window(row)

    def strongest(window):
        values = [series[name].within(*window) for name in names]
        values = [max(value) for value in values if value]
        return max(values) if values else None

    value = strongest((opens, closes))
    if value is None:
        return None
    others = [strongest(day) for day in other_days(opens, closes, START, last)]
    others = [other for other in others if other is not None]
    record = base(row) | {"airports": names, "strongest_kmh": value}
    if len(others) >= MIN_OTHER_DAYS:
        record["usual_kmh"] = median(others)
        record["seen_event"] = value >= STRONG_WIND
        record["chance_event"] = sum(other >= STRONG_WIND for other in others) / len(others)
    return record


def summary(alerts, scored):
    usable = [item for item in scored if item.get("chance_event") is not None]
    return {
        "alerts": len(alerts),
        "compared": len(scored),
        "scored": len(usable),
        "needed": MIN_GROUP,
        "result": fog.compare(usable, "event", group="day") if len(usable) >= MIN_GROUP else None,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", default="data")
    parser.add_argument("--out", default="results/outcomes.json")
    args = parser.parse_args()

    places = json.loads((CACHE / "stations.json").read_text(encoding="utf-8"))
    reports = {name: load_reports(name) for name in places}
    last = max(items[-1][0] for items in reports.values() if items)
    heat = {name: Series(items, temperature) for name, items in reports.items()}
    air = {name: Series(items, wind) for name, items in reports.items()}
    fires = Fires(Path(args.data, "fires"))

    alerts = {"fire": [], "cold": [], "wind": []}
    for row in load(args.data):
        if when(row["ref_sent"] or row["sent"]) < START or row["msg_type"] == "Cancel":
            continue
        for name in types_of(row):
            if name in alerts:
                alerts[name].append(row)

    def covered(row):
        rings = fog.load_rings(row["polygon_hash"]) if row["polygon_hash"] else []
        return [
            name
            for name, place in places.items()
            if any(fog.inside(place["lon"], place["lat"], ring) for ring in rings)
        ]

    scored = {name: [] for name in alerts}
    for name, rows in alerts.items():
        for row in rows:
            ends = fires.ends if name == "fire" else last
            if fog.window(row)[1] > ends:
                continue
            if name == "fire":
                record = score_fire(row, fires)
            elif name == "cold":
                record = score_cold(row, covered(row), places, heat, last)
            else:
                record = score_wind(row, covered(row), air, last)
            if record:
                scored[name].append(record)

    result = {
        "from": START.isoformat(),
        "reports_to": last.isoformat(),
        "fires_from": fires.begins.isoformat(),
        "fires_to": fires.ends.isoformat(),
        **{name: summary(alerts[name], scored[name]) for name in alerts},
    }
    print(json.dumps(result, indent=1))
    result["records"] = scored
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
