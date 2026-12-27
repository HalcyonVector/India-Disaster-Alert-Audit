import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "analysis"))

import outcomes  # noqa: E402
from hazards import types_of  # noqa: E402
from rainfall import SHAPE, cell_at  # noqa: E402


def alert(event, **values):
    return {"info": [{"event": event, **values}], "url_id": "1", "sender": "X-SDMA"}


@pytest.mark.parametrize(
    ("event", "types"),
    [
        ("Very Dense Fog", ["fog"]),
        ("Cold Day condition with Dense Fog", ["fog", "cold"]),
        ("Heavy Rain, Thundershowers", ["thunder"]),
        ("Thunderstorm, Lightning, Squall, and Gusty winds", ["thunder"]),
        ("Squally", ["wind"]),
        ("Pre Fire Alert", ["fire"]),
        ("Heat Wave", ["heat"]),
        ("Cold Wave", ["cold"]),
        ("SDMA Alert", []),
    ],
)
def test_types(event, types):
    assert types_of(alert(event)) == types


def test_reads_temperature_and_wind():
    report = "METAR VIAR 120030Z 25003KT 0050 FG SCT010 M02/M03 Q1018 TEMPO 30040KT 10/09"
    assert outcomes.temperature(report) == -2
    assert outcomes.wind(report) == 6
    assert outcomes.wind("VOPB 010000Z VRB20G35KT 9999 28/24 Q1008") == 65
    assert outcomes.temperature("VOPB 010000Z 00000KT 9999 28/ Q1008") == 28
    assert outcomes.temperature("VOPB 010000Z 00000KT 9999 Q1008") is None


def test_unusual_needs_enough_days():
    assert outcomes.unusual(5, [1] * 9) is None
    seen, chance = outcomes.unusual(50, list(range(11)))
    assert seen and chance == pytest.approx(5 / 11)
    assert outcomes.unusual(3, [5] * 10, is_low=True) == (True, 0)


def test_fires_are_counted_inside_the_area_and_window(tmp_path):
    header = "time,lat,lon,satellite,confidence,power_mw\n"
    (tmp_path / "2026-12-10.csv").write_text(
        header + "06:00,21.55,80.15,N20,nominal,3\n07:00,30.0,75.0,N20,nominal,3\n"
    )
    (tmp_path / "2026-12-11.csv").write_text(header + "06:00,21.55,80.15,N20,high,3\n")
    fires = outcomes.Fires(tmp_path)
    area = np.zeros(SHAPE, dtype=bool)
    area[cell_at(80.15, 21.55)] = True
    start = datetime(2026, 12, 10, tzinfo=timezone.utc)
    assert fires.count(area, start, start + timedelta(days=1)) == 1
    assert fires.count(area, start, start + timedelta(days=2)) == 2
    assert fires.count(area, start, start + timedelta(days=3)) is None


def test_cold_compares_with_the_same_hours_on_other_days():
    start = outcomes.START
    times = [start + timedelta(hours=hour) for hour in range(24 * 14)]
    series = outcomes.Series([], outcomes.temperature)
    series.times, series.values = times, [3 if 48 <= i < 72 else 9 for i in range(len(times))]
    opens = start + timedelta(days=2)
    row = alert("Cold Wave", effective=opens.isoformat(), expires=(opens + timedelta(hours=23)).isoformat())
    record = outcomes.score_cold(row, ["A"], {"A": {"elevation": 200}}, {"A": series}, times[-1])
    assert record["seen_event"] and record["chance_event"] == 0
    assert record["airports"][0]["usual"] == 9 and record["airports"][0]["reached_mark"]
