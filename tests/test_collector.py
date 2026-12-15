"""Tests run on real responses saved from SACHET in December 2026. No network."""

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import pytest

import collect
import sachet
from store import Store

SAMPLES = Path(__file__).parent / "samples"
ERROR_PAGE = b"<!doctype html><html lang='en'><body><h1>HTTP Status 404</h1></body></html>"


def sample(name):
    return (SAMPLES / name).read_bytes()


def cap(suffix, sent, msg_type="Alert", references=""):
    return f"""<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
    <cap:identifier>IN-1_{suffix}</cap:identifier><cap:sender>Test</cap:sender>
    <cap:sent>{sent}</cap:sent><cap:msgType>{msg_type}</cap:msgType>
    <cap:references>{references}</cap:references></cap:alert>""".encode()


def polygon(suffix, points="10.0,70.0 11.0,70.0 11.0,71.0 10.0,70.0"):
    return f"<alert><identifier>IN-1_{suffix}</identifier><polygon>{points}</polygon></alert>".encode()


class FakeSachet:
    """Serves a national feed listing one alert; tests change the responses."""

    def __init__(self):
        self.feed = b'<a href="x/FetchXMLFile?identifier=1">Fog</a>'
        self.alert = self.polygon = ERROR_PAGE

    def client(self):
        def handle(request):
            if "FetchXMLFile" in request.url.path:
                return httpx.Response(200, content=self.alert)
            if "FetchPolygonXMLFile" in request.url.path:
                return httpx.Response(200, content=self.polygon)
            return httpx.Response(200, content=self.feed if "india" in request.url.path else b"")

        return sachet.Client(pause=0, transport=httpx.MockTransport(handle))


@pytest.fixture
def server():
    return FakeSachet()


@pytest.fixture
def run(server, tmp_path):
    def go():
        store = Store(tmp_path / "data", tmp_path / "raw", "run")
        code = collect.run(server.client(), store, "run")
        files = sorted((tmp_path / "data/alerts").glob("*.ndjson"))
        rows = [json.loads(x) for f in files for x in f.read_text("utf-8").splitlines()]
        return code, rows

    return go


def hours_ago(hours):
    return (datetime.now(timezone.utc) - timedelta(hours=hours)).isoformat(timespec="seconds")


def test_feed_lists_100_unique_ids():
    ids = sachet.feed_ids(sample("feed_india.html"))
    assert len(ids) == 100 == len(set(ids))


def test_update_keeps_original_sender_and_both_languages():
    alert = sachet.parse_alert(sample("alert_update_bilingual.xml"))
    assert alert["sender"] == "Punjab-SDMA"
    assert alert["msg_type"] == "Update"
    assert alert["ref_sender"] == "IMD-Chandigarh"
    assert alert["ref_sent"] == "2026-12-14T04:55:09+05:30"
    assert [block["language"] for block in alert["info"]] == ["PN", "en-IN"]
    assert len(alert["lgd_districts"]) == 7


def test_original_has_no_reference():
    alert = sachet.parse_alert(sample("alert_original.xml"))
    assert alert["msg_type"] == "Alert"
    assert alert["ref_sender"] == alert["ref_sent"] == ""


def test_polygon_points_are_lon_lat_inside_india():
    identifier, rings = sachet.parse_polygons(sample("polygon.xml"))
    assert identifier == sachet.parse_alert(sample("alert_for_polygon.xml"))["identifier"]
    assert rings
    assert all(68 < lon < 98 and 6 < lat < 38 for ring in rings for lon, lat in ring)


def test_error_page_with_status_200_is_rejected():
    with pytest.raises(sachet.FeedError):
        sachet.parse_alert(ERROR_PAGE)


def test_client_retries_then_gives_up():
    calls = []

    def handle(request):
        calls.append(request)
        return httpx.Response(503)

    client = sachet.Client(pause=0, transport=httpx.MockTransport(handle))
    with pytest.raises(sachet.FeedError):
        client.feed("india")
    assert len(calls) == 3


def test_unchanged_alert_is_stored_once(server, run):
    server.alert, server.polygon = cap(71, hours_ago(1)), polygon(71)
    assert run() == run()
    assert len(run()[1]) == 1


def test_update_at_same_url_is_kept_beside_the_original(server, run):
    sent = hours_ago(2)
    server.alert, server.polygon = cap(71, sent), polygon(71)
    run()
    server.alert = cap(35, hours_ago(1), "Update", f"IMD,IN-1_71,{sent}")
    server.polygon = polygon(35)
    _, rows = run()
    assert [row["identifier"] for row in rows] == ["IN-1_71", "IN-1_35"]
    assert rows[0]["polygon_hash"] == rows[1]["polygon_hash"] != ""


def test_recent_alert_is_refetched_after_leaving_the_feed(server, run):
    server.alert, server.polygon = cap(71, hours_ago(2)), polygon(71)
    run()
    server.feed = b"<html>no alerts listed</html>"
    server.alert, server.polygon = cap(35, hours_ago(1), "Update"), polygon(35)
    _, rows = run()
    assert "IN-1_35" in [row["identifier"] for row in rows if row["url_id"] == "1"]


def test_old_alert_is_not_refetched(server, run):
    server.alert, server.polygon = cap(71, hours_ago(30)), polygon(71)
    run()
    server.alert = cap(35, hours_ago(1), "Update")
    assert len(run()[1]) == 1


def test_failed_polygon_is_retried(server, run):
    server.alert = cap(71, hours_ago(1))
    _, rows = run()
    assert rows[0]["polygon_hash"] is None
    assert len(run()[1]) == 1
    server.polygon = polygon(71)
    _, rows = run()
    assert rows[-1]["polygon_hash"]


def test_polygon_of_another_version_is_not_used(server, run):
    server.alert, server.polygon = cap(71, hours_ago(1)), polygon(35)
    assert run()[1][0]["polygon_hash"] is None


def test_empty_national_feed_fails_the_run(server, run):
    server.feed = b"<html>maintenance</html>"
    assert run()[0] == 1
