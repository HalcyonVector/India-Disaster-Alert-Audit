import { useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Selector } from '@astryxdesign/core/Selector';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Chart, useFrame } from './Chart';
import type { Tip } from './Chart';
import { More } from './More';
import { clock, day, duration, hourLabel, median, minuteOfDay, percent, stateName } from './data';
import type { Results } from './data';
import { inAddress } from './types';

const TICKS: [number, string][] = [
  [1, '1 min'],
  [5, '5 min'],
  [15, '15 min'],
  [60, '1 hour'],
  [240, '4 hours'],
  [1440, '1 day'],
];
const ALL = 'All states';
const LATE = 60;
const FEW = 20;
const EDGE = { left: 66, right: 14, top: 22, bottom: 34 };
/** How close the pointer must be to a lamp, in pixels. */
const REACH = 28;

const stateInAddress = (states: string[]) => {
  const wanted = inAddress('state');
  return wanted && states.includes(wanted) ? wanted : ALL;
};

export function Relays({ data }: { data: Results }) {
  const { states, points } = data.relays;
  const [state, setState] = useState(() => stateInAddress(states));
  const shown = state === ALL ? points : points.filter((point) => states[point[3]] === state);
  const late = shown.filter((point) => point[1] > LATE).length;
  const counts = states
    .map((name, index) => ({ name, count: points.filter((point) => point[3] === index).length }))
    .sort((a, b) => b.count - a.count);

  const choose = (next: string | null) => {
    if (!next) return;
    const address = new URL(window.location.href);
    if (next === ALL) address.searchParams.delete('state');
    else address.searchParams.set('state', next);
    window.history.replaceState(null, '', address);
    setState(next);
  };

  return (
    <VStack as="section" id="relays" className="page relays" gap={6}>
      <VStack className="two-up">
        <Heading level={2} className="headline">
          Half of the relays came within {duration(median(shown.map((point) => point[1])))}.{' '}
          {late ? (
            <span className="late-words">
              {late} of {shown.length} took over an hour.
            </span>
          ) : (
            `None of the ${shown.length} took over an hour.`
          )}
        </Heading>
        <VStack gap={4}>
          <Text as="p" display="block" color="secondary">
            A forecast agency issues the warning and the state passes it on. Each lamp is one of{' '}
            {points.length} warnings that were passed on, placed by the hour it was issued and the
            time it then waited.
          </Text>
          <Selector
            label="State"
            width={250}
            value={state}
            onChange={choose}
            options={[
              { value: ALL, label: ALL },
              ...counts.map(({ name, count }) => ({ value: name, label: `${name} (${count})` })),
            ]}
          />
          {shown.length < FEW && (
            <Text size="sm" color="secondary">
              Only {shown.length} so far, too few to compare {state} with other states.
            </Text>
          )}
        </VStack>
      </VStack>
      <Lamps key={state} data={data} state={state} />
      <More
        title="Read the 20 slowest as a table"
        columns={['State', 'Warning', 'Issued', 'Passed on', { name: 'Delay', isNumber: true }]}
        rows={data.slowest.map((item) => [
          stateName(item.state),
          item.event,
          `${day(item.issued)}, ${clock(item.issued)}`,
          `${day(item.relayed)}, ${clock(item.relayed)}`,
          duration(item.minutes),
        ])}
      />
    </VStack>
  );
}

