import { useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Chart, useFrame } from './Chart';
import type { Tip } from './Chart';
import {
  KM_PER_DEGREE,
  LATE,
  NO_RELAY,
  OWN,
  clock,
  day,
  duration,
  kmBetween,
  numberOf,
  plural,
  stateName,
} from './data';
import type { Hit, Places, Results, Town, Warning } from './data';
import { TYPES } from './types';

const FIRST_SHOWN = 5;
const DAY_MS = 864e5;

const at = (iso: string) => Date.parse(`${iso.slice(0, 16)}Z`);
const isLate = (wait: Warning[6]) => typeof wait === 'number' && wait > LATE;
const markOf = (wait: Warning[6]) =>
  wait === NO_RELAY ? 'empty' : isLate(wait) ? 'is-late' : 'is-lamp';

function headline(total: number, none: number, late: number) {
  if (none) return `${none} of ${total} had no state relay on record`;
  if (late) return `${late} of ${total} took over an hour to be passed on`;
  return total === 1 ? 'One warning, and how it travelled' : `How its ${total} warnings travelled`;
}

/** Every warning for one town: when each was valid, how it travelled, and what was measured. */
export function PlaceLog({ data, places, town }: { data: Results; places: Places; town: Town }) {
  const [isLong, setIsLong] = useState(false);
  const hits = [...town[5]].reverse();
  const warnings = town[5].map((hit) => places.warnings[numberOf(hit)]);
  const late = warnings.filter((warning) => isLate(warning[6])).length;
  const none = warnings.filter((warning) => warning[6] === NO_RELAY).length;
  return (
    <VStack as="section" className="page part">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {headline(hits.length, none, late)}
        </Heading>
        <VStack gap={3}>
          <Text as="p" display="block" color="secondary">
            Each bar is one warning for {town[0]}, drawn over the hours it was valid. Further down
            is what instruments recorded. That is not a verdict: many warnings say “isolated
            places”, so the event may have missed {town[0]}.
          </Text>
          <VStack className="night-key">
            <Text>
              <svg width="26" height="10" aria-hidden="true">
                <rect width="26" height="10" className="is-lamp" />
              </svg>
              Sent by the state, or passed on within an hour
            </Text>
            {late > 0 && (
              <Text>
                <svg width="26" height="10" aria-hidden="true">
                  <rect width="26" height="10" className="is-late" />
                </svg>
                Passed on after an hour
              </Text>
            )}
            {none > 0 && (
              <Text>
                <svg width="26" height="10" aria-hidden="true">
                  <rect x="1" y="1" width="24" height="8" className="empty" />
                </svg>
                No relay on record
              </Text>
            )}
          </VStack>
        </VStack>
      </VStack>
      <Calendar
        from={at(places.from)}
        newest={at(data.newest)}
        warnings={warnings}
        name={town[0]}
      />
      <VStack as="ol" className="log">
        {hits.slice(0, isLong ? undefined : FIRST_SHOWN).map((hit) => (
          <Entry key={numberOf(hit)} data={data} places={places} town={town} hit={hit} />
        ))}
      </VStack>
      {hits.length > FIRST_SHOWN && (
        <VStack className="orbit-next">
          <Button
            variant="secondary"
            label={isLong ? 'Show only the latest' : `Show all ${hits.length} warnings`}
            onClick={() => setIsLong((value) => !value)}
          />
        </VStack>
      )}
    </VStack>
  );
}

const BAR = 9;
const GAP = 4;
const HEAD = 34;

/** Puts each warning in the first lane that is free, so that bars never cover one another. */
function lanesOf(warnings: Warning[]) {
  const ends: number[] = [];
  const bars = warnings.map((warning) => {
    const free = ends.findIndex((end) => end <= at(warning[1]));
    const lane = free < 0 ? ends.length : free;
    ends[lane] = at(warning[2]);
    return { warning, lane };
  });
  return { bars, high: Math.max(ends.length * (BAR + GAP) + 14, HEAD) };
}

