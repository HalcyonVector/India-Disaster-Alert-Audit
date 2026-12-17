# Fire, Cold and Wind Studies: Scoring Rules

Written and committed on 17 December 2026, before any of these alerts was compared with what happened. The rules stay fixed for the 2026-27 winter. Any later change will be added at the end with its date and reason.

What was already known: how many alerts there are (25 forest fire, 23 cold or frost, 6 cyclone or squall) and what they say, and how many fire detections the satellites make over South Asia in a day. No alert had been compared with fires, temperature or wind.

## Shared rules

- Every warning sent from 26 November 2026, not cancelled. An alert and the state update that replaced it count once, using the latest version.
- The window runs from `effective` to `expires`. Alerts are scored only after the window has ended.
- The comparison is with the same area and clock hours on every other day of the study period for which there is data. An alert needs at least 10 such days.
- Alerts issued on the same Indian calendar day are not independent, so intervals come from resampling whole days.
- **A group with fewer than 20 scored alerts is described, not judged.** No rate is published for it as a finding.

## Forest fire

Alerts with "fire" in the event name. They come from the Forest Survey of India and warn of very high fire risk, not of a fire that has been seen. A quiet day after one does not make it wrong.

**Observations.** Fire detections by the VIIRS instrument on the NOAA-20 and NOAA-21 satellites, from [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/active_fire/). Low-confidence detections are left out. NASA's open file covers only the last seven days, so the project has its own copy from 10 December 2026. Earlier alerts cannot be scored.

**Event.** The number of detections inside the area during the window is higher than the median for the same area and hours on other days. Many warned areas are whole states, where some fire is seen every day, so a simple yes or no would always be yes. The chance rate is the share of other days that pass the same test against the rest.

**Limits.** The satellites see any hot spot, including burning crop waste and factories, and pass over only a few times a day. Cloud hides fires. Nothing here shows whether a detection was in a forest.

## Cold and frost

Alerts with "cold" or "frost" in the event name. Those that also name fog are in the fog study too.

**Observations.** Temperatures in airport weather reports (METAR), in whole degrees. An airport must have reported in at least half of the window's hours.

**Event.** For cold wave and frost alerts, the lowest temperature in the window is below the median of the lowest temperatures over the same hours on other days, at any covered airport. For cold day alerts, the same test is made with the highest temperature. The chance rate is worked out as for fire.

**Official marks.** The India Meteorological Department calls it a cold wave at 4 °C or lower in the plains, whatever the usual temperature, and at 0 °C in the hills. Whether an airport reached its mark is reported beside the event. Airports above 1,000 m count as hills. The department's other rules need a 30-year average for each place, which this project does not have.

**Limits.** December gets colder as it goes on, so later alerts pass the test more easily. Airports lie in valleys and plains, and many cold alerts are for mountain districts.

## Cyclone and squall

Alerts with "cyclone" or "squall" in the event name. Wind inside a thunderstorm alert belongs to the thunderstorm study.

**Observations.** Wind in airport weather reports: the steady speed and any gust, converted from knots to km/h.

**Event.** The steady wind or a gust reaches 40 km/h at a covered airport in the window. These alerts speak of 40 to 50 km/h with gusts of 60.

**Limits.** The alerts are mostly about the sea, and the airports are on land. Calm at the airport does not show calm at sea.

## Not checked

- **Avalanche:** no open record lists avalanches in India as they happen.
- **Snow:** the satellite estimate is weak for snow, and airports near the warned mountains are few.

Their alerts are still audited for delay, language and advice, like all the others.

## Notes added later

- 17 December 2026, after the first run: the text above says many fire areas are whole states. That was wrong. Most are smaller than one satellite cell. The rule did not change. Where the usual count is zero, it simply asks whether any fire was seen.
