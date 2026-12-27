import type { MouseEvent } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Sky } from './Backdrop';
import { useFrame } from './Chart';
import { day, plural } from './data';
import type { Lamp, Results } from './data';
import { PLACE, TYPES, addressOf } from './types';

const HIGH = 76;
const MARGIN = 10;
/** Steps by the golden ratio, which spread lamps evenly however many there are. */
const SPREAD = 0.618034;
const MARKS = ['is-lamp', 'is-late', 'empty'];
const DAY_MS = 864e5;
const at = (iso: string) => Date.parse(`${iso.slice(0, 16)}Z`);

/** Every warning as a lamp, a row for each disaster type. Each row leads to that type's own dashboard. */
export function Board({ data, onOpen }: { data: Results; onOpen: (type: string) => void }) {
  const rows = Object.entries(data.board).sort(([, a], [, b]) => b.length - a.length);
  const starts = rows.map(([, lamps]) => at(lamps[0][0]));
  const from = Math.floor(Math.min(...starts) / DAY_MS) * DAY_MS;
  const to = at(data.newest);
  /** A plain click changes the page in place. A click meant for a new tab is left to the browser. */
  const follow = (event: MouseEvent, type: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    onOpen(type);
  };
  return (
    <VStack as="header" className="scene">
      <Sky of="all" force={0} />
      <VStack className="page board">
        <VStack className="two-up">
          <Heading level={1} className="title">
            Do India’s disaster warnings arrive in time?
          </Heading>
          <VStack gap={4}>
            <Text as="p" display="block" className="lede">
              {data.warnings} official warnings of {rows.length} kinds since {day(data.from)}. Each
              lamp is one of them. Open a row for its own dashboard, or{' '}
              <a
                href={addressOf(PLACE)}
                className="inline-link"
                onClick={(event) => follow(event, PLACE)}
              >
                find your own place
              </a>
              .
            </Text>
            <VStack className="night-key">
              <Text>
                <svg width="18" height="18" aria-hidden="true">
                  <circle cx="9" cy="9" r="4" className="is-late" />
                </svg>
                Passed on after an hour
              </Text>
              <Text>
                <svg width="18" height="18" aria-hidden="true">
                  <circle cx="9" cy="9" r="4" className="empty" />
                </svg>
                No relay on record
              </Text>
            </VStack>
          </VStack>
        </VStack>
        <VStack as="ul" className="board-rows">
          {rows.map(([type, lamps]) => (
            <li key={type}>
              <a
                href={addressOf(type)}
                className="board-row"
                onClick={(event) => follow(event, type)}
              >
                <span className="board-name">{TYPES[type].name}</span>
                <Row lamps={lamps} from={from} to={to} />
                <span className="board-note">
                  <strong>{plural(data.types[type].warnings, 'warning')}</strong>
                  {TYPES[type].check}
                </span>
              </a>
            </li>
          ))}
        </VStack>
        <Days from={from} to={to} />
        <Text as="p" display="block" color="secondary" className="aside">
          None so far of{' '}
          {data.waiting
            .map((type) => TYPES[type].one)
            .join(', ')
            .replace(/, ([^,]*)$/, ' or $1')}
          . Each gets its own tab when its first warning arrives. A warning that names two dangers
          is in both rows.
        </Text>
      </VStack>
    </VStack>
  );
}

function Row({ lamps, from, to }: { lamps: Lamp[]; from: number; to: number }) {
  const frame = useFrame();
  const x = (iso: string) => MARGIN + ((at(iso) - from) / (to - from)) * (frame.width - 2 * MARGIN);
  const isSmall = frame.width < 500;
  return (
    <VStack ref={frame.ref} className="board-lamps" style={{ minHeight: HIGH }}>
      {frame.width > 0 && (
        <svg width={frame.width} height={HIGH} aria-hidden="true">
          <line x1={0} x2={frame.width} y1={HIGH / 2} y2={HIGH / 2} className="grid" />
          {lamps.map(([issued, fate], index) => {
            const place = { cx: x(issued), cy: 12 + ((index * SPREAD) % 1) * (HIGH - 24) };
            return (
              <g key={index}>
                {fate < 2 && (
                  <circle
                    {...place}
                    r={isSmall ? 8 : 12}
                    fill={`url(#glow-${fate ? 'late' : 'lamp'})`}
                  />
                )}
                <circle {...place} r={isSmall ? 2.2 : 3} className={MARKS[fate]} />
              </g>
            );
          })}
        </svg>
      )}
    </VStack>
  );
}

function Days({ from, to }: { from: number; to: number }) {
  const frame = useFrame();
  const count = Math.floor((to - from) / DAY_MS) + 1;
  const step = Math.ceil((count * 74) / Math.max(frame.width, 1));
  return (
    <VStack className="board-days">
      <span />
      <VStack ref={frame.ref} className="chart" style={{ minHeight: 22 }}>
        {frame.width > 0 && (
          <svg width={frame.width} height={22} aria-hidden="true">
            {Array.from({ length: count }, (_, index) => index)
              .filter(
                (index) =>
                  index % step === 0 &&
                  from + index * DAY_MS < to - (50 / frame.width) * (to - from),
              )
              .map((index) => (
                <text
                  key={index}
                  x={MARGIN + ((index * DAY_MS) / (to - from)) * (frame.width - 2 * MARGIN)}
                  y={16}
                >
                  {day(new Date(from + index * DAY_MS).toISOString())}
                </text>
              ))}
          </svg>
        )}
      </VStack>
    </VStack>
  );
}
