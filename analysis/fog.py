"""Compare dense fog alerts with visibility reported at airports inside them.

The rules are fixed in docs/fog_method.md. Run analysis/sources.py first, then
python analysis/fog.py. Writes results/fog.json and prints a summary.
"""

import argparse
import gzip
import json
import random
import re
import sys
from bisect import bisect_left, bisect_right
from datetime import datetime, time, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collector"))

from sachet import parse_polygons  # noqa: E402
from sources import CACHE, load_reports  # noqa: E402
from warning_chain import START, load, share, when  # noqa: E402

IST = timezone(timedelta(hours=5, minutes=30))
DAY = timedelta(days=1)
DENSE, VERY_DENSE, LOOSE = 200, 50, 500
TREND = {"NOSIG", "TEMPO", "BECMG", "RMK"}
VISIBILITY = re.compile(r"^(\d{4})(NDV)?$")
REPORT_TIME = re.compile(r"^\d{6}Z$")
RESAMPLES = 2000


def visibility(report):
    """Metres from a METAR, or None. 9999 and CAVOK mean 10 km or more."""
    tokens = report.split()
    start = next((i for i, token in enumerate(tokens) if REPORT_TIME.match(token)), None)
    if start is None:
        return None
    for token in tokens[start + 1 :]:
        if token in TREND:
            return None
        if token == "CAVOK":
            return 9999
        match = VISIBILITY.match(token)
        if match:
            return int(match.group(1))
    return None


def inside(lon, lat, ring):
    """Ray casting: is the point inside this ring?"""
    found = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            found = not found
    return found


