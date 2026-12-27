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
import { day, percent, plural, unpack } from './data';
import type { RainDay, RainMap as Grid, Results } from './data';

/** Narrows longitudes to their true width at the middle of India. */
export const SQUEEZE = Math.cos((22 * Math.PI) / 180);
export const CITIES: [name: string, lon: number, lat: number][] = [
  ['Delhi', 77.2, 28.6],
  ['Mumbai', 72.9, 19.1],
  ['Kolkata', 88.4, 22.6],
  ['Chennai', 80.3, 13.1],
  ['Port Blair', 92.7, 11.7],
];
/** From a trace to very heavy rain, in red, green, blue and opacity. Lighter is wetter. */
const SHADES = [
  [0, 0, 0, 0],
  [44, 84, 104, 110],
  [52, 112, 140, 190],
  [66, 142, 174, 225],
  [104, 178, 206, 245],
  [158, 212, 230, 255],
  [218, 240, 247, 255],
  [255, 255, 255, 255],
];
const SCALE: [shade: number, label: string][] = [
  [1, 'Trace'],
  [2, '2.5 mm'],
  [4, '16 mm'],
  [6, '65 mm or more'],
];
const STEP_MS = 900;

/** Fewer heavy spots than this are described, not judged. */
const FEW = 20;

const busiest = (days: RainDay[]) =>
  days.reduce((best, item, index) => (item.alerts > days[best].alerts ? index : best), 0);

/** The share of the map that took any real rain. */
const wetShare = (packed: string) => {
  const levels = unpack(packed);
  return levels.filter((level) => level > 1).length / levels.length;
};

/** The edge of the warned cells, as one path in cell units. */
function outline(warned: Uint8Array, { rows, columns }: Grid) {
  const isIn = (row: number, column: number) =>
    row >= 0 && column >= 0 && row < rows && column < columns && warned[row * columns + column] > 0;
  let path = '';
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      if (isIn(row, column) !== isIn(row - 1, column)) path += `M${column} ${row}h1`;
      if (isIn(row, column) !== isIn(row, column - 1)) path += `M${column} ${row}v1`;
    }
  }
  return path;
}

