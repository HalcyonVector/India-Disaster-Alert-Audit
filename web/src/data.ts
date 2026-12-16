/** The shape of public/data.json, written by analysis/build_site.py, and the helpers that word it. */

export type Share = {count: number; total: number; percent: number; interval: [number, number]};
/** Issued at (Indian time), delay in minutes, share of valid time lost, state index, event index. */
export type Relay = [string, number, number | null, number, number];
export type Night = {night: string; readings: [number, number][]; alerts: [number, number][]};
/** Name, longitude, latitude, nights under 200 m, and how many of those had no fog alert. */
export type Airport = [string, number, number, number, number];
export type State = {
  name: string;
  delay: {median_minutes: number} | null;
  not_relayed: Share | null;
  no_script: Share | null;
};
export type Example = {
  state: string;
  agency: string;
  issued: string;
  relayed: string;
  expires: string;
  minutes: number;
  lost_percent: number;
  instruction: string;
  texts: {language: string; text: string}[];
};
export type FogScore = {
  alerts: number;
  seen: number;
  seen_percent: number;
  seen_interval: [number, number];
  chance_percent: number;
  gap_points: number;
  gap_interval: [number, number];
};
type RainGroup = {alerts: number; 'rain_over_2.5mm': FogScore | null; already_raining: Share};
/** Longitude, latitude, millimetres, and 1 if a rain or thunder alert covered it. */
export type HeavySpot = [number, number, number, 0 | 1];
/** A day ending 08:30 Indian time. Its grids are packed as a letter and a count for each run of equal cells. */
export type RainDay = {ends: string; rain: string; warned: string; alerts: number; heavy: HeavySpot[]};
export type RainMap = {west: number; north: number; cell: number; rows: number; columns: number; days: RainDay[]};
export type Slow = {state: string; event: string; issued: string; relayed: string; minutes: number; url_id: string};
export type Results = {
  from: string;
  newest: string;
  warnings: number;
  relays: {states: string[]; events: string[]; points: Relay[]};
  slowest: Slow[];
  states: State[];
  not_relayed: Share;
  no_script: Share;
  instruction: {specific: Share; generic: Share; blank: Share};
  late: Example | null;
  two_languages: Example | null;
  fog: {
    fog_alerts: number;
    scored: number;
    dense_alerts_under_200m: FogScore | null;
    very_dense_alerts_under_200m: FogScore | null;
    very_dense_alerts_under_50m: FogScore | null;
  };
  rain: {
    to: string;
    rain: RainGroup;
    thunder: RainGroup & {thunder_at_airport: FogScore | null};
    heavy: {days: number; cells: number; warned: Share};
    check: {airport_reported_when_satellite_wet: Share; satellite_wet_when_airport_reported: Share};
    map: RainMap;
  };
  amritsar: {fog_nights: number; warned: number; nights: Night[]};
  cell_degrees: number;
  cells: [number, number, number, number][];
  airports: Airport[];
};

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

/* Times arrive as Indian local time, so they are read from the text and never converted. */
export const clock = (iso: string) => iso.slice(11, 16);
export const minuteOfDay = (iso: string) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
export const day = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
export const hourLabel = (hour: number) => `${String(hour % 24).padStart(2, '0')}:00`;
export const percent = (value: number) => `${Math.round(value)}%`;
export const stateName = (sender: string) => sender.replace(/-[A-Z]+$/, '').replaceAll('-', ' ');
export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Worded with spaces that never break across lines. */
export const duration = (minutes: number) => inWords(minutes).replaceAll(' ', '\u00a0');

function inWords(minutes: number) {
  if (minutes < 10) return `${minutes.toFixed(1)} min`;
  const whole = Math.round(minutes);
  if (whole < 60) return `${whole} min`;
  const rest = whole % 60;
  return rest ? `${Math.floor(whole / 60)} h ${rest} min` : `${whole / 60} h`;
}

export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** The half-hourly reports of dense fog in a night, and which of them an alert covered. */
export function fogIn({readings, alerts}: Night) {
  const foggy = readings.filter(([, metres]) => metres < 200).map(([hour]) => hour);
  const isWarned = (hour: number) => alerts.some(([from, to]) => from <= hour && hour <= to);
  return {foggy, isWarned, isMissed: foggy.length > 0 && !foggy.some(isWarned)};
}

/** Opens a packed grid: "a12bc3" is twelve 0s, one 1 and three 2s. */
export function unpack(packed: string) {
  const runs = [...packed.matchAll(/([a-h])(\d*)/g)].map(([, letter, count]) => [letter.charCodeAt(0) - 97, Number(count || 1)]);
  const cells = new Uint8Array(runs.reduce((sum, [, count]) => sum + count, 0));
  let at = 0;
  for (const [level, count] of runs) cells.fill(level, at, (at += count));
  return cells;
}
