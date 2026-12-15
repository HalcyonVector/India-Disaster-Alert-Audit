import {useState} from 'react';
import type {KeyboardEvent, PointerEvent} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {Selector} from '@astryxdesign/core/Selector';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {Chart, Legend, useFrame} from './Chart';
import type {Tip} from './Chart';
import {More} from './More';
import {clock, day, duration, hourLabel, median, minuteOfDay, percent} from './data';
import type {Results} from './data';

const TICKS: [number, string][] = [[1, '1 min'], [5, '5 min'], [15, '15 min'], [60, '1 hour'], [240, '4 hours'], [1440, '1 day']];
const ALL = 'All states';
const LATE = 60;
const FEW = 20;
const EDGE = {left: 60, right: 14, top: 12, bottom: 48};
/** How close the pointer must be to a dot, in pixels. */
const REACH = 28;

const stateInAddress = (states: string[]) => {
  const wanted = new URLSearchParams(window.location.search).get('state');
  return wanted && states.includes(wanted) ? wanted : ALL;
};

const Figure = ({label, value}: {label: string; value: string}) => (
  <VStack>
    <Text size="sm" color="secondary">{label}</Text>
    <Text className="figure" weight="semibold">{value}</Text>
  </VStack>
);

export function Relays({data}: {data: Results}) {
  const {states, points} = data.relays;
  const [state, setState] = useState(() => stateInAddress(states));
  const shown = state === ALL ? points : points.filter(point => states[point[3]] === state);
  const late = shown.filter(point => point[1] > LATE).length;
  const counts = states
    .map((name, index) => ({name, count: points.filter(point => point[3] === index).length}))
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
    <Card padding={5}>
      <VStack gap={4}>
        <VStack className="relay-top">
          <VStack className="figures">
            <Figure label="Warnings passed on" value={String(shown.length)} />
            <Figure label="Typical delay" value={duration(median(shown.map(point => point[1])))} />
            <Figure label="Took over an hour" value={late ? `${late} (${percent((100 * late) / shown.length)})` : 'None'} />
          </VStack>
          <Selector
            label="State"
            width={240}
            value={state}
            onChange={choose}
            options={[{value: ALL, label: ALL}, ...counts.map(({name, count}) => ({value: name, label: `${name} (${count})`}))]}
          />
        </VStack>
        <Scatter key={state} data={data} state={state} />
        <Legend items={[['mark', 'dot', 'Passed on within an hour'], ['late', 'dot', 'Took over an hour']]} />
        <Text size="sm" color="secondary">
          {shown.length < FEW
            ? `${state} has only ${shown.length} so far, too few to compare with other states.`
            : 'Each dot is one warning. The scale is stretched so that short delays can be told apart.'}
        </Text>
        <More
          title="Table of the 20 slowest"
          columns={['State', 'Warning', 'Issued', 'Passed on', {name: 'Delay', isNumber: true}]}
          rows={data.slowest.map(item => [
            item.state.replace(/-[A-Z]+$/, '').replaceAll('-', ' '),
            item.event,
            `${day(item.issued)}, ${clock(item.issued)}`,
            `${day(item.relayed)}, ${clock(item.relayed)}`,
            duration(item.minutes),
          ])}
        />
      </VStack>
    </Card>
  );
}

function Scatter({data, state}: {data: Results; state: string}) {
  const {states, events, points} = data.relays;
  const frame = useFrame();
  const [current, setCurrent] = useState<number | null>(null);
  const isNarrow = frame.width < 600;
  const height = isNarrow ? 340 : 400;
  const x = (minute: number) => EDGE.left + (minute / 1440) * (frame.width - EDGE.left - EDGE.right);
  const y = (minutes: number) => {
    const part = Math.min(Math.log(Math.max(minutes, 1)) / Math.log(1440), 1);
    return height - EDGE.bottom - part * (height - EDGE.top - EDGE.bottom);
  };

  const dots = points.map(([issued, minutes, lost, stateIndex, eventIndex]) => ({
    x: x(minuteOfDay(issued)),
    y: y(minutes),
    isOn: state === ALL || states[stateIndex] === state,
    isLate: minutes > LATE,
    minutes,
    lines: [
      `${states[stateIndex]}, ${events[eventIndex].toLowerCase()}`,
      `Issued ${day(issued)}, ${clock(issued)}`,
      ...(lost ? [`${lost}% of its valid time had gone`] : []),
    ],
  }));
  // Faded dots go underneath and slow ones on top.
  const drawn = [...dots].sort((a, b) => Number(a.isOn) - Number(b.isOn) || a.minutes - b.minutes);
  const active = dots.filter(dot => dot.isOn).sort((a, b) => a.x - b.x);
  const picked = current === null ? null : active[current];
  const tip: Tip | null = picked && {x: picked.x, y: picked.y, title: duration(picked.minutes), lines: picked.lines};

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const [px, py] = [event.clientX - bounds.left, event.clientY - bounds.top];
    let best: number | null = null;
    let nearest = REACH ** 2;
    active.forEach((dot, index) => {
      const distance = (dot.x - px) ** 2 + (dot.y - py) ** 2;
      if (distance < nearest) [nearest, best] = [distance, index];
    });
    setCurrent(best);
  };
  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const from = current ?? (step > 0 ? -1 : 0);
    setCurrent((from + step + active.length) % active.length);
  };

  return (
    <Chart
      frame={frame}
      height={height}
      label={`${active.length} warnings by hour issued and delay. Use the left and right arrow keys to read them one by one.`}
      tip={tip}
      onLeave={() => setCurrent(null)}
      svgProps={{onPointerMove, onKeyDown, tabIndex: 0}}
    >
      {TICKS.map(([minutes, label]) => (
        <g key={label}>
          <line x1={EDGE.left} x2={frame.width - EDGE.right} y1={y(minutes)} y2={y(minutes)} className={minutes === LATE ? 'reference' : 'grid'} />
          <text x={EDGE.left - 10} y={y(minutes) + 4} textAnchor="end" className={minutes === LATE ? 'strong' : ''}>{label}</text>
        </g>
      ))}
      {(isNarrow ? [0, 6, 12, 18, 24] : [0, 3, 6, 9, 12, 15, 18, 21, 24]).map(hour => (
        <text key={hour} x={x(hour * 60)} y={height - EDGE.bottom + 20} textAnchor={hour === 24 ? 'end' : 'middle'}>{hourLabel(hour)}</text>
      ))}
      <text x={EDGE.left} y={height - 6}>Time of day the agency issued it, Indian time</text>
      {drawn.map((dot, index) => (
        <circle key={index} cx={dot.x} cy={dot.y} r={isNarrow ? 3.5 : 5} className={`dot ${dot.isLate ? 'is-late' : 'is-mark'}${dot.isOn ? '' : ' faded'}`} />
      ))}
      {picked && <circle cx={picked.x} cy={picked.y} r={8} className="ring" />}
    </Chart>
  );
}
