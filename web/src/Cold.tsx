import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Sky } from './Backdrop';
import { useFrame } from './Chart';
import { Score } from './Fog';
import { More } from './More';
import { day, plural } from './data';
import type { ColdAirport, Results } from './data';

const HIGH = 250;
const EDGE = { top: 26, bottom: 26 };

/** Each airport's days as bars from coldest to warmest, on one shared scale, over the days a cold alert covered. */
export function Cold({ data }: { data: Results }) {
  const { cold } = data;
  const all = cold.airports.flatMap((airport) =>
    airport.days.flatMap(([, low, high]) => [low, high]),
  );
  const [least, most] = [Math.floor(Math.min(...all) / 5) * 5, Math.ceil(Math.max(...all) / 5) * 5];
  return (
    <VStack as="header" className="cold scene">
      <Sky of="cold" />
      <VStack className="page two-up">
        <Heading level={1} className="title">
          Was it colder than usual?
        </Heading>
        <Text as="p" display="block" className="lede">
          In {cold.colder} of the {cold.compared} alerts an airport could check, yes.
          {!cold.result && ` That is too few to judge: ${cold.needed} are needed.`}
        </Text>
      </VStack>
      <VStack className="page cold-rows">
        {cold.airports.map((airport) => (
          <Airport key={airport.name} airport={airport} least={least} most={most} />
        ))}
      </VStack>
      <VStack className="page" gap={4}>
        <VStack className="night-key">
          <Text>
            <svg width="14" height="22" aria-hidden="true">
              <rect x="3" width="7" height="22" rx="3.5" className="range" />
            </svg>
            Coldest to warmest in a day
          </Text>
          <Text>
            <svg width="14" height="22" aria-hidden="true">
              <rect x="3" width="7" height="22" rx="3.5" className="range is-chill" />
            </svg>
            Day that touched the cold wave mark
          </Text>
          <Text>
            <svg width="26" height="22" aria-hidden="true">
              <rect width="26" height="22" className="chill" />
            </svg>
            Cold or frost alert in force
          </Text>
        </VStack>
        <More
          title="Read the last week as a table"
          columns={[
            'Airport',
            'Day',
            { name: 'Coldest', isNumber: true },
            { name: 'Warmest', isNumber: true },
          ]}
          rows={cold.airports.flatMap((airport) =>
            airport.days
              .slice(-7)
              .reverse()
              .map(([date, low, high]) => [airport.name, day(date), `${low} °C`, `${high} °C`]),
          )}
        />
      </VStack>
    </VStack>
  );
}

function Airport({
  airport: { name, mark, days, alerts },
  least,
  most,
}: {
  airport: ColdAirport;
  least: number;
  most: number;
}) {
  const frame = useFrame();
  const left = 44;
  const step = (frame.width - left) / days.length;
  const y = (degrees: number) =>
    EDGE.top + ((most - degrees) / (most - least)) * (HIGH - EDGE.top - EDGE.bottom);
  const isWarned = (date: string) =>
    alerts.some(([from, to]) => from.slice(0, 10) <= date && date <= to.slice(0, 10));
  const lowest = days.reduce((a, b) => (b[1] < a[1] ? b : a));
  const half = Math.min(step * 0.3, 5);
  return (
    <VStack gap={2}>
      <VStack className="place">
        <Heading level={2} className="state-name">
          {name}
        </Heading>
        <Text color="secondary">
          Coldest {lowest[1].toLocaleString('en', { signDisplay: 'negative' }).replace('-', '−')}{' '}
          °C, on {day(lowest[0])}
        </Text>
      </VStack>
      <VStack ref={frame.ref}>
        {frame.width > 0 && (
          <svg
            width={frame.width}
            height={HIGH}
            className="plot"
            role="img"
            aria-label={`${name}: coldest ${lowest[1]} °C on ${day(lowest[0])}, with ${plural(alerts.length, 'alert')}`}
          >
            {days.map(
              ([date], index) =>
                isWarned(date) && (
                  <rect
                    key={date}
                    x={left + index * step}
                    y={0}
                    width={step + 0.5}
                    height={HIGH - EDGE.bottom}
                    className="chill"
                  />
                ),
            )}
            <line x1={left} x2={frame.width} y1={y(mark)} y2={y(mark)} className="reference" />
            <text x={left - 8} y={y(mark) + 5} textAnchor="end" className="strong">
              {mark} °C
            </text>
            {days.map(([date, low, high], index) => (
              <rect
                key={date}
                x={left + (index + 0.5) * step - half}
                y={y(high)}
                width={2 * half}
                height={Math.max(y(low) - y(high), 4)}
                rx={half}
                className={low <= mark ? 'range is-chill' : 'range'}
              />
            ))}
            <text x={left} y={HIGH - 5}>
              {day(days[0][0])}
            </text>
            <text x={frame.width} y={HIGH - 5} textAnchor="end">
              {day(days.at(-1)![0])}
            </text>
          </svg>
        )}
      </VStack>
    </VStack>
  );
}

export function ColdNotes({ data }: { data: Results }) {
  const { cold } = data;
  return (
    <VStack as="section" className="page part">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {cold.reached_mark} of {cold.compared} touched the official cold wave mark
        </Heading>
        <Text as="p" display="block" color="secondary">
          India’s weather department calls it a cold wave at 4 °C in the plains and 0 °C in the
          hills, whatever is usual there. Its other rules need 30 years of records, which this
          project does not have.
        </Text>
      </VStack>
      {cold.result && <Score name="Cold" what="it was colder than usual" score={cold.result} />}
      <VStack className="asides">
        <Text as="p" display="block" color="secondary">
          Usual means the middle value for the same hours on other days since {day(data.from)}.
          December keeps getting colder, so later alerts pass more easily.
        </Text>
        <Text as="p" display="block" color="secondary">
          Airports lie in plains and valleys. Many cold alerts are for mountain districts, where
          none can check them.
        </Text>
      </VStack>
    </VStack>
  );
}
