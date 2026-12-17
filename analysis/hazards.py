"""Which disaster type an alert belongs to, from its event name."""

# Every type has a page on the dashboard once it has an alert.
WORDS = {
    "fog": ("fog",),
    "rain": ("rain",),
    "thunder": ("thunder", "lightning", "hail"),
    "snow": ("avalanche", "snow"),
    "fire": ("fire",),
    "cold": ("cold", "frost"),
    "wind": ("cyclone", "squall"),
    "flood": ("flood", "inundation"),
    "heat": ("heat", "hot day", "warm night"),
    "landslide": ("landslide", "mudslide"),
    "sea": ("tsunami", "high wave", "swell", "surge"),
    "earthquake": ("earthquake",),
    "dust": ("dust", "sandstorm"),
}
# Rain and squalls inside a thunderstorm alert belong to the thunderstorm.
PART_OF_THUNDER = {"rain", "wind"}


def types_of(row):
    """Usually one type. "Cold Day condition with Dense Fog" has two, and a test message none."""
    event = row["info"][0]["event"].lower()
    found = [name for name, words in WORDS.items() if any(word in event for word in words)]
    if "thunder" in found:
        found = [name for name in found if name not in PART_OF_THUNDER]
    return found
