# Fog Study: Scoring Rules

Written and committed on 16 December 2026, before any alert was scored. The rules stay fixed for the 2026-27 winter. Any later change will be added at the end with its date and reason.

What was already known: how many alerts cover an airport (75 of 113), and that Amritsar reported visibility of about 200 m or less in 87 of 239 reports from 10 to 14 December. No alert had been compared with visibility.

## Question

When an official alert warns of dense fog, does an airport inside the warned area report it?

## Alerts

- Every warning sent from 26 November 2026 whose event name contains "Fog". An alert and the state update that replaced it count once, using the latest version.
- The window runs from `effective` to `expires`. Alerts are scored only after the window has ended.

## Observations

- Airport weather reports (METAR) from the [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/request/download.phtml).
- Visibility is read in metres from the report text. Forecast trends at the end of a report are ignored.
- An airport counts for a window only if it reported in at least half of the window's hours. Some airports close at night, and silence is not clear air.

## Event

| Alert says | Counts as observed when any covered airport reports |
| --- | --- |
| Dense fog | Visibility under 200 m |
| Very dense fog | Visibility under 50 m; under 200 m is also reported |

Under 500 m is reported for every alert as a check on how much the threshold matters.

## Comparison with chance

Fog is common in December, so some alerts would match by luck. For each alert, the same airports and clock hours are checked on every other day in the study period. The share of those days with fog is the chance rate for that alert. The result to report is the observed rate beside the average chance rate.

Alerts on the same night are not independent, so intervals come from resampling whole nights.

## Missed fog

For each airport, a night runs from noon to noon, Indian time. A fog night has at least one report under 200 m. It counts as warned if any fog alert covering the airport was in force during that fog, and as warned ahead if that alert was sent before the first such report. Airports that never appeared inside a fog alert are listed separately.

## What this cannot show

- Many alerts say "isolated places". Clear air at one airport does not prove a false alarm, so results are worded as "fog was not seen at the airport".
- Airports are few, and most scored alerts depend on a handful of them.
- The "sent" time is the state's update, so an earlier agency alert may have existed.