function Calendar({
  from,
  newest,
  warnings,
  name,
}: {
  from: number;
  newest: number;
  warnings: Warning[];
  name: string;
}) {
  const frame = useFrame();
  const [tip, setTip] = useState<Tip | null>(null);
  const to = Math.max(newest, ...warnings.map((warning) => at(warning[2])));
  const left = frame.width < 600 ? 76 : 128;
  const x = (time: number) => left + ((time - from) / (to - from)) * (frame.width - left - 2);

  const bands = [...new Set(warnings.flatMap((warning) => warning[3]))].map((type) => ({
    type,
    ...lanesOf(warnings.filter((warning) => warning[3].includes(type))),
  }));
  const topOf = (index: number) =>
    HEAD + bands.slice(0, index).reduce((sum, band) => sum + band.high, 0);
  const floor = topOf(bands.length);
  const days = Math.floor((to - from) / DAY_MS) + 1;
  const step = Math.max(Math.ceil((days * 66) / Math.max(frame.width - left, 1)), 1);
  const marks = Array.from({ length: days }, (_, index) => from + index * DAY_MS).filter(
    (_, index) => index % step === 0,
  );
  return (
    <Chart
      frame={frame}
      height={floor + 4}
      tip={tip}
      onLeave={() => setTip(null)}
      label={`When each of the ${plural(warnings.length, 'warning')} for ${name} was valid, by type`}
    >
      {marks.map((time) => (
        <g key={time}>
          <line x1={x(time)} x2={x(time)} y1={26} y2={floor} className="grid" />
          {x(time) < frame.width - 44 && (
            <text x={x(time)} y={16}>
              {day(new Date(time).toISOString())}
            </text>
          )}
        </g>
      ))}
      {bands.map(({ type, bars }, index) => (
        <g key={type}>
          <line x1={0} x2={frame.width} y1={topOf(index)} y2={topOf(index)} className="grid" />
          <text x={0} y={topOf(index) + 22} className="strong">
            {TYPES[type].name}
          </text>
          {bars.map(({ warning: [issued, opens, closes, , event, , wait], lane }, order) => {
            const [start, end] = [x(Math.max(at(opens), from)), x(at(closes))];
            const y = topOf(index) + 8 + lane * (BAR + GAP);
            const show = () =>
              setTip({
                x: (start + end) / 2,
                y: y + BAR / 2,
                title: event,
                lines: [
                  `Issued ${day(issued)}, ${clock(issued)}`,
                  `Valid until ${day(closes)}, ${clock(closes)}`,
                ],
              });
            return (
              <rect
                key={order}
                x={start}
                y={y}
                width={Math.max(end - start, 3)}
                height={BAR}
                className={markOf(wait)}
                onPointerEnter={show}
                onPointerLeave={() => setTip(null)}
              />
            );
          })}
        </g>
      ))}
    </Chart>
  );
}

function Entry({
  data,
  places,
  town,
  hit,
}: {
  data: Results;
  places: Places;
  town: Town;
  hit: Hit;
}) {
  const warning = places.warnings[numberOf(hit)];
  const [issued, opens, closes, , event, , wait, , shape, text, language] = warning;
  return (
    <li className="log-row">
      <Stamp rings={places.shapes[shape]} town={town} />
      <VStack className="log-words">
        <Heading level={3} className="log-event">
          {event}
        </Heading>
        <Text as="p" display="block" size="sm" color="secondary">
          Issued {day(issued)} at {clock(issued)}. Valid {day(opens)}, {clock(opens)} to{' '}
          {day(closes)}, {clock(closes)}.
        </Text>
        <p className="log-text" lang={language}>
          {text}
        </p>
      </VStack>
      <VStack className="log-facts">
        <p className={markOf(wait) === 'is-lamp' ? '' : 'late-words'}>{travelled(warning)}</p>
        {readings(data, warning, town, typeof hit === 'number' ? null : hit[1]).map((line) => (
          <p key={line}>{line}</p>
        ))}
      </VStack>
    </li>
  );
}

function travelled([, , , , , sender, wait]: Warning) {
  if (typeof wait === 'number') return `Passed on by ${stateName(sender)} after ${duration(wait)}.`;
  if (wait === OWN) return `Sent by ${stateName(sender)} itself.`;
  return wait === NO_RELAY
    ? 'No state relay on record.'
    : 'Too recent to tell whether a state will pass it on.';
}

