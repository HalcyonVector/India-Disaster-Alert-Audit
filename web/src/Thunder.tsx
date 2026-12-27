import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Sky } from './Backdrop';
import { useFrame } from './Chart';
import { Score } from './Fog';
import { More } from './More';
import { clock, day, duration, percent } from './data';
import type { Bolt, Results } from './data';

const CLOUD = 12;
const MARKS: [number, string][] = [
  [60, '1 hour'],
  [180, '3 hours'],
  [720, '12 hours'],
  [1440, '24 hours'],
];
const LONGEST = 1620;
const fixed = (seed: number) => (Math.abs(Math.sin(seed * 127.1) * 43758.5453) % 1) - 0.5;

/** A forked line from the cloud down to the depth that stands for the alert's length. */
function bolt(x: number, depth: number, seed: number, pitch: number) {
  const steps = Math.max(Math.round(depth / 22), 3);
  let path = `M${x} ${CLOUD}`;
  for (let step = 1; step <= steps; step++) {
    const drift = step === steps ? 0 : fixed(seed * 31 + step) * Math.min(pitch * 0.95, 16);
    path += `L${(x + drift).toFixed(1)} ${(CLOUD + (depth * step) / steps).toFixed(1)}`;
  }
  return path;
}

const outcome = ([, , , rain, thunder]: Bolt) =>
  thunder ? 'heard' : rain ? 'rained' : rain === null && thunder === null ? 'unknown' : 'quiet';
const WORDS = {
  heard: 'Airport heard thunder',
  rained: 'Rain only',
  quiet: 'Neither',
  unknown: 'Not scored yet',
};

/** Every thunder alert as a bolt: as long as it was valid, and bright if the storm came. */
export function Storms({ data }: { data: Results }) {
  const frame = useFrame();
  const isNarrow = frame.width < 600;
  const bolts = isNarrow ? data.bolts.slice(-40) : data.bolts;
  const height = isNarrow ? 320 : 420;
  const pitch = (frame.width - 20) / bolts.length;
  const depth = (minutes: number) =>
    Math.sqrt(Math.min(minutes, LONGEST) / LONGEST) * (height - CLOUD - 34);
  const short = data.bolts.filter((item) => item[1] <= 180).length;
  return (
    <VStack as="header" className="storms scene">
      <Sky of="thunder" />
      <VStack className="page storms-words">
        <Heading level={1} className="title">
          Did the storm come?
        </Heading>
        <Text as="p" display="block" className="lede">
          {short} of {data.bolts.length} thunder warnings last three hours or less, so every minute
          of delay counts. Each bolt is one of them, as long as it was valid.
        </Text>
      </VStack>
      <VStack className="page" gap={4}>
        <VStack ref={frame.ref}>
          {frame.width > 0 && (
            <svg
              width={frame.width}
              height={height}
              className="plot"
              role="img"
              aria-label={`${bolts.length} thunder alerts in order of issue, drawn by length and by what followed`}
            >
              <defs>
                <filter id="charge" x="-200%" width="500%" y="-5%" height="110%">
                  <feGaussianBlur stdDeviation="5" />
                </filter>
              </defs>
              <line x1={0} x2={frame.width} y1={CLOUD} y2={CLOUD} className="grid" />
              {MARKS.map(([minutes, label]) => (
                <line
                  key={label}
                  x1={0}
                  x2={frame.width}
                  y1={CLOUD + depth(minutes)}
                  y2={CLOUD + depth(minutes)}
                  className="grid"
                />
              ))}
              {bolts.map((item, index) => {
                const path = bolt(10 + (index + 0.5) * pitch, depth(item[1]), index + 1, pitch);
                const kind = outcome(item);
                return (
                  <g key={index}>
                    {(kind === 'heard' || kind === 'rained') && (
                      <path d={path} className={`bolt-glow is-${kind}`} filter="url(#charge)" />
                    )}
                    <path d={path} className={`bolt is-${kind}`} />
                  </g>
                );
              })}
              {MARKS.map(([minutes, label]) => (
                <text
                  key={label}
                  x={frame.width}
                  y={CLOUD + depth(minutes) + 17}
                  textAnchor="end"
                  className="named"
                >
                  {label}
                </text>
              ))}
              <text x={0} y={height - 4}>
                {day(bolts[0][0])}
              </text>
              <text x={frame.width} y={height - 4} textAnchor="end">
                {day(bolts.at(-1)![0])}
              </text>
            </svg>
          )}
        </VStack>
        <VStack className="night-key">
          {(Object.keys(WORDS) as (keyof typeof WORDS)[]).map((kind) => (
            <Text key={kind}>
              <svg width="26" height="20" aria-hidden="true">
                <path d="M3 2L15 8L9 11L22 18" className={`bolt is-${kind}`} />
              </svg>
              {WORDS[kind]}
            </Text>
          ))}
          {isNarrow && <Text color="secondary">Latest {bolts.length} shown</Text>}
        </VStack>
        <More
          title="Read the latest 30 as a table"
          columns={['Issued', 'State', 'Valid for', 'Passed on after', 'What followed']}
          rows={data.bolts
            .slice(-30)
            .reverse()
            .map((item) => [
              `${day(item[0])}, ${clock(item[0])}`,
              item[5],
              duration(item[1]),
              item[2] === null ? 'No relay' : duration(item[2]),
              WORDS[outcome(item)],
            ])}
        />
      </VStack>
    </VStack>
  );
}

export function ThunderScores({ data }: { data: Results }) {
  const { thunder } = data.rain;
  const [heard, wet] = [thunder.thunder_at_airport, thunder['rain_over_2.5mm']];
  return (
    <VStack as="section" className="page part">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {wet && wet.gap_interval[0] > 0
            ? 'Storms follow these warnings far more often than luck'
            : 'Too close to luck to call'}
        </Heading>
        <Text as="p" display="block" color="secondary">
          Rain is checked by satellite over the whole warned area. Thunder can only be checked at
          airports, because no free lightning record for India was found, and it carries only a few
          kilometres.
        </Text>
      </VStack>
      {wet && <Score name="Thunder" what="rain was seen in the area" score={wet} />}
      {heard && <Score name="Thunder" what="an airport heard thunder" score={heard} />}
      <Text as="p" display="block" color="secondary" className="aside">
        In {percent(thunder.already_raining.percent)} of them it had already rained in the area just
        before the warning was issued.
      </Text>
    </VStack>
  );
}
