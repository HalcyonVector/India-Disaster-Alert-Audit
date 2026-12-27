import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { Slider } from '@astryxdesign/core/Slider';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Sky } from './Backdrop';
import { Chart, useFrame } from './Chart';
import { Score } from './Fog';
import { More } from './More';
import { CITIES, SQUEEZE } from './Rain';
import { day, plural, unpack } from './data';
import type { Results } from './data';

const STEP_MS = 1100;
/** Glow radius in cells, and heat, for each class of detections in a cell. */
const EMBERS: [radius: number, colour: string][] = [
  [0, ''],
  [1.1, '255, 96, 40'],
  [1.4, '255, 120, 48'],
  [1.9, '255, 150, 66'],
  [2.5, '255, 190, 110'],
  [3.2, '255, 228, 180'],
];

/** One satellite day of hot spots over the region, drawn as embers, with the places under a fire alert. */
export function Fires({ data }: { data: Results }) {
  const { fire } = data;
  const { map } = data.rain;
  const { days } = fire;
  const frame = useFrame();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(days.length - 1);
  const [isPlaying, setIsPlaying] = useState(false);
  const today = days[index];
  const audit = data.types.fire;
  const blank = audit.instruction_field.blank.count;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => setIndex((value) => (value + 1) % days.length), STEP_MS);
    return () => clearInterval(timer);
  }, [isPlaying, days.length]);

  const scale = frame.width / (map.columns * map.cell * SQUEEZE);
  const height = Math.round(map.rows * map.cell * scale);
  const x = (lon: number) => (lon - map.west) * SQUEEZE * scale;
  const y = (lat: number) => (map.north - lat) * scale;

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context || !frame.width) return;
    const ratio = Math.min(window.devicePixelRatio, 2);
    element.width = frame.width * ratio;
    element.height = height * ratio;
    context.scale(ratio, ratio);
    context.globalCompositeOperation = 'lighter';
    const cell = height / map.rows;
    unpack(today.fires).forEach((level, at) => {
      if (!level) return;
      const [size, colour] = EMBERS[level];
      const cx = ((at % map.columns) + 0.5) * cell * SQUEEZE;
      const cy = (Math.floor(at / map.columns) + 0.5) * cell;
      const radius = Math.max(size * cell, 2.4);
      const glow = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
      glow.addColorStop(0, `rgba(${colour}, 0.95)`);
      glow.addColorStop(0.3, `rgba(${colour}, 0.4)`);
      glow.addColorStop(1, `rgba(${colour}, 0)`);
      context.fillStyle = glow;
      context.fillRect(cx - radius, cy - radius, 2 * radius, 2 * radius);
    });
  }, [today, map, frame.width, height]);

  const spots = useMemo(() => {
    const found = new Map<string, { lon: number; lat: number; state: string; count: number }>();
    for (const [lon, lat, from, to, state] of fire.places) {
      if (from > today.day || to < today.day) continue;
      const key = `${lon} ${lat}`;
      found.set(key, { lon, lat, state, count: (found.get(key)?.count ?? 0) + 1 });
    }
    return [...found.values()];
  }, [fire.places, today]);

  return (
    <VStack as="header" className="fires scene">
      <Sky of="fire" force={today.total / Math.max(...days.map((item) => item.total))} />
      <VStack className="page storm">
        <VStack className="storm-words">
          <Heading level={1} className="title">
            {blank === audit.warnings
              ? `${audit.warnings} fire warnings, no advice`
              : `${blank} of ${audit.warnings} fire warnings give no advice`}
          </Heading>
          <Text as="p" display="block" className="lede">
            They warn of very high risk in the “forest area near you”. The space for what to do is
            empty.
          </Text>
          <VStack className="storm-day">
            <Text className="storm-date">{day(today.day)}</Text>
            <Text as="p" display="block">
              {today.total.toLocaleString('en-IN')} hot spots seen from space in this frame.{' '}
              {spots.length
                ? `${plural(spots.length, 'place')} under a fire alert.`
                : 'No fire alert in force.'}
            </Text>
          </VStack>
          <VStack className="storm-controls">
            <Button
              label={isPlaying ? 'Pause' : 'Play the days'}
              variant="secondary"
              onClick={() => setIsPlaying((value) => !value)}
            />
            <Slider
              label="Day"
              isLabelHidden
              min={0}
              max={days.length - 1}
              value={index}
              formatValue={(value) => day(days[value].day)}
              onChange={(value: number) => {
                setIsPlaying(false);
                setIndex(value);
              }}
            />
          </VStack>
          <VStack className="storm-key">
            <Text>
              <svg width="22" height="22" aria-hidden="true">
                <circle cx="11" cy="11" r="4" className="ember" />
              </svg>
              Hot spot
            </Text>
            <Text>
              <svg width="22" height="22" aria-hidden="true">
                <circle cx="11" cy="11" r="8" className="watch" />
              </svg>
              Fire alert in force
            </Text>
          </VStack>
          <Text as="p" display="block" size="sm" color="secondary">
            Hot spots include burning crop waste and factories, in India and its neighbours. Each
            day runs from 05:30 to 05:30 in India.
          </Text>
        </VStack>
        <VStack className="storm-map">
          <canvas ref={canvas} className="storm-rain" aria-hidden="true" />
          <Chart
            frame={frame}
            height={height}
            label={`Hot spots over India and its neighbours on ${day(today.day)}, with ${plural(spots.length, 'place')} under a fire alert`}
          >
            {data.cells.map(([column, line]) => (
              <circle
                key={`${column} ${line}`}
                cx={x((column + 0.5) * data.cell_degrees)}
                cy={y((line + 0.5) * data.cell_degrees)}
                r={1.3}
                className="storm-land"
              />
            ))}
            {CITIES.map(([name, lon, lat]) => (
              <g key={name}>
                <circle cx={x(lon)} cy={y(lat)} r={2} className="storm-city" />
                <text x={x(lon) + 7} y={y(lat) + 5} className="named">
                  {name}
                </text>
              </g>
            ))}
            {spots.map(({ lon, lat, state, count }) => (
              <g key={`${lon} ${lat}`}>
                <circle cx={x(lon)} cy={y(lat)} r={10} className="watch" />
                <text x={x(lon)} y={y(lat) - 16} textAnchor="middle" className="strong named">
                  {state}
                  {count > 1 ? `, ${count} alerts` : ''}
                </text>
              </g>
            ))}
          </Chart>
        </VStack>
      </VStack>
    </VStack>
  );
}

