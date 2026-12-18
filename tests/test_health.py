from datetime import datetime, timezone

import health

NOW = datetime(2026, 12, 18, 9, 0, tzinfo=timezone.utc)


def log(tmp_path, *ids):
    path = tmp_path / "health.csv"
    path.write_text("run_id,seconds\n" + "".join(f"{i},60\n" for i in ids), encoding="utf-8")
    return str(path)


def test_recent_run_passes(tmp_path):
    assert health.main([log(tmp_path, "20261218T050000Z", "20261218T070000Z")], now=NOW) == 0


def test_old_run_fails(tmp_path, capsys):
    assert health.main([log(tmp_path, "20261218T051500Z"), "--hours", "3"], now=NOW) == 1
    assert "3.8 hours ago" in capsys.readouterr().out


def test_newest_run_counts_even_out_of_order(tmp_path):
    assert health.main([log(tmp_path, "20261218T080000Z", "20261217T010000Z")], now=NOW) == 0


def test_empty_log_fails(tmp_path):
    assert health.main([log(tmp_path)], now=NOW) == 1
