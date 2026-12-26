# India Disaster Alert Audit: Do Official Warnings Arrive in Time, Make Sense, and Come True?

When the India Meteorological Department warns of dense fog or a storm, the alert usually passes through a state disaster authority before it is reissued to the public. This project asks how well that chain works. It archives the official alerts on India's national SACHET feed, pairs each state update with the agency alert it came from, and measures how long the relay took, which alerts were never relayed, whether the text is in an Indian script, and whether it says what to do. It then checks whether the warnings came true, one disaster type at a time: rain and thunder against NASA satellite rainfall, forest fire against NASA satellite fire detections, and fog, cold and wind against airport weather reports.

Built with Python (httpx, lxml) on NDMA's public SACHET feed, airport weather reports, and NASA satellite rainfall and fire detections, collected with GitHub Actions, and explored through a React and Astryx page.

> **What it's for:** seeing where an official warning loses time or usefulness between the agency that issues it and the person who reads it.

**Live demo:** [halcyonvector.github.io/India-Disaster-Alert-Audit](https://halcyonvector.github.io/India-Disaster-Alert-Audit/)

![Overview with one row per disaster type, from fog to cyclone, and one lamp for each of 416 warnings by day issued, red where the relay was late or missing](docs/screenshots/overview.png)

![Your place page: India seen from orbit at night with 6,564 towns as lamps, from dim blue for no warning to near white for 29, beside a search box and the 28 warnings that covered Amritsar](docs/screenshots/place.png)

---

## Disclaimer

This project is for personal and educational use. It is **not an official warning channel**, and nothing here is a reason to ignore an alert. Always follow [SACHET](https://sachet.ndma.gov.in/) and your local authorities.

---

## Findings

### The warning chain

Early results from 416 warnings issued between 26 November and 17 December 2026. This is three weeks of one winter, so expect the numbers to move.

- **Most relays are quick.** Across 282 state updates, the median delay was **5.3 minutes** after the agency alert.
- **The slow ones are very slow.** 33 relays (12%) took over 30 minutes and 19 (7%) over an hour. The longest took 17 hours.
- **Haryana accounts for over half of the late ones.** 10 of its 21 relays took more than an hour and its median was 35 minutes, against 3.5 minutes and none over an hour in 69 relays from Uttarakhand. Several were fog alerts issued around 5 am and relayed between 7 am and 8:05 am. One on 12 December was relayed 28 minutes before it expired.
- **A long delay does not always cost warning time.** Some alerts are issued hours before they take effect. Counting only time lost after that point, 12 of 282 relays (4%) used up at least a quarter of the valid window.
- **No Tamil Nadu alert was relayed on this feed.** All 48 agency alerts for the state that were at least 24 hours old still had no state update. The state may use another channel, so this describes the public feed, not what people received. Uttarakhand (58) and Jammu and Kashmir (30) relayed every one.
- **About half of the state alerts had no Indian-script text.** 162 of 315 (51%), leaving out five states where English or Latin-script languages are standard. All 33 from Jammu and Kashmir had none, against 8 of 69 from Uttarakhand.

### Where the warnings fell

- **Just under half of the towns were covered by a warning.** At least one outline covered 3,185 of 6,564 towns, in 306 of 765 districts. They cluster in the foggy north-west, the Himalayan foothills and the rainy far south.
- **Delhi, Mumbai and most of central India had none.** That describes this feed over three weeks. It does not show that nothing happened there.
- **No town had more than 29.** The most warned are in Dehradun district, where fog, frost, rain and thunder warnings overlap.

### By disaster type

| Type | Warnings | Median relay | No relay after 24 hours | Say what to do |
| --- | --- | --- | --- | --- |
| Fog | 126 | 6.2 min (107) | 19 of 111 | 0 |
| Rain | 97 | 3.1 min (51) | 46 of 96 | 0 |
| Thunder and lightning | 77 | 4.0 min (48) | 9 of 57 | 0 |
| Avalanche and snow | 67 | 8.6 min (52) | 10 of 59 | 62 |
| Forest fire | 25 | Too few (6) | 6 of 12 | 0 |
| Cold wave and frost | 23 | Too few (19) | 2 of 18 | 0 |
| Cyclone and squall | 6 | Too few (3) | 0 of 3 | 0 |

A warning that names two dangers is counted in both rows. The number of relays is in brackets.

- **Only avalanche warnings say what to do.** 62 of the 67 avalanche and snow warnings give real advice in the instruction field, such as staying off slopes. No other type does: those fields are blank or hold a stock line such as "Please follow SDMA guidelines."
- **Every fire warning leaves the advice blank.** All 25 warn of very high risk in the "forest area near you" and stop there.
- **No flood, heat wave, landslide, high wave, earthquake or dust storm warning has appeared yet.** Each type gets its own dashboard tab when its first warning arrives.

Full output with 95% confidence intervals: [results/warning_chain.json](results/warning_chain.json).

### Dense fog

Of 126 fog alerts, 51 covered an airport that could judge them. The [scoring rules](docs/fog_method.md) were committed before any alert was scored.

| Alerts | Event at the airport | Seen | Expected by chance | Gap, with 95% interval |
| --- | --- | --- | --- | --- |
| Very dense fog (22) | Under 200 m | 77% | 45% | +33 points (9 to 47) |
| Very dense fog (22) | Under 50 m | 59% | 24% | +35 points (3 to 56) |
| Dense fog (29) | Under 200 m | 31% | 20% | +12 points (-11 to 30) |

- **"Very dense fog" alerts did better than luck.** Amritsar is foggy on many December nights, so nearly half would have matched by chance. They still matched clearly more often.
- **Plain "dense fog" alerts cannot yet be told apart from luck.** The interval includes zero. More nights are needed.
- **Four of Amritsar's 11 fog nights had no fog alert on the feed:** 27, 28 and 29 November and 2 December. Of the seven that were warned, five were warned before the fog began.
- **Some foggy places had no alert at all.** Visibility fell below 200 m on 12 nights at Rourkela and 8 at Bengaluru, and no alert of any kind covered either airport.

Full output: [results/fog.json](results/fog.json).

### Rain and thunderstorms

95 of 97 rain alerts and all 77 thunder or lightning alerts could be checked against satellite rainfall, up to 15 December. The [scoring rules](docs/rain_method.md) were committed before any alert was scored.

| Alerts | Event | Seen | Expected by chance | Gap, with 95% interval |
| --- | --- | --- | --- | --- |
| Rain (95) | 2.5 mm anywhere in the area | 58% | 14% | +44 points (32 to 59) |
| Rain (95) | 10 mm anywhere in the area | 14% | 3% | +11 points (2 to 24) |
| Thunder (77) | 2.5 mm anywhere in the area | 58% | 7% | +51 points (39 to 65) |
| Thunder (27) | Thunder at an airport in the area | 26% | 1% | +25 points (11 to 41) |

- **Rain alerts beat luck by a wide margin.** It rained in the warned area about four times as often as on other days.
- **It was often already raining.** In 58% of rain alerts the area had passed the same 2.5 mm mark in the hours just before the alert was issued, the same share as afterwards. Many of these alerts describe rain under way more than they predict it.
- **Rain covered little of the warned area.** On average 14% of the area reached 2.5 mm, against 2% on other days.
- **Heavy rain was rare.** 15 satellite cells passed 64.5 mm in a day, 12 of them close together in upper Assam on one day. Seven were under a rain alert, which is too few to judge.
- **The satellite is a fair guide, not a perfect one.** When it showed 2.5 mm near an airport, the airport reported rain 58% of the time (85 of 146). When an airport reported rain, the satellite showed some 76% of the time (170 of 224).

Full output: [results/rain.json](results/rain.json).

### Fire, cold and wind

The [scoring rules](docs/fire_cold_wind_method.md) were committed before any alert was scored, and they ask for 20 scored alerts before giving a verdict. None of the three has that many yet, so these are counts and not conclusions.

- **Forest fire: the text and the expiry disagree.** All 25 warnings speak of the next seven days, but 13 of them expire after one. The 25 cover only 11 places, and one small area of Uttar Pradesh received 12 on 13 December.
- **Forest fire: too early to score.** Satellite detections are only published for the last seven days, so this project's record starts on 10 December, and each alert needs ten other days to compare with.
- **Cold: 9 of 11 checkable alerts saw colder air than usual** for the same airport and hours. Two touched the official cold wave mark of 4 °C in the plains or 0 °C in the hills, at Amritsar and Leh.
- **Cyclone and squall: warned of gusts to 60 km/h, measured 19 km/h on land.** Five alerts for the islands covered an airport. They were mostly about the sea, so a calm airport does not make them wrong.

Full output: [results/outcomes.json](results/outcomes.json).

---

## Features

### Collection

- Every version of every alert is kept, because a state update replaces the agency's alert at the same address. Recent alerts are read again for 24 hours to catch late updates.
- Raw feed pages, alerts and polygons are published untouched, so any parsing mistake can be corrected later.

### Dashboard

- **Overview:** every warning as a lamp by type and day, red where the relay was late or missing.
- **One tab per disaster type**, each with its own address. Fog replays a night at any of 25 airports. Rain steps through satellite rainfall day by day. Thunder draws each warning as a bolt, snow draws the heights it names as a mountain range, fire shows satellite hot spots, and cold and cyclone set airport readings beside the warned level.
- **Your place:** search 6,564 towns or tap the map, and see every warning that covered a town, how it was passed on and what was measured there.
- **Every tab** shows how long the state took to pass its warnings on and what they leave out. The main charts can also be read as tables, and the moving scenes behind them hold still for readers who prefer less motion.

---

## Data Source

| Source | What it provides |
| --- | --- |
| [NDMA SACHET](https://sachet.ndma.gov.in/) | Official alerts in Common Alerting Protocol (CAP) 1.2, with polygons |
| [india-disaster-alerts-api](https://github.com/shrinivas-sn/india-disaster-alerts-api) (MIT) | Alert IDs from before collection began; the alerts themselves were downloaded from SACHET |
| [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/request/download.phtml) | Airport weather reports (METAR) with visibility, rain, thunder, temperature and wind |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/active_fire/) | Satellite fire detections (VIIRS on NOAA-20 and NOAA-21) for the last seven days |
| [NASA IMERG](https://gpm.nasa.gov/data/imerg), from the Mesonet's [archive](https://mesonet.agron.iastate.edu/archive/data/) | Satellite rainfall every half hour, in cells of about 11 km |
| [GeoNames](https://www.geonames.org/) (CC BY 4.0) | Names, districts and positions of Indian towns above 5,000 people, kept in [analysis/towns.csv](analysis/towns.csv) |

How the feed shapes the cleaning:

- The national feed lists the latest 100 alerts, and state feeds list about 10 each.
- A state update carries the original's sender, ID and sent time in its `references` field. That pairing makes the delay measurable.
- The start time is often rewritten at relay, so delays use the sent times only.
- The type of each alert is read from its event name, which is free text in English or Hindi.
- Missing alerts return an error page marked as a success, so every response is checked before it is stored.

### Method

**Pairing and relay delay.** A state update names the agency alert it replaces, so the two are joined on that reference, never on wording or area. The delay is the gap between the two sent times. The share of warning time lost counts only the part of the delay after the alert takes effect, divided by the time it was valid.

**Missing relays.** An agency alert counts as not relayed only once it is 24 hours old with no state update on the feed, so recent alerts are not counted against a state.

**Language and advice.** An alert counts as having an Indian script when its headline or description holds characters from one, leaving out five states where English or a Latin-script language is standard. The instruction field is sorted into specific advice, a stock line such as "follow SDMA guidelines", or blank.

**Disaster type.** Read from keywords in the free-text event name, in English or Hindi. A warning that names two dangers counts under both.

**Did it come true?** Each warning is compared with a record that does not come from the warning agency:

| Type | Record | Counts as seen when |
| --- | --- | --- |
| Fog | Airport visibility | Under 200 m at any airport inside the area, or under 50 m for "very dense" |
| Rain | Satellite rainfall | 2.5 mm or more in at least one 11 km cell inside the area |
| Thunder | Airport reports | Thunder reported at or near an airport inside the area |
| Forest fire | Satellite hot spots | More detections inside the area than on a typical day |
| Cold | Airport temperature | Colder than a typical day at the same hours |
| Cyclone and squall | Airport wind | Wind or a gust of 40 km/h or more at an airport inside the area |

An airport counts only if it reported in at least half of the warning's hours, because silence is not clear air. Fog and rain are common in winter, so a hit alone proves little. Each warning is also checked against the same area and clock hours on every other day, and the result is reported as seen against expected by chance. Warnings on the same night are not independent, so the 95% intervals come from resampling whole nights. The [fog](docs/fog_method.md), [rain](docs/rain_method.md) and [fire, cold and wind](docs/fire_cold_wind_method.md) rules were committed before any warning was scored, and no group of fewer than 20 scored warnings is judged.

**Place lookup.** Each of 6,564 towns from GeoNames is tested against the full outline of every warning of the last 60 days, and given the satellite rain of its own cell. The page shows readings but gives no verdict for a single town, because many warnings expect an event only at "isolated places".

Collected data is on the [data branch](https://github.com/HalcyonVector/India-Disaster-Alert-Audit/tree/data), and raw files are in the [releases](https://github.com/HalcyonVector/India-Disaster-Alert-Audit/releases).

---

## Tech Stack

| Part | Tool |
| --- | --- |
| Collection and parsing | Python 3.12, httpx, lxml |
| Analysis | Python standard library, NumPy and Pillow for satellite images |
| Tests | pytest |
| Dashboard | React 19, TypeScript, Vite, Astryx, SVG, Canvas and WebGL |
| Scheduling | GitHub Actions |

---

## Prerequisites

- Python 3.12 or later
- Git
- Node.js 22 or later, for the dashboard

---

## Quick Start

```bash
git clone https://github.com/HalcyonVector/India-Disaster-Alert-Audit.git
cd India-Disaster-Alert-Audit
pip install -r requirements.txt

# Get the collected alerts, then run the analysis
git worktree add data origin/data
python analysis/warning_chain.py

# Download polygons and airport reports, then score the fog alerts
python analysis/sources.py
python analysis/fog.py

# Download satellite rainfall (about a minute per day of data), then score rain and thunder
python analysis/rainfall.py
python analysis/rain.py

# Score fire, cold and wind
python analysis/outcomes.py
```

To open the dashboard locally:

```bash
python analysis/build_site.py
cd web
npm install
npm run dev
```

To collect the latest alerts yourself:

```bash
python collector/collect.py
```

---

## Project Structure

```
collector/
  sachet.py          Feed client and CAP parser
  store.py           Append-only storage and run log
  collect.py         Hourly collection
  backfill.py        One-time recovery of earlier alerts
  fires.py           Daily copy of satellite fire detections
analysis/
  warning_chain.py   Relay delay, missing relays, language and advice
  hazards.py         Disaster type from the event name
  sources.py         Polygon and airport report downloads
  fog.py             Fog alerts against airport visibility
  rainfall.py        Satellite rainfall download
  rain.py            Rain and thunder alerts against satellite and airports
  outcomes.py        Fire, cold and wind alerts against satellite and airports
  pages.py           Data for each disaster type's dashboard
  places.py          Warnings that covered each town
  towns.py           Town list from GeoNames, saved as towns.csv
  build_site.py      Dashboard data from the results
web/src/             Dashboard: one file per disaster type or section, theme in themes/
web/prerender.js     Writes the overview's text into the built page
docs/                Scoring rules, fixed in advance
results/             Analysis output
tests/               Tests and saved SACHET responses
```

---

## Architecture

1. GitHub Actions reads the national feed and 36 state and union territory feeds, one request at a time, about once an hour. GitHub often skips scheduled runs, so there are four slots an hour, and a slot stands down when the log shows a collection in the last 40 minutes.
2. New and recent alerts are downloaded with their polygons. Identical polygons are stored once.
3. Raw files go to a monthly release. Parsed alerts and the run log go to the `data` branch.
4. Satellite fire detections go to the same branch each day, because the source keeps only seven days.
5. The analysis reads the latest version of each warning and writes `results/`.
6. A gap of more than 3 hours between runs is logged as a warning. A run fails when alerts may have been lost: 50 or more of the 100 alerts on the national list are new, or the gap passes 12 hours.
7. A second workflow, scheduled nightly, repeats the analysis on the newest data and publishes the dashboard to GitHub Pages as static files. The build writes the overview's text and the results into the page itself, so it can be read before any script runs. The larger airport and town files load only when a view needs them.

---

## Testing and Validation

```bash
pip install pytest
pytest
```

- 108 tests cover parsing, the place lookup, the gap check, repeat runs, updates, failed polygons, visibility, weather codes, satellite cells, fire detections, disaster types and each measure.
- All scoring rules, and the fog and rain scoring code, were committed before the first scoring run. The first rain run used only seven days because a download had stopped early. It was discarded, and nothing in the rules changed before the full run.
- The raw airport reports behind the unwarned fog nights at Amritsar, Rourkela and Bengaluru were checked.
- A second live run an hour after the first stored nothing twice.
- As a check on the place lookup, 400 warned towns were compared with the English wording of their warnings. The warning named the town's own district in 86% of 2,951 pairs. The rest mostly speak of a whole state or spell the district another way.
- Every relay in the data carries the same alert number as the agency alert it refers to.

---

## Honest Limitations

- **Short and seasonal.** Three winter weeks say nothing yet about the monsoon.
- **A feed time is not a phone time.** The feed does not show when, how or whether an alert reached anyone.
- **Only the latest update is visible.** If a state updated an alert twice before collection, the delay is overstated.
- **"Not relayed" can include parallel alerts.** A state may issue its own alert instead of updating the agency's.
- **Advice in headlines is not counted.** Some headlines do carry advice, so the instruction field understates it.
- **Script is not comprehension.** An Indian script does not show that the alert uses the reader's language.
- **Fog results lean on two airports.** Amritsar and Chandigarh account for most scored alerts, over 13 nights. Ludhiana and Bikaner were often warned but publish no reports.
- **One clear airport is not a false alarm.** Many alerts say "isolated places", so fog may have formed elsewhere in the area.
- **Alerts before 16 December were recovered afterwards,** so a few could be missing. That would overstate the unwarned nights.
- **Satellite rain is an estimate.** It can miss drizzle and rain over hills, or place a storm one cell away.
- **Thunder is only checked at airports.** No free lightning archive for India was found, and thunder carries only a few kilometres.
- **Avalanche alerts are not checked.** No open record lists avalanches in India as they happen.
- **A satellite hot spot is not always a forest fire.** Crop burning and factories show up too, and cloud or a small fire can hide one.
- **Fire areas are often smaller than one satellite cell,** so a fire just outside the warned area does not count.
- **Cold is measured where the airports are,** mostly on plains and in valleys, while many alerts are for mountain districts. Days also get colder through December, which helps later alerts pass.
- **Wind is measured on land,** but the cyclone and squall alerts are mostly about the sea.
- **Inside the outline is not the same as hit.** Many warnings expect an event at "isolated places", so the place page shows readings and gives no verdict for a town.
- **The nearest instrument can be far away.** Visibility and temperature come from airports somewhere in the warned area, and the page gives the distance when there is one airport. Many towns have no reading at all.
- **A town is one point.** A warning that covers only its outskirts can be missed, and villages below 5,000 people are not listed.
- **The type comes from keywords,** so an unusual event name could be sorted wrongly.
- **Scheduled runs can be late or skipped.** The longest gap up to 26 December was 10 hours. No gap left more than 9 new alerts on the 100-alert national list, so none appears to have cost any, but a busy monsoon day could push alerts out between runs.

---

## Suggested Future Features

- Extend the fog check over the full winter.
- Test whether warnings stop at state borders when the hazard does not.
- Repeat the rain check in the monsoon, when heavy rain is common enough to judge.
- Judge fire, cold and wind alerts once each has 20 scored.
- Add checks for flood, heat and landslide warnings when they first appear.

---

## Author

**Sagnik**

GitHub: [@HalcyonVector](https://github.com/HalcyonVector)

---

## License

The code is under the MIT License. See [LICENSE](LICENSE).

The data is not. The alerts are published by NDMA on [SACHET](https://sachet.ndma.gov.in/) and written by the agencies named in each one, and they remain theirs; the [data branch](https://github.com/HalcyonVector/India-Disaster-Alert-Audit/tree/data) keeps copies for research and audit. Town names and positions are from [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Airport reports come from the Iowa Environmental Mesonet, and satellite rainfall and fire detections from NASA.
