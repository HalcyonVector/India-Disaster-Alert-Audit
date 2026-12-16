# Rain and Thunderstorm Study: Scoring Rules

Written and committed on 16 December 2026, before any alert was scored. The rules stay fixed for the 2026-27 winter. Any later change will be added at the end with its date and reason.

What was already known: how many alerts there are (95 rain, 80 thunderstorm, lightning, hail or squall), that most last about three hours, and what they say. No alert had been compared with rainfall or thunder.

## Questions

1. When an official alert warns of rain, does it rain in the warned area?
2. When one warns of thunder or lightning, does an airport inside the area report thunder?
3. Does very heavy rain fall where no rain or thunderstorm alert is in force?

## Alerts

- Every warning sent from 26 November 2026, not cancelled. An alert and the state update that replaced it count once, using the latest version.
- **Thunder alerts** have "thunder" or "lightning" in the event name. **Rain alerts** have "rain" and neither of those. Squall and cyclone alerts are left out, because they warn mainly of wind.
- The window runs from `effective` to `expires`. Alerts are scored only after the window has ended and the rainfall for it is available.

## Observations

**Rain** comes from NASA's IMERG satellite estimate, as archived by the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/archive/data/): one image every half hour, in cells of 0.1 degrees (about 11 km).

- Only the "Late" version is used, which is more complete than the "Early" one. Scoring therefore runs about two days behind.
- The archive rounds each half hour down to a multiple of 0.25 mm (1 mm above 50 mm), so totals are slightly low and drizzle can read as zero.
- A cell belongs to an area if its centre is inside. An area too small to hold a centre uses the cell at its middle.
- A half hour counts if it starts inside the window. At least half of them must be available.

**Thunder** comes from airport weather reports (METAR). A report counts if its present weather includes TS, at the airport or in its vicinity (VCTS). An airport must have reported in at least half of the window's hours, as in the fog study.

## Events

| Alerts | Counts as seen when |
| --- | --- |
| Rain | At least one cell in the area collects 2.5 mm or more in the window |
| Thunder | Any covered airport reports thunder in the window |

2.5 mm is the amount the India Meteorological Department uses for a rainy day. Three further measures are reported for both groups:

- 10 mm or more in at least one cell.
- The share of the area that collected 2.5 mm or more. A large area nearly always has rain somewhere, so this says more than a yes or no.
- For thunder alerts, the rain event above.

## Comparison with chance

For each alert, the same area and clock hours are checked on every other day in the study period. The average over those days is the chance rate. Alerts on the same Indian calendar day are not independent, so intervals come from resampling whole days.

## Was it already raining?

A short-range alert may describe rain that has started. For each rain alert, the same event is checked in a window of the same length that ends when the warning was first issued. If that rate is as high as the rate in the alert's own window, the alerts mostly describe rain under way.

## Heavy rain without an alert

A rain day runs to 08:30 Indian time, as the department counts it. A cell has heavy rain if it collects 64.5 mm or more in that day, the department's threshold. It counts as warned if a rain or thunder alert covering it was in force at any time in that day.

Only cells that appear in some warning of any kind are counted, which leaves out the sea and neighbouring countries, but also any Indian district with no warning yet.

## Checking the satellite

Airports also report rain, so the two sources are compared. The day is cut into three-hour blocks for each airport that reported in at least two of the three hours. Two rates are published: how often the airport reported rain when the satellite showed 2.5 mm or more in its cell or a neighbouring one, and how often the satellite showed any rain there when the airport reported rain.

## What this cannot show

- The satellite estimates rain from clouds and can miss light rain, rain over hills, or place a storm one cell away.
- "Seen" does not mean the alert was useful, only that its subject arrived.
- Thunder is heard within a few kilometres of an airport, so silence there says little about the rest of a district. Lightning has no free archive for India that this study could use.
- Hail and wind are not checked.
