"""Audit the warning chain: relay delay, missing relays, language and advice.

Run after collecting: python analysis/warning_chain.py
Writes results/warning_chain.json and prints a summary.

One warning is one URL ID. Its latest version is scored, so an alert and the
state update that replaced it count once.
"""

import argparse
import json
import math
import re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from statistics import median

from hazards import WORDS, types_of

# Continuous coverage starts here. Older alerts are only the last few per state.
START = datetime.fromisoformat("2026-11-26T00:00:00+05:30")
# An alert with no state update after this long counts as not relayed.
RELAY_WAIT = timedelta(hours=24)
MIN_GROUP = 20

AGENCIES = ("IMD", "DGRE", "FSI", "CWC", "INCOIS")
# English is an official language here, or local languages mostly use Latin script.
LATIN_SCRIPT_STATES = {"Arunachal-Pradesh", "Meghalaya", "Mizoram", "Nagaland", "Sikkim"}
# Devanagari to Malayalam, plus Arabic script for Urdu and Kashmiri.
INDIAN_SCRIPT = re.compile(r"[\u0900-\u0D7F\u0600-\u06FF]")
GENERIC_ADVICE = re.compile(r"^(please )?follow sdma guidelines\.?$", re.IGNORECASE)
STATES = (
    "Andaman and Nicobar,Andhra Pradesh,Arunachal Pradesh,Assam,Bihar,Chandigarh,Chhattisgarh,"
    "Dadra and Nagar Haveli and Daman and Diu,Delhi,Goa,Gujarat,Haryana,Himachal Pradesh,"
    "Jammu and Kashmir,Jharkhand,Karnataka,Kerala,Ladakh,Lakshadweep,Madhya Pradesh,Maharashtra,"
    "Manipur,Meghalaya,Mizoram,Nagaland,Odisha,Puducherry,Punjab,Rajasthan,Sikkim,Tamil Nadu,"
    "Telangana,Tripura,Uttar Pradesh,Uttarakhand,West Bengal"
).split(",")


def when(value):
    return datetime.fromisoformat(value)


def is_agency(sender):
    return sender.startswith(AGENCIES)


def load(data_dir):
    """Latest version of each warning."""
    latest = {}
    for path in sorted(Path(data_dir, "alerts").glob("*.ndjson")):
        with path.open(encoding="utf-8") as lines:
            for line in lines:
                row = json.loads(line)
                held = latest.get(row["url_id"])
                if held is None or when(row["sent"]) >= when(held["sent"]):
                    latest[row["url_id"]] = row
    return list(latest.values())


def is_relay(row):
    """A state update that points back to an agency alert."""
    return (
        row["msg_type"] == "Update"
        and not is_agency(row["sender"])
        and is_agency(row["ref_sender"])
    )


def relay_times(row):
    """Minutes from the agency alert to the state's, and the share of the valid window gone.

    The window opens when the alert was issued or took effect, whichever is later,
    so a relay sent before the alert took effect loses nothing.
    """
    issued, relayed = when(row["ref_sent"]), when(row["sent"])
    opens = max(issued, when(row["info"][0]["effective"]))
    closes = when(row["info"][0]["expires"])
    if closes <= opens:
        lost = None
    else:
        lost = min(max((relayed - opens) / (closes - opens), 0), 1)
    return (relayed - issued).total_seconds() / 60, lost


def warned_state(row):
    """The state that issued the warning, or else the last state named in its area."""
    if not is_agency(row["sender"]):
        return row["sender"].rsplit("-", 1)[0].replace("-", " ")
    text = " ".join(row["areas"]).lower()
    position, state = max((text.rfind(name.lower()), name) for name in STATES)
    return state if position >= 0 else "Unknown"


def has_indian_script(row):
    return any(
        INDIAN_SCRIPT.search(block["headline"] + block["description"]) for block in row["info"]
    )


def advice_kind(row):
    """What the instruction field holds: 'specific', 'generic' or 'blank'."""
    texts = [block["instruction"].strip() for block in row["info"]]
    if any(text and not GENERIC_ADVICE.match(text) for text in texts):
        return "specific"
    return "generic" if any(texts) else "blank"


def share(count, total):
    """Count, total, percentage and 95% Wilson interval."""
    if not total:
        return {"count": 0, "total": 0, "percent": None, "interval": None}
    z, p = 1.96, count / total
    middle = (p + z * z / (2 * total)) / (1 + z * z / total)
    half = z * math.sqrt(p * (1 - p) / total + z * z / (4 * total**2)) / (1 + z * z / total)
    return {
        "count": count,
        "total": total,
        "percent": round(100 * p, 1),
        "interval": [round(100 * max(middle - half, 0), 1), round(100 * min(middle + half, 1), 1)],
    }