export function FireFacts({ data }: { data: Results }) {
  const { fire } = data;
  const [most, state, date] = fire.most_repeated ?? [0, '', ''];
  return (
    <VStack as="section" className="page part">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {most > 2
            ? `One place got ${most} fire warnings in a day`
            : `${fire.places.length} warnings for ${plural(fire.spots, 'place')}`}
        </Heading>
        <Text as="p" display="block" color="secondary">
          {most > 2 && `That was in ${state} on ${day(date)}, all for the same small area. `}The{' '}
          {fire.places.length} warnings with a map cover {plural(fire.spots, 'place')}.
        </Text>
      </VStack>
      {fire.result && (
        <Score name="Fire" what="more fire was seen than usual" score={fire.result} />
      )}
      <VStack className="asides">
        <Text as="p" display="block" color="secondary">
          {fire.week_text} of {fire.alerts} speak of the next seven days, but {fire.one_day} of them
          expire after one.
        </Text>
        {!fire.result && (
          <Text as="p" display="block" color="secondary">
            It is too early to say if fires follow these warnings. The satellite record kept here
            starts on {day(fire.days[0].day)}, and an alert needs ten other days to compare with. So
            far {fire.scored || 'none'} can be scored, and {fire.needed} are needed.
          </Text>
        )}
      </VStack>
      <More
        title="Read the warnings as a table"
        columns={['From', 'To', 'State', { name: 'Hot spots seen inside', isNumber: true }]}
        rows={[...fire.places]
          .reverse()
          .map(([, , from, to, name, seen]) => [
            day(from),
            day(to),
            name,
            seen === null ? 'Not known' : String(seen),
          ])}
      />
    </VStack>
  );
}
