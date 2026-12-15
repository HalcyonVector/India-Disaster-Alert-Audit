"""Read and parse India's public SACHET alert feed.

Things about the feed that shape this module:
- The "rss" files are HTML pages, so alert IDs are taken from the links.
- A state's update replaces the original alert at the same URL ID.
- Polygons live in a separate file, as lat,lon pairs.
- Unknown IDs return an error page with HTTP status 200, so every response
  is checked by parsing it, not by its status code.
"""

import hashlib
import re
import time

import httpx
from lxml import etree

BASE = "https://sachet.ndma.gov.in/cap_public_website/"
STATES = (
    "andaman andhra arunachal assam bihar chandigarh chhattisgarh dadra delhi goa gujarat "
    "haryana himachal jammu jharkhand karnataka kerala ladakh lakshadweep madhya maharashtra "
    "manipur meghalaya mizoram nagaland odisha puducherry punjab rajasthan sikkim tamil "
    "telangana tripura uttar uttarakhand west"
).split()
FEEDS = ["india", *STATES]

ID_PATTERN = re.compile(r"FetchXMLFile\?identifier=(\d+)")
TEXT_FIELDS = (
    "language category event urgency severity certainty effective onset expires "
    "headline description instruction"
).split()


class FeedError(Exception):
    """A response that could not be fetched or is not what was asked for."""


class Client:
    """Polite sequential client: a pause before each request, and retries."""

    def __init__(self, pause=1.0, retries=3, timeout=20.0, transport=None):
        self.pause = pause
        self.retries = retries
        self.http = httpx.Client(
            base_url=BASE,
            timeout=timeout,
            transport=transport,
            headers={"User-Agent": "india-disaster-alert-audit/1.0"},
        )

    def get(self, path):
        error = None
        for attempt in range(self.retries):
            time.sleep(self.pause * (2**attempt))
            try:
                response = self.http.get(path)
                response.raise_for_status()
                return response.content
            except httpx.HTTPError as exc:
                error = exc
        raise FeedError(f"{path}: {error!r}")

    def feed(self, name):
        return self.get(f"rss/rss_{name}.xml")

    def alert(self, url_id):
        return self.get(f"FetchXMLFile?identifier={url_id}")

    def polygon(self, url_id):
        return self.get(f"FetchPolygonXMLFile?identifier={url_id}")


def content_hash(data):
    return hashlib.sha256(data).hexdigest()[:16]


def feed_ids(page):
    """Unique alert IDs in page order."""
    return list(dict.fromkeys(ID_PATTERN.findall(page.decode("utf-8", "replace"))))


def _parse_xml(data):
    parser = etree.XMLParser(resolve_entities=False, no_network=True)
    try:
        root = etree.fromstring(data, parser)
    except etree.XMLSyntaxError as exc:
        raise FeedError(f"not XML: {exc}") from exc
    if etree.QName(root).localname != "alert":
        raise FeedError(f"expected an alert, got <{etree.QName(root).localname}>")
    return root


def _text(node, name):
    return (node.findtext(f"{{*}}{name}") or "").strip()


def parse_reference(value):
    """Split a CAP reference (sender,identifier,sent). Uses the first if several."""
    parts = value.split()[0].split(",") if value.strip() else []
    return parts if len(parts) == 3 else ["", "", ""]


def parse_alert(data):
    """Turn one CAP 1.2 message into a flat record with one entry per language block."""
    root = _parse_xml(data)
    if not _text(root, "identifier") or not _text(root, "sent"):
        raise FeedError("alert has no identifier or sent time")

    references = _text(root, "references")
    ref_sender, ref_identifier, ref_sent = parse_reference(references)
    info, areas, districts = [], [], []
    for block in root.findall("{*}info"):
        info.append({name: _text(block, name) for name in TEXT_FIELDS})
        for area in block.findall("{*}area"):
            areas.append(_text(area, "areaDesc"))
            for code in area.findall("{*}geocode"):
                if _text(code, "valueName") == "LGD District Code":
                    districts.append(_text(code, "value"))

    return {
        "identifier": _text(root, "identifier"),
        "sender": _text(root, "sender"),
        "sent": _text(root, "sent"),
        "status": _text(root, "status"),
        "msg_type": _text(root, "msgType"),
        "references": references,
        "ref_sender": ref_sender,
        "ref_identifier": ref_identifier,
        "ref_sent": ref_sent,
        "info": info,
        "areas": list(dict.fromkeys(areas)),
        "lgd_districts": list(dict.fromkeys(districts)),
    }


def parse_polygons(data):
    """Return (alert identifier, list of rings) with points as (lon, lat)."""
    root = _parse_xml(data)
    rings = []
    for node in root.findall("{*}polygon"):
        ring = []
        for pair in (node.text or "").split():
            lat, lon = pair.split(",")
            ring.append((float(lon), float(lat)))
        if ring:
            rings.append(ring)
    return _text(root, "identifier"), rings


def polygon_hash(rings):
    """Hash the shape alone, so alerts covering the same area share one file."""
    return content_hash(repr(rings).encode()) if rings else ""