/** A report of 0 m means less than the smallest step, which is 50 m. */
const metres = (value: number) =>
  value === 0
    ? 'under 50 m'
    : value >= 9999
      ? '10 km'
      : value >= 1000
        ? `${(value / 1000).toFixed(1)} km`
        : `${value} m`;

function airportsOf(data: Results, town: Town, names: string[]) {
  if (names.length !== 1) return `${names.length} airports in the area`;
  const spot = data.airports.find(([name]) => name === names[0]);
  const km = spot ? Math.round(kmBetween(town, spot[1], spot[2])) : 0;
  return `${names[0]} airport${km ? ` (${km}\u00a0km away)` : ''}`;
}

/** What was recorded while the warning was valid: rain at the town itself, the rest inside the warned area. */
function readings(
  data: Results,
  [, , closes, types, , , , measured]: Warning,
  town: Town,
  rain: number | null,
) {
  const lines: string[] = [];
  if (rain !== null) {
    lines.push(
      rain < 0.1
        ? `The satellite saw no rain at ${town[0]}.`
        : `About ${rain < 10 ? rain : Math.round(rain)} mm of rain fell at ${town[0]}, by satellite.`,
    );
  }
  if (measured) {
    const [kind, value, airports] = measured;
    const where = airportsOf(data, town, airports);
    if (kind === 'sight') lines.push(`The lowest visibility at ${where} was ${metres(value)}.`);
    if (kind === 'cold')
      lines.push(`It fell to ${String(value).replace('-', '−')} °C at ${where}.`);
    if (kind === 'wind') lines.push(`The strongest wind at ${where} was ${value} km/h.`);
    if (kind === 'fires')
      lines.push(
        value
          ? `Satellites saw ${plural(value, 'fire')} in the area.`
          : 'Satellites saw no fire in the area.',
      );
    if (kind === 'thunder')
      lines.push(
        value ? 'An airport in the area heard thunder.' : 'No airport in the area heard thunder.',
      );
  }
  if (lines.length) return lines;
  if (at(closes) > at(data.newest)) return ['Still in force when last checked.'];
  return [
    types.includes('snow')
      ? 'There is no open record of avalanches to check it with.'
      : 'No reading to check it with.',
  ];
}

const STAMP = 120;
const INSET = 10;

/** The outline the warning was issued for, with the chosen town marked. */
function Stamp({ rings, town }: { rings: number[][]; town: Town }) {
  const lons = rings.flatMap((ring) => ring.filter((_, index) => index % 2 === 0));
  const lats = rings.flatMap((ring) => ring.filter((_, index) => index % 2));
  const [west, east, south, north] = [
    Math.min(...lons),
    Math.max(...lons),
    Math.min(...lats),
    Math.max(...lats),
  ];
  const squeeze = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const wide = Math.max((east - west) * squeeze, north - south);
  const scale = (STAMP - 2 * INSET) / wide;
  const x = (lon: number) => STAMP / 2 + (lon - (west + east) / 2) * squeeze * scale;
  const y = (lat: number) => STAMP / 2 - (lat - (south + north) / 2) * scale;
  const pathOf = (ring: number[]) => {
    const points = Array.from(
      { length: ring.length / 2 },
      (_, index) => `${x(ring[2 * index]).toFixed(1)} ${y(ring[2 * index + 1]).toFixed(1)}`,
    );
    return `M${points.join('L')}Z`;
  };
  const km = wide * KM_PER_DEGREE;
  const span = km < 100 ? Math.max(Math.round(km), 1) : Math.round(km / 10) * 10;
  return (
    <VStack className="stamp">
      <svg
        viewBox={`0 0 ${STAMP} ${STAMP}`}
        role="img"
        aria-label={`The warned area, about ${span} km across, with ${town[0]} marked`}
      >
        <path d={rings.map(pathOf).join('')} className="stamp-area" />
        <circle cx={x(town[3])} cy={y(town[4])} r={4.5} className="stamp-here" />
      </svg>
      <Text size="sm" color="secondary">
        {span} km across
      </Text>
    </VStack>
  );
}
