# Collected SACHET alerts

Written by the hourly collector on the `main` branch.

- `alerts/YYYY-MM.ndjson`: one line per alert version, grouped by the month it was sent. If a version appears twice, use the later line.
- `health.csv`: one line per collector run.

Untouched feed pages, CAP messages and polygons are in the repository's releases.

## Source and rights

The alerts are published by the National Disaster Management Authority on [SACHET](https://sachet.ndma.gov.in/) and written by the agencies named in each alert, such as the India Meteorological Department and the state disaster authorities. They remain theirs. This branch keeps copies for research and to audit how warnings are passed on, and the MIT licence on the project's code does not cover them.

Alert IDs from 26 November to 15 December 2026 were found through [india-disaster-alerts-api](https://github.com/shrinivas-sn/india-disaster-alerts-api) (MIT). Satellite fire detections in `fires/` come from [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/active_fire/).

This is not an official warning channel. Always follow SACHET and local authorities.