export function RainDays({ data }: { data: Results }) {
  const { map, heavy } = data.rain;
  const { days } = map;
  const frame = useFrame();
  const [index, setIndex] = useState(() => busiest(days));
  const [isPlaying, setIsPlaying] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const today = days[index];
  const unwarned = heavy.warned.total - heavy.warned.count;
  const wettest = useMemo(() => Math.max(...days.map((item) => wetShare(item.rain))), [days]);
  const missed = today.heavy.filter((spot) => !spot[3]).length;

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => setIndex((value) => (value + 1) % days.length), STEP_MS);
    return () => clearInterval(timer);
  }, [isPlaying, days.length]);

  const scale = frame.width / (map.columns * map.cell * SQUEEZE);
  const height = Math.round(map.rows * map.cell * scale);
  const x = (lon: number) => (lon - map.west) * SQUEEZE * scale;
  const y = (lat: number) => (map.north - lat) * scale;
  const edge = useMemo(() => outline(unpack(today.warned), map), [today, map]);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const image = context.createImageData(map.columns, map.rows);
    unpack(today.rain).forEach((level, cell) => image.data.set(SHADES[level], cell * 4));
    context.putImageData(image, 0, 0);
  }, [today, map]);

  return (
    <VStack as="header" className="rains scene">
      <Sky of="rain" force={wetShare(today.rain) / wettest} />
      <VStack className="page storm">
        <VStack className="storm-words">
          <Heading level={1} className="title">
            {heavy.warned.total < FEW
              ? `Heavy rain hit just ${plural(heavy.warned.total, 'spot')} in ${heavy.days} days`
              : `${unwarned} of ${heavy.warned.total} heavy-rain spots had no alert`}
          </Heading>
          <Text as="p" display="block" color="secondary">
            A spot is one satellite cell, about 11 km wide, that took 64.5 mm or more in a day,
            India’s official mark for heavy rain.{' '}
            {heavy.warned.total < FEW &&
              `${unwarned === heavy.warned.total ? 'None' : heavy.warned.count} had a rain alert, but that is too few to judge. `}
            Satellites only estimate rain, so treat single spots with care.
          </Text>
          <VStack className="storm-day">
            <Text className="storm-date">{day(today.ends)}</Text>
            <Text as="p" display="block">
              {today.alerts
                ? `${plural(today.alerts, 'rain or thunder alert')} in force`
                : 'No rain or thunder alert in force'}
              .{' '}
              {today.heavy.length
                ? `${plural(today.heavy.length, 'heavy spot')}, ${missed} with no alert.`
                : 'No heavy spots.'}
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
              formatValue={(value) => day(days[value].ends)}
              onChange={(value: number) => {
                setIsPlaying(false);
                setIndex(value);
              }}
            />
          </VStack>
          <VStack className="storm-key">
            {SCALE.map(([shade, label]) => (
              <Text key={label}>
                <svg width="22" height="14" aria-hidden="true">
                  <rect
                    width="22"
                    height="14"
                    fill={`rgba(${SHADES[shade].slice(0, 3)},${SHADES[shade][3] / 255})`}
                  />
                </svg>
                {label}
              </Text>
            ))}
            <Text>
              <svg width="22" height="14" aria-hidden="true">
                <rect x="1.5" y="1.5" width="19" height="11" className="storm-edge" />
              </svg>
              Alert area
            </Text>
            <Text>
              <svg width="22" height="14" aria-hidden="true">
                <circle cx="11" cy="7" r="5" className="spot is-missed" />
              </svg>
              Heavy, no alert
            </Text>
          </VStack>
          <More
            title="Read the days as a table"
            columns={[
              'Day ending 08:30',
              { name: 'Alerts', isNumber: true },
              { name: 'Heavy spots', isNumber: true },
              { name: 'With no alert', isNumber: true },
            ]}
            rows={days.map((item) => [
              day(item.ends),
              String(item.alerts),
              String(item.heavy.length),
              String(item.heavy.filter((spot) => !spot[3]).length),
            ])}
          />
        </VStack>
        <VStack className="storm-map">
          <canvas
            ref={canvas}
            width={map.columns}
            height={map.rows}
            className="storm-rain"
            aria-hidden="true"
          />
          <Chart
            frame={frame}
            height={height}
            tip={null}
            onLeave={() => {}}
            label={`Rain over India in the day ending 08:30 on ${day(today.ends)}, with the areas under a rain or thunder alert`}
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
            <path
              d={edge}
              transform={`scale(${map.cell * SQUEEZE * scale} ${map.cell * scale})`}
              className="storm-edge"
            />
            {today.heavy.map(([lon, lat, , isWarned]) => (
              <circle
                key={`${lon} ${lat}`}
                cx={x(lon)}
                cy={y(lat)}
                r={4.5}
                className={isWarned ? 'spot' : 'spot is-missed'}
              />
            ))}
            {CITIES.map(([name, lon, lat]) => (
              <g key={name}>
                <circle cx={x(lon)} cy={y(lat)} r={2} className="storm-city" />
                <text x={x(lon) + 7} y={y(lat) + 5} className="strong named">
                  {name}
                </text>
              </g>
            ))}
          </Chart>
        </VStack>
      </VStack>
    </VStack>
  );
}

export function RainScores({ data }: { data: Results }) {
  const { rain, check } = data.rain;
  const wet = rain['rain_over_2.5mm'];
  const beats = wet && wet.gap_interval[0] > 0;
  const wasRaining = wet && rain.already_raining.percent > 0.8 * wet.seen_percent;
  const agree = check.airport_reported_when_satellite_wet;
  return (
    <VStack as="section" className="page part">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {beats
            ? wasRaining
              ? 'Rain alerts beat luck, but it was often already raining'
              : 'Rain alerts beat luck'
            : 'Rain alerts cannot yet be told apart from luck'}
        </Heading>
        <Text as="p" display="block" color="secondary">
          Rain counts as seen if any cell in the warned area took 2.5 mm while the alert was valid.
          NASA’s satellites cover the whole country, so this check is not limited to airports.
        </Text>
      </VStack>
      {wet && <Score name="Rain" what="rain was seen" score={wet} />}
      <VStack className="asides">
        <Text as="p" display="block" color="secondary">
          In {percent(rain.already_raining.percent)} of rain alerts, the area had already seen that
          much rain just before the alert was issued. Many of these alerts describe rain under way
          more than they predict it.
        </Text>
        <Text as="p" display="block" color="secondary">
          The satellite is not perfect. When it showed rain at an airport, the airport reported rain{' '}
          {percent(agree.percent)} of the time ({agree.count} of {agree.total}).
        </Text>
      </VStack>
    </VStack>
  );
}