function Lamps({ data, state }: { data: Results; state: string }) {
  const { states, events, points } = data.relays;
  const frame = useFrame();
  const [current, setCurrent] = useState<number | null>(null);
  const isNarrow = frame.width < 600;
  const height = isNarrow ? 440 : 580;
  const floor = height - EDGE.bottom;
  const x = (minute: number) =>
    EDGE.left + (minute / 1440) * (frame.width - EDGE.left - EDGE.right);
  const y = (minutes: number) =>
    floor -
    10 -
    Math.min(Math.log(Math.max(minutes, 1)) / Math.log(1440), 1) * (floor - 10 - EDGE.top);

  const lamps = points.map(([issued, minutes, lost, stateIndex, eventIndex]) => ({
    x: x(minuteOfDay(issued)),
    y: y(minutes),
    isOn: state === ALL || states[stateIndex] === state,
    isLate: minutes > LATE,
    minutes,
    state: states[stateIndex],
    lines: [
      `${states[stateIndex]}, ${events[eventIndex].toLowerCase()}`,
      `Issued ${day(issued)}, ${clock(issued)}`,
      ...(lost ? [`${percent(lost)} of its valid time had gone`] : []),
    ],
  }));
  // Dimmed lamps go underneath and slow ones on top.
  const drawn = [...lamps].sort((a, b) => Number(a.isOn) - Number(b.isOn) || a.minutes - b.minutes);
  const active = lamps.filter((lamp) => lamp.isOn).sort((a, b) => a.x - b.x);
  const longest = active.reduce((worst, lamp) => (lamp.minutes > worst.minutes ? lamp : worst));
  const isFlipped = longest.x > frame.width * 0.55;
  const picked = current === null ? null : active[current];
  const tip: Tip | null = picked && {
    x: picked.x,
    y: picked.y,
    title: `Waited ${duration(picked.minutes)}`,
    lines: picked.lines,
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const [px, py] = [event.clientX - bounds.left, event.clientY - bounds.top];
    let best: number | null = null;
    let nearest = REACH ** 2;
    active.forEach((lamp, index) => {
      const distance = (lamp.x - px) ** 2 + (lamp.y - py) ** 2;
      if (distance < nearest) [nearest, best] = [distance, index];
    });
    setCurrent(best);
  };
  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    setCurrent(((current ?? (step > 0 ? -1 : 0)) + step + active.length) % active.length);
  };

  return (
    <Chart
      frame={frame}
      height={height}
      label={`${active.length} warnings by hour issued and delay. Use the left and right arrow keys to read them one by one.`}
      tip={tip}
      onLeave={() => setCurrent(null)}
      svgProps={{ onPointerMove, onKeyDown, tabIndex: 0 }}
    >
      <defs>
        {/* The sky over the day: night, sunrise near 07:00, and sunset near 17:30 in northern India in December. */}
        <linearGradient id="sky">
          {[
            [0, 0],
            [0.24, 0.05],
            [0.31, 0.75],
            [0.5, 1],
            [0.69, 0.8],
            [0.77, 0.08],
            [1, 0],
          ].map(([at, opacity]) => (
            <stop key={at} offset={at} className="sky-stop" stopOpacity={opacity} />
          ))}
        </linearGradient>
        <linearGradient id="sky-fall" x2="0" y2="1">
          <stop offset="0" stopColor="white" stopOpacity="0.15" />
          <stop offset="1" stopColor="white" stopOpacity="0.95" />
        </linearGradient>
        <mask id="sky-mask">
          <rect
            x={EDGE.left}
            y={0}
            width={Math.max(frame.width - EDGE.left - EDGE.right, 0)}
            height={floor}
            fill="url(#sky-fall)"
          />
        </mask>
      </defs>
      <rect
        x={EDGE.left}
        y={0}
        width={Math.max(frame.width - EDGE.left - EDGE.right, 0)}
        height={floor}
        fill="url(#sky)"
        mask="url(#sky-mask)"
      />
      {TICKS.map(([minutes, label]) => (
        <g key={label}>
          <line
            x1={EDGE.left}
            x2={frame.width - EDGE.right}
            y1={y(minutes)}
            y2={y(minutes)}
            className={minutes === LATE ? 'reference' : 'grid'}
          />
          <text
            x={EDGE.left - 12}
            y={y(minutes) + 5}
            textAnchor="end"
            className={minutes === LATE ? 'strong' : ''}
          >
            {label}
          </text>
        </g>
      ))}
      {(isNarrow ? [0, 6, 12, 18, 24] : [0, 3, 6, 9, 12, 15, 18, 21, 24]).map((hour) => (
        <text
          key={hour}
          x={x(hour * 60)}
          y={height - 10}
          textAnchor={hour === 24 ? 'end' : hour === 0 ? 'start' : 'middle'}
        >
          {hourLabel(hour)}
        </text>
      ))}
      {drawn.map((lamp, index) => (
        <g key={index} className={lamp.isOn ? '' : 'dimmed'}>
          <circle
            cx={lamp.x}
            cy={lamp.y}
            r={lamp.isLate ? (isNarrow ? 19 : 28) : isNarrow ? 8 : 13}
            fill={`url(#glow-${lamp.isLate ? 'late' : 'lamp'})`}
          />
          <circle
            cx={lamp.x}
            cy={lamp.y}
            r={lamp.isLate ? (isNarrow ? 3.6 : 4.6) : isNarrow ? 2 : 2.8}
            className={lamp.isLate ? 'is-late' : 'is-lamp'}
          />
        </g>
      ))}
      {longest.minutes > LATE && (
        <text
          x={longest.x + (isFlipped ? -18 : 18)}
          y={longest.y + 5}
          textAnchor={isFlipped ? 'end' : 'start'}
          className="strong"
        >
          {duration(longest.minutes)}
          {isNarrow ? '' : `, ${longest.state}`}
        </text>
      )}
      {picked && <circle cx={picked.x} cy={picked.y} r={10} className="ring" />}
    </Chart>
  );
}
