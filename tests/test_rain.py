import io
from datetime import datetime, timedelta, timezone

import httpx
import numpy as np
import pytest
from PIL import Image

import rain
import rainfall

T0 = datetime(2026, 12, 1, 0, 0, tzinfo=timezone.utc)
HOUR = timedelta(hours=1)


def dry(hours=24):
    return np.zeros((hours * 2, *rainfall.SHAPE), dtype=np.uint8)


def station(reports):
    """Build a station from {hours after T0: present weather}."""
    return rain.Station(
        [(T0 + hour * HOUR, f"VOMM 010000Z 09005KT 6000 {text} SCT020 28/24 Q1010") for hour, text in reports.items()]
    )


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("-TSRA FEW025CB", (True, True)),
        ("VCTS SCT020", (True, False)),
        ("+SHRA BKN010", (False, True)),
        ("DZ BR", (False, True)),
        ("HZ NSC", (False, False)),
        ("VCSH SCT020", (False, False)),
        ("HZ NSC 28/24 Q1010 RETS", (False, False)),
        ("HZ NSC 28/24 Q1010 TEMPO 3000 TSRA", (False, False)),
    ],
)
def test_weather(text, expected):
    assert rain.weather(f"VOMM 010000Z 09005KT 6000 {text}") == expected


def test_empty_report_is_not_clear_weather():
    assert rain.weather("VOMM 010000Z") is None
    assert rain.weather("VOMM NIL") is None


def test_stored_values_become_millimetres():
    assert rainfall.MILLIMETRES[0] == 0
    assert rainfall.MILLIMETRES[10] == 2.5
    assert rainfall.MILLIMETRES[200] == 50
    assert rainfall.MILLIMETRES[201] == 50
    assert rainfall.MILLIMETRES[253] == 102
    assert np.isnan(rainfall.MILLIMETRES[255])


def test_image_slice_lines_up_with_places():
    lon, lat = 80.25, 13.05
    world = np.zeros((1800, 3600), dtype=np.uint8)
    world[int((90 - lat) * 10), int((lon + 180) * 10)] = 40
    stored = io.BytesIO()
    Image.fromarray(world).save(stored, "PNG")
    india = rainfall.read_image(stored.getvalue())
    assert india.shape == rainfall.SHAPE
    assert india[rainfall.cell_at(lon, lat)] == 40


def test_cell_centre_is_in_its_own_cell():
    assert rainfall.cell_at(*rainfall.centre_of(100, 200)) == (100, 200)
    assert rainfall.cell_at(10, 50) is None


def test_cells_inside_square():
    rows, columns = rainfall.cells_inside([[(75.0, 20.0), (75.3, 20.0), (75.3, 20.2), (75.0, 20.2)]])
    centres = {tuple(np.round(rainfall.centre_of(r, c), 2)) for r, c in zip(rows, columns)}
    assert centres == {(x, y) for x in (75.05, 75.15, 75.25) for y in (20.05, 20.15)}


def test_tiny_area_uses_its_middle_cell():
    rows, columns = rainfall.cells_inside([[(75.01, 20.01), (75.02, 20.01), (75.02, 20.02)]])
    assert [(int(rows[0]), int(columns[0]))] == [rainfall.cell_at(75.015, 20.015)]
    assert rainfall.cells_inside([]) is None


def test_totals_use_only_half_hours_starting_in_the_window():
    values = dry()
    values[:, 5, 5] = 4  # 1 mm every half hour
    grid = rainfall.Rainfall(values, T0)
    cells = np.array([5]), np.array([5])
    assert grid.totals(cells, T0 + HOUR, T0 + 3 * HOUR)[0] == 4
    late = timedelta(minutes=10)
    assert grid.totals(cells, T0 + HOUR + late, T0 + 3 * HOUR + late)[0] == 4
    assert grid.totals(cells, T0 - HOUR, T0 + HOUR) is None
    assert grid.totals(cells, T0 + 23 * HOUR, T0 + 25 * HOUR) is None


def test_totals_need_half_the_window():
    values = dry()
    values[0:4] = rainfall.MISSING
    values[4:6, 5, 5] = 4
    grid = rainfall.Rainfall(values, T0)
    cells = np.array([5]), np.array([5])
    assert grid.totals(cells, T0, T0 + 3 * HOUR) is None
    assert grid.totals(cells, T0 + HOUR, T0 + 3 * HOUR)[0] == 2


