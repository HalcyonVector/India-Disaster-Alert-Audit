import {useState} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {VStack} from '@astryxdesign/core/VStack';
import {Chart, Legend, useFrame} from './Chart';
import type {Tip} from './Chart';
import {More} from './More';
import {Intro} from './Part';
import {plural} from './data';
import type {Results} from './data';

const BOUNDS = {west: 67.5, east: 97.5, south: 6, north: 37.5};
/** Narrows longitudes to their true width at the middle of India. */
const SQUEEZE = Math.cos((22 * Math.PI) / 180);
const NAMED = 4;
const radius = (nights: number) => 3 + 3 * Math.sqrt(nights);

export function FogMap({data}: {data: Results}) {
  const frame = useFrame();
  const [tip, setTip] = useState<Tip | null>(null);
  const missed = data.airports.filter(airport => airport[4] > 0).sort((a, b) => b[4] - a[4]);
  const most = missed.slice(0, 2).map(([name, , , , nights]) => `${name} (${plural(nights, 'night')})`).join(' and ');

  const scale = frame.width / ((BOUNDS.east - BOUNDS.west) * SQUEEZE);
  const x = (lon: number) => (lon - BOUNDS.west) * SQUEEZE * scale;
  const y = (lat: number) => (BOUNDS.north - lat) * scale;
  const size = data.cell_degrees;
  return (
    <VStack as="section" id="map" className="part split">
      <VStack gap={5}>
        <Intro
          title="Where fog came with no warning"
          intro={`Airports where visibility fell below 200 m on nights with no fog alert covering them. The most were at ${most}. Rain and hill cloud can also cut visibility, as at Shimla. Warned areas are drawn to the nearest half degree.`}
        />
        <Legend
          items={[
            ['late', 'dot', 'Nights under 200 m with no fog alert'],
            ['mark', 'dot', 'Airport in the weather archive'],
            ['wash', 'block', 'Area given a fog alert'],
            ['band', 'block', 'Area given any other warning'],
          ]}
        />
        <More
          title="Table of airports"
          columns={['Airport', {name: 'Nights under 200 m', isNumber: true}, {name: 'With no fog alert', isNumber: true}]}
          rows={missed.map(([name, , , nights, unwarned]) => [name, String(nights), String(unwarned)])}
        />
      </VStack>
      <Card padding={5}>
        <Chart
          frame={frame}
          height={Math.round((BOUNDS.north - BOUNDS.south) * scale)}
          tip={tip}
          onLeave={() => setTip(null)}
          label="Map of Indian airports, warned areas and fog nights without an alert"
        >
          {data.cells.map(([column, line, , foggy]) => (
            <rect
              key={`${column} ${line}`}
              x={x(column * size) + 0.5}
              y={y((line + 1) * size) + 0.5}
              width={Math.max(size * SQUEEZE * scale - 1, 1)}
              height={Math.max(size * scale - 1, 1)}
              className={foggy ? 'is-wash' : 'is-band'}
            />
          ))}
          {data.airports.map(([name, lon, lat]) => <circle key={`${name} ${lon} ${lat}`} cx={x(lon)} cy={y(lat)} r={2} className="is-mark" />)}
          {missed.map(([name, lon, lat, nights, unwarned]) => (
            <g
              key={name}
              onPointerEnter={() => setTip({x: x(lon), y: y(lat), title: `${plural(unwarned, 'night')} with no fog alert`, lines: [name, `${nights} under 200 m in all`]})}
              onPointerLeave={() => setTip(null)}
            >
              <circle cx={x(lon)} cy={y(lat)} r={Math.max(radius(unwarned), 12)} className="hit" />
              <circle cx={x(lon)} cy={y(lat)} r={radius(unwarned)} className="dot is-late" />
            </g>
          ))}
          {missed.slice(0, NAMED).map(([name, lon, lat, , unwarned]) => {
            const isFlipped = x(lon) > frame.width * 0.75;
            const shift = radius(unwarned) + 5;
            return (
              <text key={name} x={x(lon) + (isFlipped ? -shift : shift)} y={y(lat) + 4} textAnchor={isFlipped ? 'end' : 'start'} className="strong named">{name}</text>
            );
          })}
        </Chart>
      </Card>
    </VStack>
  );
}
