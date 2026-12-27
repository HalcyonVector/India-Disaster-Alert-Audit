import { useState } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Chart, useFrame } from './Chart';
import type { Tip } from './Chart';
import { More } from './More';
import { plural } from './data';
import type { Results } from './data';

const BOUNDS = { west: 67.5, east: 98, south: 6.5, north: 37.7 };
/** Narrows longitudes to their true width at the middle of India. */
const SQUEEZE = Math.cos((22 * Math.PI) / 180);
const NAMED = 4;
const radius = (nights: number) => 2.5 + 2.2 * Math.sqrt(nights);

export function FogMap({ data }: { data: Results }) {
  const frame = useFrame();
  const [tip, setTip] = useState<Tip | null>(null);
  const missed = data.airports.filter((airport) => airport[4] > 0).sort((a, b) => b[4] - a[4]);
  const [first, second] = missed;

  const scale = frame.width / ((BOUNDS.east - BOUNDS.west) * SQUEEZE);
  const x = (lon: number) => (lon - BOUNDS.west) * SQUEEZE * scale;
  const y = (lat: number) => (BOUNDS.north - lat) * scale;
  const size = data.cell_degrees;
  const centre = ([column, line]: [number, number, number, number]) => ({
    cx: x((column + 0.5) * size),
    cy: y((line + 0.5) * size),
  });
  const foggy = data.cells.filter((cell) => cell[3] > 0);
  return (
    <VStack as="section" id="map" className="page part map">
      <VStack className="map-words">
        <Heading level={2} className="headline">
          Where fog came with no fog alert
        </Heading>
        <Text as="p" display="block" color="secondary">
          {first[0]} had {plural(first[4], 'night')} under 200 m and {second[0]} had {second[4]},
          all with no fog alert over the airport. Rain and hill cloud can also cut visibility, as at
          Shimla.
        </Text>
        <VStack className="map-key">
          <Text>
            <svg width="30" height="30" aria-hidden="true">
              <circle cx="15" cy="15" r="15" fill="url(#glow-late)" />
              <circle cx="15" cy="15" r="5" className="is-late" />
            </svg>
            Airport with low visibility and no alert, larger for more nights
          </Text>
          <Text>
            <svg width="30" height="30" aria-hidden="true">
              <circle cx="15" cy="15" r="2" className="is-lamp" />
            </svg>
            Any other airport in the weather archive
          </Text>
          <Text>
            <svg width="30" height="30" aria-hidden="true">
              <circle cx="15" cy="15" r="11" className="is-fog" opacity="0.55" />
            </svg>
            Area given a fog alert
          </Text>
          <Text>
            <svg width="30" height="30" aria-hidden="true">
              <circle cx="11" cy="15" r="2.5" className="is-band" />
              <circle cx="20" cy="15" r="2.5" className="is-band" />
            </svg>
            Area given some other warning
          </Text>
        </VStack>
        <More
          title="Read the airports as a table"
          columns={[
            'Airport',
            { name: 'Nights under 200 m', isNumber: true },
            { name: 'With no fog alert', isNumber: true },
          ]}
          rows={missed.map(([name, , , nights, unwarned]) => [
            name,
            String(nights),
            String(unwarned),
          ])}
        />
      </VStack>
      <VStack className="map-chart">
        <Chart
          frame={frame}
          height={Math.round((BOUNDS.north - BOUNDS.south) * scale)}
          tip={tip}
          onLeave={() => setTip(null)}
          label="Map of Indian airports, warned areas and fog nights without an alert"
        >
          <defs>
            <filter id="drift" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation={size * scale * 0.75} />
            </filter>
          </defs>
          {data.cells.map((cell) => (
            <circle
              key={`${cell[0]} ${cell[1]}`}
              {...centre(cell)}
              r={size * scale * 0.2}
              className="is-band"
            />
          ))}
          <g filter="url(#drift)" opacity="0.62">
            {foggy.map((cell) => (
              <circle
                key={`${cell[0]} ${cell[1]}`}
                {...centre(cell)}
                r={size * scale * 0.72}
                className="is-fog"
              />
            ))}
          </g>
          {data.airports.map(([name, lon, lat]) => (
            <circle
              key={`${name} ${lon} ${lat}`}
              cx={x(lon)}
              cy={y(lat)}
              r={1.7}
              className="is-lamp"
            />
          ))}
          {missed.map(([name, lon, lat, nights, unwarned]) => (
            <g
              key={name}
              onPointerEnter={() =>
                setTip({
                  x: x(lon),
                  y: y(lat),
                  title: `${plural(unwarned, 'night')} with no fog alert`,
                  lines: [name, `${nights} under 200 m in all`],
                })
              }
              onPointerLeave={() => setTip(null)}
            >
              <circle
                cx={x(lon)}
                cy={y(lat)}
                r={Math.max(radius(unwarned) * 3.6, 14)}
                fill="url(#glow-late)"
              />
              <circle cx={x(lon)} cy={y(lat)} r={radius(unwarned)} className="is-late" />
            </g>
          ))}
          {missed.slice(0, NAMED).map(([name, lon, lat, , unwarned]) => {
            const isFlipped = x(lon) > frame.width * 0.75;
            const shift = radius(unwarned) + 8;
            return (
              <text
                key={name}
                x={x(lon) + (isFlipped ? -shift : shift)}
                y={y(lat) + 5}
                textAnchor={isFlipped ? 'end' : 'start'}
                className="strong named"
              >
                {`${name}, ${unwarned}`}
              </text>
            );
          })}
        </Chart>
      </VStack>
    </VStack>
  );
}
