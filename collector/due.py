"""Decide whether a scheduled collection is due from the committed health log."""

import sys
from datetime import datetime, timezone

from health import last_run


def collection_due(path, now=None):
    now = now or datetime.now(timezone.utc)
    try:
        started = last_run(path)
    except (OSError, KeyError, ValueError, TypeError):
        return True
    if started is None or started > now:
        return True
    return (now - started).total_seconds() >= 40 * 60


if __name__ == "__main__":
    print(f"run={str(collection_due(sys.argv[1])).lower()}")
