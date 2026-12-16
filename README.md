# India Disaster Alert Audit: Do Official Warnings Arrive in Time, Make Sense, and Come True?

When the India Meteorological Department warns of dense fog or a storm, the alert usually passes through a state disaster authority before it is reissued to the public. This project asks how well that chain works. It archives the official alerts on India's national SACHET feed, pairs each state update with the agency alert it came from, and measures how long the relay took, which alerts were never relayed, whether the text is in an Indian script, and whether it says what to do. It then checks dense fog alerts against the visibility reported at airports inside the warned area.

Built with Python (httpx, lxml) on NDMA's public SACHET feed and airport weather reports, collected with GitHub Actions, and explored through a React and Astryx page.

> **What it's for:** seeing where an official warning loses time or usefulness between the agency that issues it and the person who reads it.

**Live demo:** [halcyonvector.github.io/India-Disaster-Alert-Audit](https://halcyonvector.github.io/India-Disaster-Alert-Audit/)

![Runway approach lights at Amritsar in thickening fog, with the reported visibility of 350 m and a timeline showing dense fog from 21:00 and a fog alert only from about 07:00](docs/screenshots/fog-night.png)

![Warnings drawn as lamps by hour issued and relay delay, most under 15 minutes and 18 in red above one hour, the longest at 17 hours in Haryana](docs/screenshots/relay-delays.png)

---

## Disclaimer

This project is for personal and educational use. It is **not an official warning channel**, and nothing here is a reason to ignore an alert. Always follow [SACHET](https://sachet.ndma.gov.in/) and your local authorities.

---

## Findings

### The warning chain

Early results from 385 warnings issued between 26 November and 15 December 2026. This is under three weeks of one winter, so expect the numbers to move.

- **Most relays are quick.** Across 258 state updates, the median delay was **5.2 minutes** after the agency alert.
- **The slow ones are very slow.** 29 relays (11%) took over 30 minutes and 18 (7%) over an hour. The longest took 17 hours.
- **A long delay does not always cost warning time.** Some alerts are issued hours before they take effect. Counting only time lost after that point, 11 of 258 relays (4%) used up at least a quarter of the valid window.
- **Early-morning fog alerts in Haryana waited for hours.** IMD issued several around 5 am that the state relayed between 7 am and 8:05 am. One on 12 December was relayed 28 minutes before it expired. Haryana has 19 relays so far, too few to rank it against other states.
- **No Tamil Nadu alert was relayed on this feed.** All 43 agency alerts for the state that were at least 24 hours old still had no state update. The state may use another channel, so this describes the public feed, not what people received. Uttarakhand (51) and Jammu and Kashmir (29) relayed every one.
- **Over half of the state alerts had no Indian-script text.** 156 of 291 (54%), leaving out five states where English or Latin-script languages are standard. All 31 from Jammu and Kashmir had none, against 8 of 56 from Uttarakhand.
- **The instruction field rarely instructs.** In 331 of 385 warnings (86%) it was blank or only said "Please follow SDMA guidelines."

Full output with 95% confidence intervals: [results/warning_chain.json](results/warning_chain.json).

### Dense fog

Of 109 fog alerts, 45 covered an airport that could judge them. The [scoring rules](docs/fog_method.md) were committed before any alert was scored.

| Alerts | Event at the airport | Seen | Expected by chance | Gap, with 95% interval |
| --- | --- | --- | --- | --- |
| Very dense fog (21) | Under 200 m | 76% | 47% | +29 points (3 to 44) |
| Very dense fog (21) | Under 50 m | 62% | 28% | +34 points (0 to 56) |
| Dense fog (24) | Under 200 m | 29% | 18% | +11 points (-17 to 31) |

- **"Very dense fog" alerts did better than luck.** Amritsar is foggy on many December nights, so nearly half would have matched by chance. They still matched clearly more often.
- **Plain "dense fog" alerts cannot yet be told apart from luck.** The interval includes zero. More nights are needed.
- **Four of Amritsar's 11 fog nights had no fog alert on the feed:** 27, 28 and 29 November and 2 December. Of the seven that were warned, five were warned before the fog began.
- **Some foggy places had no alert at all.** Visibility fell below 200 m on 12 nights at Rourkela and 8 at Bengaluru, and no alert of any kind covered either airport.

Full output: [results/fog.json](results/fog.json).

---

## Features

### Collection

- **Every version is kept.** A state update replaces the agency's alert at the same address, so each version is stored separately and never overwritten.
- **Recent alerts are read again** until 24 hours after their latest version, to catch late updates.
- **Raw files are saved first.** Feed pages, alerts and polygons are published untouched, so any parsing mistake can be corrected later.
- **Runs are logged**, and a run fails visibly if the national feed lists nothing.

### Analysis

- **Relay delay** from the two sent times, with the share of the valid window lost.
- **Missing relays**, counted only after 24 hours.
- **Language**, by checking for Indian scripts in the headline and description.
- **Advice**, by sorting the instruction field into specific, generic or blank.
- **Fog check** against airport visibility, compared with the same airports and hours on other days.
- **Small groups are held back.** States with fewer than 20 warnings are not listed.

### Dashboard

- **Replay a fog night at Amritsar.** Choose a night and move through it. The runway lights fade with the visibility the airport reported, and the timeline shows when an alert was in force.
- **Every relay by hour and delay**, with a state filter that is kept in the address.
- **One mark per warning** for missing relays and for advice, so the counts can be checked by eye.
- **Fog scores beside chance**, with their intervals, and a map of airports where visibility fell with no fog alert.
- **The slowest relays, the fog nights and the map can also be read as tables.**

---

## Data Source

| Source | What it provides |
| --- | --- |
| [NDMA SACHET](https://sachet.ndma.gov.in/) | Official alerts in Common Alerting Protocol (CAP) 1.2, with polygons |
| [india-disaster-alerts-api](https://github.com/shrinivas-sn/india-disaster-alerts-api) (MIT) | Alert IDs from before collection began; the alerts themselves were downloaded from SACHET |
| [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/request/download.phtml) | Airport weather reports (METAR) with visibility |

How the feed shapes the cleaning:

- The national feed lists the latest 100 alerts, and state feeds list about 10 each.
- A state update carries the original's sender, ID and sent time in its `references` field. That pairing makes the delay measurable.
- The start time is often rewritten at relay, so delays use the sent times only.
- Missing alerts return an error page marked as a success, so every response is checked before it is stored.

Collected data is on the [data branch](https://github.com/HalcyonVector/India-Disaster-Alert-Audit/tree/data), and raw files are in the [releases](https://github.com/HalcyonVector/India-Disaster-Alert-Audit/releases).

---

## Tech Stack

| Part | Tool |
| --- | --- |
| Collection and parsing | Python 3.12, httpx, lxml |
| Analysis | Python standard library |
| Tests | pytest |
| Dashboard | React 19, TypeScript, Vite, Astryx, SVG and WebGL |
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
analysis/
  warning_chain.py   Relay delay, missing relays, language and advice
  sources.py         Polygon and airport report downloads
  fog.py             Fog alerts against airport visibility
  build_site.py      Dashboard data from the results
web/src/             Dashboard: one file per section, theme in themes/
docs/fog_method.md   Fog scoring rules, fixed in advance
results/             Analysis output
tests/               Tests and saved SACHET responses
```

---

## Architecture

1. GitHub Actions is scheduled hourly and reads the national feed and 36 state and union territory feeds, one request at a time.
2. New and recent alerts are downloaded with their polygons. Identical polygons are stored once.
3. Raw files go to a monthly release. Parsed alerts and the run log go to the `data` branch.
4. The analysis reads the latest version of each warning and writes `results/`.
5. A second workflow, scheduled nightly, repeats the analysis on the newest data and publishes the dashboard to GitHub Pages as static files.

---

## Testing and Validation

```bash
pip install pytest
pytest
```

- 45 tests cover parsing, repeat runs, updates, failed polygons, visibility reading and each measure.
- Fog rules and scoring code were committed before the first scoring run.
- The raw airport reports behind the unwarned fog nights at Amritsar, Rourkela and Bengaluru were checked.
- A second live run an hour after the first stored nothing twice.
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
- **Scheduled runs can be late or skipped,** and a very busy day could push alerts out of the feed between runs.

---

## Suggested Future Features

- Extend the fog check over the full winter.
- Test whether warnings stop at state borders when the hazard does not.
- Check heavy rain alerts against satellite rainfall.

---

## Author

**Sagnik**

GitHub: [@HalcyonVector](https://github.com/HalcyonVector)

---

## License

MIT License. See [LICENSE](LICENSE).
