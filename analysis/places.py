"""Which warnings covered each town, for the page where people look up their own place.

Run by analysis/build_site.py, which writes the result to web/public/places.json.
"""

import csv
from datetime import timedelta
from pathlib import Path

import numpy as np

import fog
import pages
import rain
from hazards import types_of
from rainfall import cell_at
from warning_chain import is_agency, is_relay, relay_times

TOWNS = Path(__file__).with_name("towns.csv")
DAYS = 60
# Outlines are drawn to about 3 km. Which town is inside is settled on the full outline.
TOLERANCE = 0.03
SMALLEST_RING = 0.06
NO_RELAY, TOO_SOON, OWN = "none", "soon", "own"
ENGLISH = "en"


def load_towns(path=TOWNS):
    with path.open(encoding="utf-8") as lines:
        return [
            {**row, "lon": float(row["lon"]), "lat": float(row["lat"])}
            for row in csv.DictReader(lines)
        ]


def inside(lons, lats, rings):
    """For each point, is it inside any of the rings?"""
    found = np.zeros(len(lons), dtype=bool)
    for ring in rings:
        x, y = np.asarray(ring, dtype=float).T
        near = np.flatnonzero(
            ~found & (lons >= x.min()) & (lons <= x.max()) & (lats >= y.min()) & (lats <= y.max())
        )
        next_x, next_y = np.roll(x, -1), np.roll(y, -1)
        for index in near:
            crossed = (y > lats[index]) != (next_y > lats[index])
            start_x, start_y = x[crossed], y[crossed]
            slope = (next_x[crossed] - start_x) / (next_y[crossed] - start_y)
            east = start_x + slope * (lats[index] - start_y) > lons[index]
            found[index] = east.sum() % 2 == 1
    return found


def simpler(ring, tolerance=TOLERANCE):
    """The ring with fewer points, none of it moved by more than the tolerance (Douglas-Peucker)."""
    points = np.asarray(ring, dtype=float)
    if np.ptp(points, axis=0).max() < SMALLEST_RING:
        return None
    if (points[0] == points[-1]).all():
        points = points[:-1]
    far = int(np.hypot(*(points - points[0]).T).argmax())
    points = np.vstack([points, points[:1]])
    keep = {0, far, len(points) - 1}
    spans = [(0, far), (far, len(points) - 1)]
    while spans:
        first, last = spans.pop()
        if last - first < 2:
            continue
        start, along = points[first], points[last] - points[first]
        between = points[first + 1 : last] - start
        length = np.hypot(*along)
        if length:
            gaps = np.abs(along[0] * between[:, 1] - along[1] * between[:, 0]) / length
        else:
            gaps = np.hypot(*between.T)
        worst = int(gaps.argmax())
        if gaps[worst] > tolerance:
            middle = first + 1 + worst
            keep.add(middle)
            spans += [(first, middle), (middle, last)]
    kept = points[sorted(keep)][:-1]
    return np.round(kept, 2).ravel().tolist() if len(kept) > 2 else None


def outline(rings):
    """The simplified rings as flat lists of longitude and latitude. Never empty for a real area."""
    kept = [ring for ring in map(simpler, rings) if ring]
    if kept or not rings:
        return kept
    points = np.asarray(max(rings, key=len), dtype=float)
    (west, south), (east, north) = points.min(axis=0).round(3), points.max(axis=0).round(3)
    return [[west, south, east, south, east, north, west, north]]


def passed_on(row, as_of):
    """Minutes until a state passed it on, or why there is no such figure."""
    if is_relay(row):
        return round(relay_times(row)[0], 1)
    if not is_agency(row["sender"]):
        return OWN
    return NO_RELAY if pages.fate(row, as_of) == 2 else TOO_SOON


def measured(scores, names):
    """{warning id: [what was measured, value, airports]} from the scored alerts of every type.

    `names` holds only the airports that send reports, because a silent one measured nothing.
    """
    known = lambda codes: [names[code] for code in codes if code in names]  # noqa: E731
    result = {}
    for item in scores["fog"]["alerts"]:
        result[item["url_id"]] = ["sight", item["lowest_visibility"], known(item["airports"])]
    for item in scores["rain"]["alerts"]:
        if item.get("seen_thunder") is not None:
            result[item["url_id"]] = ["thunder", int(item["seen_thunder"]), []]
    records = scores["outcomes"]["records"]
    for item in records["fire"]:
        result[item["url_id"]] = ["fires", item["fires"], []]
    for item in records["wind"]:
        result[item["url_id"]] = ["wind", item["strongest_kmh"], known(item["airports"])]
    for item in records["cold"]:
        coldest = min(item["airports"], key=lambda airport: airport["lowest"])
        # A foggy cold day already has its visibility, which the warning is also about.
        result.setdefault(item["url_id"], ["cold", coldest["lowest"], known([coldest["name"]])])
    return result


def wording(row):
    """The warning in English where there is English, with its language."""
    blocks = sorted(row["info"], key=lambda block: not block["language"].lower().startswith(ENGLISH))
    return [blocks[0]["headline"].strip(), blocks[0]["language"].split("-")[0].lower()]


def look_up(rows, as_of, rainfall, scores, names, towns=None):
    """Every town, every recent warning with an outline, and which warnings covered which town."""
    towns = load_towns() if towns is None else towns
    lons, lats = (np.array([town[key] for town in towns]) for key in ("lon", "lat"))
    cells = [cell_at(town["lon"], town["lat"]) for town in towns]
    readings = measured(scores, names)
    newest = max(pages.issued(row) for row in rows)
    recent = sorted(
        (
            row
            for row in rows
            if row["polygon_hash"]
            and row["msg_type"] != "Cancel"
            and types_of(row)
            and newest - pages.issued(row) <= timedelta(days=DAYS)
        ),
        key=pages.issued,
    )
    shapes, covers, warnings = {}, [], []
    hits = [[] for _ in towns]
    for row in recent:
        digest = row["polygon_hash"]
        if digest not in shapes:
            rings = fog.load_rings(digest)
            if not rings:
                continue
            shapes[digest] = len(shapes), outline(rings)
            covers.append(np.flatnonzero(inside(lons, lats, rings)))
        shape = shapes[digest][0]
        opens, closes = fog.window(row)
        number = len(warnings)
        is_wet = bool(rain.kind_of(row)) and closes <= rainfall.ends
        totals = None
        known = [index for index in covers[shape] if cells[index]]
        if is_wet and known:
            places = tuple(np.array([cells[index] for index in known]).T)
            totals = rainfall.totals(places, opens, closes)
        fallen = dict(zip(known, totals.round(1).tolist())) if totals is not None else {}
        for index in covers[shape]:
            hits[index].append([number, fallen[index]] if index in fallen else number)
        warnings.append(
            [
                pages.local(pages.issued(row)),
                pages.local(opens),
                pages.local(closes),
                types_of(row),
                row["info"][0]["event"],
                row["sender"],
                passed_on(row, as_of),
                readings.get(row["url_id"]),
                shape,
                *wording(row),
            ]
        )
    states = sorted({town["state"] for town in towns})
    districts = sorted({town["district"] for town in towns})
    return {
        "from": pages.local(pages.issued(recent[0]))[:10],
        "states": states,
        "districts": districts,
        "towns": [
            [
                town["name"],
                districts.index(town["district"]),
                states.index(town["state"]),
                town["lon"],
                town["lat"],
                hit,
            ]
            for town, hit in zip(towns, hits)
        ],
        "warnings": warnings,
        "shapes": [shape for _, shape in shapes.values()],
    }