def percentile(values, fraction):
    ordered = sorted(values)
    return ordered[min(math.ceil(fraction * len(ordered)), len(ordered)) - 1]


def grouped(rows, key):
    groups = defaultdict(list)
    for row in rows:
        groups[key(row)].append(row)
    return dict(sorted(groups.items(), key=lambda item: -len(item[1])))


def describe_delays(rows):
    times = [relay_times(row) for row in rows]
    minutes = [time for time, _ in times]
    lost = [part for _, part in times if part is not None]
    return {
        "relays": len(rows),
        "median_minutes": round(median(minutes), 1),
        "p90_minutes": round(percentile(minutes, 0.9), 1),
        "longest_minutes": round(max(minutes), 1),
        "over_30_minutes": share(sum(m > 30 for m in minutes), len(minutes)),
        "over_60_minutes": share(sum(m > 60 for m in minutes), len(minutes)),
        "lost_quarter_of_window": share(sum(part >= 0.25 for part in lost), len(lost)),
    }


def by_type(rows, as_of):
    """The same audit for each disaster type that has an alert."""
    result = {}
    for name in WORDS:
        group = [row for row in rows if name in types_of(row)]
        if not group:
            continue
        audit = analyse(group, as_of)
        result[name] = {
            "warnings": audit["warnings"],
            "relay_delay": audit["relay_delay"]["all"],
            "not_relayed": audit["not_relayed"]["all"],
            "no_indian_script": audit["no_indian_script"]["all"],
            "instruction_field": audit["instruction_field"],
        }
    return dict(sorted(result.items(), key=lambda item: -item[1]["warnings"]))


def large(groups):
    return {name: rows for name, rows in groups.items() if len(rows) >= MIN_GROUP}


def analyse(rows, as_of):
    rows = [row for row in rows if when(row["ref_sent"] or row["sent"]) >= START]
    relays = [row for row in rows if is_relay(row)]
    settled = [
        row
        for row in rows
        if (is_relay(row) or (is_agency(row["sender"]) and row["msg_type"] != "Cancel"))
        and as_of - when(row["ref_sent"] or row["sent"]) >= RELAY_WAIT
    ]
    state_issued = [row for row in rows if not is_agency(row["sender"])]
    scored_language = [
        row
        for row in state_issued
        if row["sender"].rsplit("-", 1)[0] not in LATIN_SCRIPT_STATES
    ]

    def not_relayed(group):
        return share(sum(not is_relay(row) for row in group), len(group))

    def no_script(group):
        return share(sum(not has_indian_script(row) for row in group), len(group))

    advice = [advice_kind(row) for row in rows]
    slowest = sorted(relays, key=lambda row: -relay_times(row)[0])[:20]
    return {
        "as_of": as_of.isoformat(timespec="seconds"),
        "from": START.isoformat(),
        "warnings": len(rows),
        "relay_delay": {
            "all": describe_delays(relays) if relays else None,
            "by_state": {
                name: describe_delays(group)
                for name, group in large(grouped(relays, lambda row: row["sender"])).items()
            },
            "slowest": [
                {
                    "url_id": row["url_id"],
                    "state": row["sender"],
                    "event": row["info"][0]["event"],
                    "issued": row["ref_sent"],
                    "effective": row["info"][0]["effective"],
                    "relayed": row["sent"],
                    "expires": row["info"][0]["expires"],
                    "minutes": round(relay_times(row)[0], 1),
                }
                for row in slowest
            ],
        },
        "not_relayed": {
            "all": not_relayed(settled),
            "by_state": {
                name: not_relayed(group)
                for name, group in large(grouped(settled, warned_state)).items()
            },
        },
        "no_indian_script": {
            "all": no_script(scored_language),
            "by_state": {
                name: no_script(group)
                for name, group in large(
                    grouped(scored_language, lambda row: row["sender"])
                ).items()
            },
        },
        "instruction_field": {
            kind: share(advice.count(kind), len(advice))
            for kind in ("specific", "generic", "blank")
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--data", default="data")
    parser.add_argument("--out", default="results/warning_chain.json")
    args = parser.parse_args()
    as_of = datetime.now(timezone.utc)
    rows = [row for row in load(args.data) if when(row["ref_sent"] or row["sent"]) >= START]
    result = analyse(rows, as_of)
    result["by_type"] = by_type(rows, as_of)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n"
    )
    short = {key: value for key, value in result.items() if key != "relay_delay"}
    short["relay_delay"] = {k: v for k, v in result["relay_delay"].items() if k != "slowest"}
    print(json.dumps(short, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