def test_rain_measures():
    values = dry()
    values[0, 5, 5] = 40  # 10 mm in one of two cells
    grid = rainfall.Rainfall(values, T0)
    cells = np.array([5, 5]), np.array([5, 6])
    assert rain.rain_seen(grid, cells, T0, T0 + HOUR) == {"rain": True, "strong": True, "area": 0.5}
    assert rain.rain_seen(grid, cells, T0 + HOUR, T0 + 2 * HOUR)["rain"] is False


def test_thunder_needs_reports_in_half_the_hours():
    places = {"A": station({0: "TSRA", 1: "HZ", 2: "HZ"}), "B": station({0: "TS"})}
    assert rain.thunder_seen(places, ["A"], T0, T0 + 3 * HOUR) is True
    assert rain.thunder_seen(places, ["A"], T0 + HOUR / 2, T0 + 2.5 * HOUR) is False
    assert rain.thunder_seen(places, ["B"], T0, T0 + 6 * HOUR) is None


@pytest.mark.parametrize(
    ("event", "kind"),
    [
        ("Light Rain", "rain"),
        ("Thunder shower", "thunder"),
        ("Low Cloud to Ground Lightning", "thunder"),
        ("Thunderstorms with Hail", "thunder"),
        ("Squally", None),
        ("Dense Fog", None),
    ],
)
def test_kind(event, kind):
    assert rain.kind_of({"info": [{"event": event}]}) == kind


def test_other_days_skip_the_alert_itself():
    opens = rain.START + timedelta(days=2, hours=5)
    days = list(rain.other_days(opens, opens + 3 * HOUR, rain.START + timedelta(days=5)))
    assert [(day[0] - opens).days for day in days] == [-2, -1, 1, 2]


def test_heavy_rain_marks_warned_cells(monkeypatch):
    square = [(75.0, 20.0), (75.2, 20.0), (75.2, 20.1), (75.0, 20.1)]
    half = [(75.0, 20.0), (75.1, 20.0), (75.1, 20.1), (75.0, 20.1)]
    monkeypatch.setattr(rain.fog, "load_rings", lambda digest: [{"all": square, "half": half}[digest]])
    values = np.zeros((48 * 3, *rainfall.SHAPE), dtype=np.uint8)
    begins = datetime(2026, 11, 25, tzinfo=timezone.utc)
    rows, columns = rainfall.cells_inside([square])
    values[60, rows, columns] = 230  # 79 mm, on 26 November in India
    grid = rainfall.Rainfall(values, begins)

    def warning(digest, event):
        return {
            "polygon_hash": digest,
            "sent": "2026-11-26T09:00:00+05:30",
            "info": [
                {
                    "event": event,
                    "effective": "2026-11-26T09:00:00+05:30",
                    "expires": "2026-11-26T12:00:00+05:30",
                }
            ],
        }

    known, alert = warning("all", "Dense Fog"), warning("half", "Heavy Rain")
    result = rain.heavy_rain([known, alert], [alert], grid)
    assert result["cells"] == 2
    assert [place["warned"] for place in result["places"]] == [True, False]
    assert {place["millimetres"] for place in result["places"]} == {79}


def test_dropped_connection_is_tried_again(monkeypatch):
    monkeypatch.setattr(rainfall.time, "sleep", lambda seconds: None)
    replies = [httpx.RemoteProtocolError("dropped"), httpx.Response(503), httpx.Response(200, text="ok")]

    def answer(request):
        reply = replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply

    with httpx.Client(transport=httpx.MockTransport(answer)) as client:
        assert rainfall.get(client, "https://example.org").text == "ok"
    with httpx.Client(transport=httpx.MockTransport(lambda request: httpx.Response(404))) as client:
        assert rainfall.get(client, "https://example.org") is None


def test_refused_archive_keeps_saved_days(tmp_path, monkeypatch):
    import httpx

    monkeypatch.setattr(rainfall.time, "sleep", lambda seconds: None)
    (tmp_path / "rain").mkdir()
    np.savez_compressed(tmp_path / "rain" / f"{rainfall.FIRST_DAY:%Y%m%d}.npz", rain=np.zeros((1, 1)))
    asked = []

    def refuse(request):
        asked.append(request.url)
        return httpx.Response(429, headers={"retry-after": "7"})

    with httpx.Client(transport=httpx.MockTransport(refuse)) as client:
        assert rainfall.fetch_rainfall(client, cache=tmp_path) == 1
    assert len(asked) == len(rainfall.RETRY_WAITS) + 1
    assert not list((tmp_path / "rain").glob("*.part"))
