from datetime import datetime, timedelta

import pytest

import warning_chain as chain

AS_OF = datetime.fromisoformat("2026-12-15T00:00:00+05:30")


def warning(url_id="1", sender="Punjab-SDMA", msg_type="Update", **changes):
    info = {
        "headline": "Dense fog likely",
        "description": "",
        "instruction": "Please follow SDMA guidelines.",
        "effective": "2026-12-10T10:00:00+05:30",
        "expires": "2026-12-10T14:00:00+05:30",
        "event": "Dense Fog",
    }
    info.update({key: changes.pop(key) for key in list(changes) if key in info})
    relayed = msg_type == "Update"
    row = {
        "url_id": url_id,
        "sender": sender,
        "msg_type": msg_type,
        "sent": "2026-12-10T10:30:00+05:30" if relayed else "2026-12-10T10:00:00+05:30",
        "ref_sender": "IMD-Chandigarh" if relayed else "",
        "ref_sent": "2026-12-10T10:00:00+05:30" if relayed else "",
        "areas": ["7 districts of Punjab"],
        "info": [info],
    }
    return row | changes


def test_delay_and_share_of_window_lost():
    minutes, lost = chain.relay_times(warning(sent="2026-12-10T11:00:00+05:30"))
    assert minutes == 60
    assert lost == 0.25


def test_relay_before_alert_takes_effect_loses_nothing():
    minutes, lost = chain.relay_times(warning(effective="2026-12-10T12:00:00+05:30"))
    assert minutes == 30
    assert lost == 0


def test_relay_after_expiry_loses_the_whole_window():
    assert chain.relay_times(warning(sent="2026-12-10T20:00:00+05:30"))[1] == 1


def test_agency_updating_itself_is_not_a_relay():
    assert not chain.is_relay(warning(sender="IMD-New-Delhi"))


def test_unrelayed_alert_counts_only_after_24_hours():
    old = warning("1", "IMD-Chandigarh", "Alert")
    recent = warning("2", "IMD-Chandigarh", "Alert", sent=(AS_OF - timedelta(hours=2)).isoformat())
    result = chain.analyse([old, recent, warning("3")], AS_OF)["not_relayed"]["all"]
    assert (result["count"], result["total"]) == (1, 2)


def test_state_issuing_its_own_alert_is_not_a_missing_relay():
    rows = [warning("1"), warning("2", "Uttar-Pradesh-SDMA", "Alert")]
    assert chain.analyse(rows, AS_OF)["not_relayed"]["all"]["total"] == 1


@pytest.mark.parametrize(
    ("headline", "expected"),
    [("Dense fog likely", False), ("घना कोहरा", True), ("ਸੰਘਣੀ ਧੁੰਦ", True), ("മഴ", True), ("دھند", True)],
)
def test_indian_scripts(headline, expected):
    assert chain.has_indian_script(warning(headline=headline)) is expected


@pytest.mark.parametrize(
    ("instruction", "expected"),
    [
        ("Please follow SDMA guidelines.", "generic"),
        ("", "blank"),
        ("Avoid movement on slopes.", "specific"),
    ],
)
def test_advice_kind(instruction, expected):
    assert chain.advice_kind(warning(instruction=instruction)) == expected


@pytest.mark.parametrize(
    ("sender", "area", "expected"),
    [
        ("IMD-Chennai", "Tenkasi districts of Tamil Nadu", "Tamil Nadu"),
        ("IMD-Chennai", "Karaikal district of Puducherry", "Puducherry"),
        ("IMD-Chandigarh", "PUNJAB", "Punjab"),
        ("IMD-Goa", "Sattari talukas", "Unknown"),
        ("Jammu-and-Kashmir-SDMA", "", "Jammu and Kashmir"),
    ],
)
def test_warned_state(sender, area, expected):
    assert chain.warned_state(warning(sender=sender, areas=[area])) == expected


def test_share_interval_contains_the_estimate():
    result = chain.share(45, 47)
    assert result["interval"][0] < result["percent"] < result["interval"][1] <= 100
