from datetime import datetime, timedelta, timezone

import pytest

import fog

T0 = datetime(2026, 12, 1, 0, 0, tzinfo=timezone.utc)
SQUARE = [(74.0, 31.0), (75.0, 31.0), (75.0, 32.0), (74.0, 32.0)]


def airport(readings):
    """Build an airport from {hours after T0: metres}."""
    return fog.Airport(
        [(T0 + timedelta(hours=h), f"VIAR 010000Z 00000KT {m:04d} FG") for h, m in readings.items()]
    )


@pytest.mark.parametrize(
    ("report", "metres"),
    [
        ("VIAR 250000Z 00000KT 0700 R34/1800 R16/0900 MIFG NSC 11/09 Q1018 BECMG 0600 MIFG", 700),
        ("VIAR 140130Z 00000KT 0000 R34/0050 FG VV/// 08/08 Q1019 NOSIG", 0),
        ("VIDP 140130Z 27003KT CAVOK 08/08 Q1019", 9999),
        ("VIDP 140130Z 27003KT 5000NDV HZ NSC 08/08 Q1019", 5000),
        ("VIDP 140130Z 27003KT //// FG 08/08 Q1019 TEMPO 0200 FG", None),
        ("VIDP NIL", None),
    ],
)
def test_visibility(report, metres):
    assert fog.visibility(report) == metres


def test_inside_polygon():
    assert fog.inside(74.5, 31.5, SQUARE)
    assert not fog.inside(75.5, 31.5, SQUARE)


def test_lowest_needs_reports_in_half_the_hours():
    silent = airport({0: 100})
    assert silent.lowest(T0, T0 + timedelta(hours=6)) is None
    heard = airport({0: 800, 1: 100, 3: 900})
    assert heard.lowest(T0, T0 + timedelta(hours=6)) == 100


def test_chance_uses_the_other_days_at_the_same_hours():
    readings = {24 * day + hour: 1000 for day in range(5) for hour in range(3)}
    readings[0] = readings[24] = 100
    airports = {"A": airport(readings)}
    closes = T0 + timedelta(hours=2)
    last = T0 + timedelta(days=4, hours=2)
    assert fog.chance(airports, ["A"], T0, closes, 200, T0, last) == 0.25


def test_compare_reports_gap_over_chance():
    scored = [
        {"night": str(n), "seen_own": n < 3, "chance_own": 0.5} for n in range(4)
    ]
    result = fog.compare(scored, "own")
    assert (result["seen_percent"], result["chance_percent"], result["gap_points"]) == (75, 50, 25)


def alert(url_id, opens, closes, sent):
    return {
        "url_id": url_id,
        "sender": "Punjab-SDMA",
        "sent": sent.isoformat(),
        "info": [
            {"event": "Dense Fog", "effective": opens.isoformat(), "expires": closes.isoformat()}
        ],
    }


def test_fog_night_warned_late_is_not_warned_ahead():
    # Fog from 20:00 to 23:00 UTC on 1 December; the alert is sent at 21:30.
    station = airport({20: 100, 21: 100, 22: 100, 23: 100, 60: 5000})
    row = alert("1", T0 + timedelta(hours=20), T0 + timedelta(hours=26), T0 + timedelta(hours=21.5))
    covered, never = fog.missed_fog(
        [row], {"1": ["A"]}, {"A": station, "B": station}, T0 + timedelta(hours=60)
    )
    assert covered["A"]["fog_nights"] == 1
    assert (covered["A"]["warned"], covered["A"]["warned_ahead"]) == (1, 0)
    assert never == {"B": 1}


def test_alert_still_in_force_is_not_scored():
    station = airport({0: 100, 1: 100})
    row = alert("1", T0, T0 + timedelta(hours=10), T0)
    assert fog.score_alerts([row], {"1": ["A"]}, {"A": station}, T0 + timedelta(hours=1)) == []
