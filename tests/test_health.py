from datetime import datetime, timezone

import pytest

import health

NOW = datetime(2026, 12, 18, 21, 0, tzinfo=timezone.utc)


def log(tmp_path, *runs):
    path = tmp_path / "health.csv"
    path.write_text("run_id,national_new\n" + "".join(f"{i},{new}\n" for i, new in runs), encoding="utf-8")
    return str(path)


@pytest.mark.parametrize(
    "run_id, code, mark",
    [
        ("20261218T190000Z", 0, "The last"),
        ("20261218T151200Z", 0, "::warning::"),
        ("20261218T090000Z", 0, "::warning::"),
        ("20261218T084500Z", 1, "::error::"),
    ],
)
def test_gap_warns_after_3_hours_and_fails_after_12(tmp_path, capsys, run_id, code, mark):
    assert health.main([log(tmp_path, (run_id, 0))], now=NOW) == code
    assert capsys.readouterr().out.startswith(mark)


def test_newest_run_counts_even_out_of_order(tmp_path):
    path = log(tmp_path, ("20261218T200000Z", 60), ("20261217T010000Z", 1))
    assert health.main([path], now=NOW) == 0
    assert health.main([path, "--new"]) == 1


@pytest.mark.parametrize("new, code", [(9, 0), (49, 0), (50, 1), (100, 1)])
def test_mostly_new_national_list_fails(tmp_path, new, code):
    assert health.main([log(tmp_path, ("20261217T010000Z", 100), ("20261218T200000Z", new)), "--new"]) == code


def test_first_run_may_be_all_new(tmp_path):
    assert health.main([log(tmp_path, ("20261218T200000Z", 100)), "--new"]) == 0


def test_empty_log_fails(tmp_path):
    assert health.main([log(tmp_path)], now=NOW) == 1
