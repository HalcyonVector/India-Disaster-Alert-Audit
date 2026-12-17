import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "analysis"))

import fog  # noqa: E402
import places  # noqa: E402
import towns  # noqa: E402
from rainfall import SHAPE, Rainfall  # noqa: E402

IST = timezone(timedelta(hours=5, minutes=30))
BEGINS = datetime(2026, 12, 1, tzinfo=timezone.utc)
SQUARE = [(75.0, 30.0), (76.0, 30.0), (76.0, 31.0), (75.0, 31.0), (75.0, 30.0)]
NO_SCORES = {
    "fog": {"alerts": []},
    "rain": {"alerts": []},
    "outcomes": {"records": {"fire": [], "wind": [], "cold": []}},
}


def town(name, lon, lat):
    return {"name": name, "district": "D", "state": "Punjab", "lon": lon, "lat": lat}


def warning(number, event, hours=6, **values):
    sent = datetime(2026, 12, 1, 12, tzinfo=IST)
    return {
        "url_id": str(number),
        "sender": "Punjab-SDMA",
        "msg_type": "Alert",
        "sent": sent.isoformat(),
        "ref_sent": "",
        "ref_sender": "",
        "areas": ["Punjab"],
        "polygon_hash": "square",
        "info": [
            {
                "language": language,
                "event": event,
                "headline": f"{language} text",
                "effective": sent.isoformat(),
                "expires": (sent + timedelta(hours=hours)).isoformat(),
            }
            for language in ("HI", "en-IN")
        ],
        **values,
    }


@pytest.fixture
def square(monkeypatch):
    monkeypatch.setattr(fog, "load_rings", lambda digest: [SQUARE] if digest == "square" else [])


def test_inside_agrees_with_the_fog_study():
    dice = np.random.default_rng(1)
    ring = [(0, 0), (4, 0), (4, 3), (2, 1), (0, 3)]
    lons, lats = dice.uniform(-1, 5, 300), dice.uniform(-1, 4, 300)
    expected = [fog.inside(lon, lat, ring) for lon, lat in zip(lons, lats)]
    assert places.inside(lons, lats, [ring]).tolist() == expected
    assert 0 < sum(expected) < 300


def test_outline_drops_only_points_that_do_not_matter():
    wavy = [(75 + step / 100, 30 + 0.01 * (step % 2)) for step in range(101)]
    flat = places.simpler([*wavy, (76, 31), (75, 31)])
    assert len(flat) <= 12
    assert [76.0, 31.0] in [flat[at : at + 2] for at in range(0, len(flat), 2)]


def test_tiny_area_still_has_an_outline():
    tiny = [(75.0, 30.0), (75.01, 30.0), (75.01, 30.01), (75.0, 30.0)]
    assert places.simpler(tiny) is None
    assert places.outline([tiny]) == [[75.0, 30.0, 75.01, 30.0, 75.01, 30.01, 75.0, 30.01]]


def test_each_town_gets_its_own_warnings_and_rain(square):
    values = np.zeros((96, *SHAPE), dtype=np.uint8)
    row, column = places.cell_at(75.5, 30.5)
    values[:, row, column] = 4  # 1 mm in each half hour
    rows = [
        warning(1, "Heavy Rain"),
        warning(2, "Dense Fog"),
        warning(3, "Heavy Rain", msg_type="Cancel"),
        warning(4, "Heavy Rain", polygon_hash=""),
    ]
    inside, outside = town("In", 75.5, 30.5), town("Out", 78.0, 30.5)
    found = places.look_up(rows, BEGINS, Rainfall(values, BEGINS), NO_SCORES, {}, [inside, outside])
    assert [item[0] for item in found["towns"]] == ["In", "Out"]
    assert found["towns"][0][5] == [[0, 12.0], 1]
    assert found["towns"][1][5] == []
    assert len(found["warnings"]) == 2
    assert found["warnings"][0][6] == places.OWN
    assert found["warnings"][0][9:] == ["en-IN text", "en"]


def test_only_airports_that_report_are_named():
    scores = NO_SCORES | {
        "fog": {"alerts": [{"url_id": "1", "lowest_visibility": 50, "airports": ["VIAR", "VILD"]}]}
    }
    assert places.measured(scores, {"VIAR": "Amritsar"}) == {"1": ["sight", 50, ["Amritsar"]]}


def test_town_list():
    def line(name, kind, people, country="IN"):
        row = [""] * 19
        row[1:3], row[4:6], row[7], row[8] = [name, name], ["31.6", "74.9"], kind, country
        row[10], row[11], row[14] = "23", "049", str(people)
        return "\t".join(row)

    text = "\n".join(
        [line("Big", "PPL", 9000), line("Seat", "PPLA2", 100), line("Small", "PPL", 100),
         line("Suburb", "PPLX", 90000), line("Abroad", "PPL", 90000, "PK")]
    )  # fmt: skip
    found = towns.pick(text, {"IN.23": "Punjab"}, {"IN.23.049": "Amritsar"})
    assert found == [["Big", "Amritsar", "Punjab", 74.9, 31.6, 9000], ["Seat", "Amritsar", "Punjab", 74.9, 31.6, 100]]


def test_saved_towns_are_in_india():
    saved = places.load_towns()
    assert len(saved) > 6000
    assert len({item["state"] for item in saved}) == 36
    assert all(68 < item["lon"] < 98 and 6 < item["lat"] < 38 for item in saved)
