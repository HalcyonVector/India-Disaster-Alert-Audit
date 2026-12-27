import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Sky } from './Backdrop';
import { useFrame } from './Chart';
import { Score } from './Fog';
import { More } from './More';
import { day, plural } from './data';
import type { Results, WindAirport } from './data';

const HIGH = 250;
const FLOOR = HIGH - 30;
const FASTEST = 70;
const STRONG = 40;
/** Airports close at night, so the line breaks where this many hours pass without a report. */
const GAP_HOURS = 3;
const dateAt = (from: string, hours: number) =>
  day(new Date(Date.parse(`${from}Z`) + hours * 36e5).toISOString());

/** Wind at the island airports as a sea, against the speed the alerts spoke of. */
export function Wind({ data }: { data: Results }) {
  const { wind } = data;
  const fastest = Math.max(
    FASTEST,
    ...wind.airports.flatMap(({ reports }) => reports.map((report) => report[1] + 8)),
  );
  return (
    <VStack as="header" className="wind scene">
      <Sky of="wind" />
      <VStack className="page two-up">
        <Heading level={1} className="title">
          {wind.warned_kmh && wind.strongest_kmh !== null
            ? `Warned of ${wind.warned_kmh} km/h, measured ${wind.strongest_kmh}`
            : 'How strong was the wind?'}
        </Heading>
        <Text as="p" display="block" className="lede">
          Cyclone and squall warnings for the islands spoke of gusts at sea. The only open readings
          are from airports on land, so this does not show the sea was calm.
        </Text>
      </VStack>
      <VStack className="page wind-rows">
        {wind.airports.map((airport) => (
          <Island
            key={airport.name}
            airport={airport}
            from={wind.from}
            fastest={fastest}
            warned={wind.warned_kmh}
          />
        ))}
        <VStack className="night-key">
          <Text>
            <svg width="26" height="16" aria-hidden="true">
              <rect width="26" height="16" className="swell" />
            </svg>
            Wind reported, with gaps when the airport is closed
          </Text>
          <Text>
            <svg width="26" height="16" aria-hidden="true">
              <rect width="26" height="16" className="gale" />
            </svg>
            Wind and gusts the alerts spoke of
          </Text>
          <Text>
            <svg width="26" height="16" aria-hidden="true">
              <rect width="26" height="16" className="is-lamp" />
            </svg>
            Alert in force
          </Text>
        </VStack>
        <More
          title="Read the last ten days as a table"
          columns={['Airport', 'Day', { name: 'Strongest', isNumber: true }]}
          rows={wind.airports.flatMap(({ name, reports }) => {
            const days = new Map<number, number>();
            for (const [hours, speed] of reports)
              days.set(
                Math.floor(hours / 24),
                Math.max(days.get(Math.floor(hours / 24)) ?? 0, speed),
              );
            return [...days]
              .slice(-10)
              .reverse()
              .map(([index, speed]) => [name, dateAt(wind.from, index * 24), `${speed} km/h`]);
          })}
        />
      </VStack>
    </VStack>
  );
}

type IslandProps = { airport: WindAirport; from: string; fastest: number; warned: number | null };

function Island({ airport: { name, reports, alerts }, from, fastest, warned }: IslandProps) {
  const frame = useFrame();
  const span = Math.ceil(Math.max(...reports.map((report) => report[0])) / 24) * 24;
  const x = (hours: number) => (hours / span) * frame.width;
  const y = (speed: number) => FLOOR - (speed / fastest) * (FLOOR - 12);
  const runs: [number, number][][] = [];
  reports.forEach((report, index) => {
    if (!index || report[0] - reports[index - 1][0] > GAP_HOURS) runs.push([]);
    runs.at(-1)!.push(report);
  });
  const line = (run: [number, number][]) =>
    run.map(([hours, speed]) => `${x(hours).toFixed(1)} ${y(speed).toFixed(1)}`).join('L');
  const top = reports.reduce((a, b) => (b[1] > a[1] ? b : a));
  const step = Math.ceil(span / 24 / Math.max(Math.floor(frame.width / 90), 1));
  return (
    <VStack gap={2}>
      <Heading level={2} className="state-name">
        {name}
      </Heading>
      <VStack ref={frame.ref}>
        {frame.width > 0 && (
          <svg
            width={frame.width}
            height={HIGH}
            className="plot"
            role="img"
            aria-label={`Wind at ${name}: the strongest was ${top[1]} km/h on ${dateAt(from, top[0])}, with ${plural(alerts.length, 'alert')}`}
          >
            {warned && (
              <rect
                x={0}
                width={frame.width}
                y={y(warned)}
                height={y(STRONG) - y(warned)}
                className="gale"
              />
            )}
            {warned && (
              <text x={10} y={y(warned) + 20} className="strong">
                Warned: {STRONG} to {warned} km/h
              </text>
            )}
            {alerts.map(([opens, closes], index) => (
              <g key={index}>
                <rect
                  x={x(opens)}
                  y={2}
                  width={Math.max(x(closes) - x(opens), 4)}
                  height={6}
                  className="is-lamp"
                />
                <rect
                  x={x(opens)}
                  y={8}
                  width={Math.max(x(closes) - x(opens), 4)}
                  height={FLOOR - 8}
                  className="is-lamp"
                  opacity="0.07"
                />
              </g>
            ))}
            <path
              d={runs.map((run) => `M${x(run[0][0])} ${FLOOR}L${line(run)}V${FLOOR}Z`).join('')}
              className="swell"
            />
            <path d={runs.map((run) => `M${line(run)}`).join('')} className="crest" />
            <text
              x={Math.min(Math.max(x(top[0]), 30), frame.width - 34)}
              y={y(top[1]) - 8}
              textAnchor="middle"
              className="strong named"
            >
              {top[1]} km/h
            </text>
            {Array.from({ length: span / 24 }, (_, index) => index)
              .filter((index) => index % step === 0)
              .map((index) => (
                <text key={index} x={x(index * 24)} y={HIGH - 6}>
                  {dateAt(from, index * 24)}
                </text>
              ))}
          </svg>
        )}
      </VStack>
    </VStack>
  );
}

export function WindNotes({ data }: { data: Results }) {
  const { wind } = data;
  if (wind.result) {
    return (
      <VStack as="section" className="page part">
        <Score name="Wind" what={`wind reached ${STRONG} km/h`} score={wind.result} />
      </VStack>
    );
  }
  return (
    <VStack as="section" className="page part">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {plural(wind.alerts, 'warning')} so far, too few to judge
        </Heading>
        <Text as="p" display="block" color="secondary">
          {wind.compared} of them covered an airport with readings. A verdict needs {wind.needed}.
          Wind inside thunderstorm warnings is on the Thunder tab.
        </Text>
      </VStack>
    </VStack>
  );
}
