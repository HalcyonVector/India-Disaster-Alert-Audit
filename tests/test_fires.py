import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collector"))

import fires  # noqa: E402

HEAD = (
    "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight\n"
)


def line(lat, lon, day, at, confidence="nominal"):
    return f"{lat},{lon},330,0.4,0.4,{day},{at},N20,{confidence},2.0NRT,290,3.5,D\n"


def test_keeps_confident_detections_near_india():
    text = HEAD + line(21.5, 80.1, "2026-12-10", "654") + line(21.5, 80.1, "2026-12-10", "700", "low")
    days = fires.read(text + line(23.5, 56.5, "2026-12-11", "0700"))
    assert days == {
        "2026-12-10": [("06:54", "21.500", "80.100", "N20", "nominal", "3.5")],
        "2026-12-11": [],
    }


def test_saves_only_finished_days_and_never_twice(tmp_path):
    days = {"2026-12-10": [("06:54", "21.5", "80.1", "N20", "nominal", "3.5")], "2026-12-11": []}
    early = datetime(2026, 12, 12, 3, tzinfo=timezone.utc)
    assert fires.save(tmp_path, [days, days], early) == ["2026-12-10"]
    assert fires.is_waiting(tmp_path, datetime(2026, 12, 12, 7, tzinfo=timezone.utc))
    later = datetime(2026, 12, 12, 7, tzinfo=timezone.utc)
    assert fires.save(tmp_path, [days, {"2026-12-11": []}], later) == ["2026-12-11"]
    assert not fires.is_waiting(tmp_path, later)
    assert (tmp_path / "2026-12-10.csv").read_text().count("\n") == 3
