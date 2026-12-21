from datetime import datetime, timezone

from due import collection_due


NOW = datetime(2026, 12, 18, 9, 0, tzinfo=timezone.utc)


def test_due_uses_last_recorded_collection(tmp_path):
    log = tmp_path / "health.csv"
    log.write_text("run_id\n20261218T082100Z\n", encoding="utf-8")
    assert not collection_due(log, NOW)
    log.write_text("run_id\n20261218T082000Z\n", encoding="utf-8")
    assert collection_due(log, NOW)


def test_missing_invalid_or_future_log_does_not_suppress_collection(tmp_path):
    log = tmp_path / "health.csv"
    assert collection_due(log, NOW)
    for content in ("run_id\n", "run_id\ninvalid\n", "run_id\n20261218T100000Z\n"):
        log.write_text(content, encoding="utf-8")
        assert collection_due(log, NOW)