class Airport:
    def __init__(self, reports):
        readings = [(moment, visibility(text)) for moment, text in reports]
        readings = [(moment, metres) for moment, metres in readings if metres is not None]
        self.times = [moment for moment, _ in readings]
        self.metres = [metres for _, metres in readings]

    def lowest(self, opens, closes):
        """Lowest visibility in the window, or None if under half its hours have a report."""
        first, last = bisect_left(self.times, opens), bisect_right(self.times, closes)
        hours = (closes - opens).total_seconds() / 3600
        covered = {int((moment - opens).total_seconds() // 3600) for moment in self.times[first:last]}
        if hours <= 0 or len(covered) < hours / 2:
            return None
        return min(self.metres[first:last])


def lowest_at(airports, names, opens, closes):
    """Lowest visibility over the airports that can be judged, or None if none can."""
    values = [airports[name].lowest(opens, closes) for name in names]
    values = [value for value in values if value is not None]
    return min(values) if values else None


def chance(airports, names, opens, closes, limit, first_day, last_time):
    """Share of other days with fog at the same airports and clock hours."""
    hits = days = 0
    shift = -((opens - first_day) // DAY)
    while closes + shift * DAY <= last_time:
        if shift:
            value = lowest_at(airports, names, opens + shift * DAY, closes + shift * DAY)
            if value is not None:
                days += 1
                hits += value < limit
        shift += 1
    return hits / days if days else None


def fog_night(moment):
    """The date on which the noon-to-noon night containing this moment began."""
    return (moment.astimezone(IST) - timedelta(hours=12)).date()


def is_very_dense(row):
    return "very dense" in row["info"][0]["event"].lower()


def window(row):
    return when(row["info"][0]["effective"]), when(row["info"][0]["expires"])


def score_alerts(alerts, covers, airports, last_time):
    """One record per alert that has an airport able to judge it."""
    scored = []
    for row in alerts:
        opens, closes = window(row)
        names = covers[row["url_id"]]
        if closes > last_time or not names:
            continue
        lowest = lowest_at(airports, names, opens, closes)
        if lowest is None:
            continue
        limit = VERY_DENSE if is_very_dense(row) else DENSE
        record = {
            "url_id": row["url_id"],
            "sender": row["sender"],
            "event": row["info"][0]["event"],
            "opens": opens.isoformat(),
            "closes": closes.isoformat(),
            "night": fog_night(opens).isoformat(),
            "airports": names,
            "lowest_visibility": lowest,
            "limit": limit,
        }
        for name, metres in (("own", limit), ("dense", DENSE), ("loose", LOOSE)):
            record[f"seen_{name}"] = lowest < metres
            record[f"chance_{name}"] = chance(
                airports, names, opens, closes, metres, START, last_time
            )
        scored.append(record)
    return scored


def compare(scored, name, seed=1, group="night"):
    """Observed rate, chance rate and their gap, with intervals from resampled nights."""
    usable = [item for item in scored if item[f"chance_{name}"] is not None]
    if not usable:
        return None
    nights = {}
    for item in usable:
        nights.setdefault(item[group], []).append(
            (item[f"seen_{name}"], item[f"chance_{name}"])
        )

    def rates(groups):
        pairs = [pair for group in groups for pair in group]
        seen = sum(pair[0] for pair in pairs) / len(pairs)
        expected = sum(pair[1] for pair in pairs) / len(pairs)
        return seen, expected, seen - expected

    groups = list(nights.values())
    dice = random.Random(seed)
    draws = [rates(dice.choices(groups, k=len(groups))) for _ in range(RESAMPLES)]

    def interval(position):
        values = sorted(draw[position] for draw in draws)
        return [round(100 * values[int(RESAMPLES * q)], 1) for q in (0.025, 0.975)]

    seen, expected, gap = rates(groups)
    return {
        "alerts": len(usable),
        f"{group}s": len(groups),
        "seen": round(sum(item[f"seen_{name}"] for item in usable)),
        "seen_percent": round(100 * seen, 1),
        "seen_interval": interval(0),
        "chance_percent": round(100 * expected, 1),
        "gap_points": round(100 * gap, 1),
        "gap_interval": interval(2),
    }


def fog_nights(airport, first_day, last_time):
    """{night: times of reports under 200 m}, for nights that have ended."""
    nights = {}
    for moment, metres in zip(airport.times, airport.metres):
        night = fog_night(moment)
        ends = datetime.combine(night + DAY, time(12), IST)
        if metres < DENSE and night >= first_day and ends <= last_time:
            nights.setdefault(night, []).append(moment)
    return nights


def missed_fog(alerts, covers, airports, last_time):
    """How many fog nights each airport had, and how many were warned."""
    warned_at = {}
    for row in alerts:
        for name in covers[row["url_id"]]:
            warned_at.setdefault(name, []).append((*window(row), when(row["sent"])))
    covered, never = {}, {}
    for name, airport in airports.items():
        nights = fog_nights(airport, START.date(), last_time)
        if name not in warned_at:
            if nights:
                never[name] = len(nights)
            continue
        warned = ahead = 0
        for moments in nights.values():
            active = [
                sent
                for opens, closes, sent in warned_at[name]
                if any(max(opens, sent) <= moment <= closes for moment in moments)
            ]
            warned += bool(active)
            ahead += any(sent < moments[0] for sent in active)
        covered[name] = {
            "fog_nights": len(nights),
            "warned": warned,
            "warned_ahead": ahead,
            "reports": len(airport.times),
        }
    return covered, never


def load_rings(digest):
    path = CACHE / "polygons" / f"{digest}.xml.gz"
    return parse_polygons(gzip.decompress(path.read_bytes()))[1] if path.exists() else []


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", default="data")
    parser.add_argument("--out", default="results/fog.json")
    args = parser.parse_args()

    stations = json.loads((CACHE / "stations.json").read_text(encoding="utf-8"))
    airports = {name: Airport(load_reports(name)) for name in stations}
    last_time = max(airport.times[-1] for airport in airports.values() if airport.times)
    alerts = [
        row
        for row in load(args.data)
        if "fog" in row["info"][0]["event"].lower()
        and row["msg_type"] != "Cancel"
        and when(row["ref_sent"] or row["sent"]) >= START
    ]
    covers = {}
    for row in alerts:
        rings = load_rings(row["polygon_hash"]) if row["polygon_hash"] else []
        covers[row["url_id"]] = [
            name
            for name, place in stations.items()
            if any(inside(place["lon"], place["lat"], ring) for ring in rings)
        ]

    scored = score_alerts(alerts, covers, airports, last_time)
    covered, never = missed_fog(alerts, covers, airports, last_time)
    dense = [item for item in scored if item["limit"] == DENSE]
    very_dense = [item for item in scored if item["limit"] == VERY_DENSE]
    used = {name for item in scored for name in item["airports"]}
    result = {
        "from": START.isoformat(),
        "to": last_time.isoformat(),
        "fog_alerts": len(alerts),
        "ended": sum(window(row)[1] <= last_time for row in alerts),
        "area_has_airport": sum(bool(names) for names in covers.values()),
        "scored": len(scored),
        "dense_alerts_under_200m": compare(dense, "own"),
        "very_dense_alerts_under_50m": compare(very_dense, "own"),
        "very_dense_alerts_under_200m": compare(very_dense, "dense"),
        "all_under_200m": compare(scored, "dense"),
        "all_under_500m": compare(scored, "loose"),
        "by_airport_under_200m": {
            name: share(sum(item["seen_dense"] for item in group), len(group))
            for name in sorted(used)
            if (group := [item for item in scored if item["airports"] == [name]])
        },
        "missed_fog": covered,
        "fog_nights_at_airports_never_in_an_alert": never,
        "airports": {name: stations[name]["name"] for name in sorted(used | set(covered) | set(never))},
        "alerts": scored,
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8", newline="\n")
    print(json.dumps({key: value for key, value in result.items() if key != "alerts"}, indent=1))


if __name__ == "__main__":
    main()
