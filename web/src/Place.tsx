import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Typeahead, TypeaheadItem } from '@astryxdesign/core/Typeahead';
import { VStack } from '@astryxdesign/core/VStack';
import { Sky } from './Backdrop';
import { Chart, useFrame } from './Chart';
import type { Tip } from './Chart';
import { PlaceLog } from './PlaceLog';
import { CITIES, SQUEEZE } from './Rain';
import { day, kmBetween, numberOf, plural, useFile, within } from './data';
import type { Places, Results, Town } from './data';
import { PLACE, TYPES, addressOf, inAddress } from './types';

const BOUNDS = { west: 67.5, east: 98, south: 6.5, north: 37.7 };
/** The page opens on the most warned of this many largest towns. */
const LARGEST = 100;
/** How near a tap must be to a town, in pixels. */
const REACH = 30;
/** Labels nearer than this to the chosen town are left off. */
const CROWDED = 56;

const listed = (words: string[]) => words.join(', ').replace(/, ([^,]*)$/, ' and $1');

function townInAddress({ towns }: Places) {
  const [lat, lon] = (inAddress('at') ?? '').split(',').map(Number);
  if (!lat || !lon) return null;
  return towns.reduce(
    (best, town, index) =>
      kmBetween(town, lon, lat) < kmBetween(towns[best], lon, lat) ? index : best,
    0,
  );
}

const mostWarned = ({ towns }: Places) =>
  towns
    .slice(0, LARGEST)
    .reduce((best, town, index) => (town[5].length > towns[best][5].length ? index : best), 0);

const Title = () => (
  <Heading level={1} className="title">
    What was your place warned about?
  </Heading>
);

export function Place({ data }: { data: Results }) {
  const { file: places, hasFailed } = useFile<Places>('places.json');
  return places ? (
    <Lookup data={data} places={places} />
  ) : (
    <VStack as="header" className="scene">
      <Sky of="place" />
      <VStack className="page orbit">
        <VStack className="orbit-words">
          <Title />
          {hasFailed ? (
            <Banner
              status="error"
              title="The towns did not load"
              description="Check your connection and reload the page."
            />
          ) : (
            <Text color="secondary" role="status">
              Loading every town and its warnings
            </Text>
          )}
        </VStack>
      </VStack>
    </VStack>
  );
}

function Lookup({ data, places }: { data: Results; places: Places }) {
  const [chosen, setChosen] = useState(() => townInAddress(places) ?? mostWarned(places));
  useEffect(() => {
    const follow = () => setChosen(townInAddress(places) ?? mostWarned(places));
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, [places]);
  const choose = (index: number) => {
    const [, , , lon, lat] = places.towns[index];
    window.history.replaceState(null, '', `${addressOf(PLACE)}&at=${lat},${lon}`);
    setChosen(index);
  };
  const town = places.towns[chosen];
  return (
    <>
      <VStack as="header" className="scene">
        <Sky of="place" />
        <VStack className="page orbit">
          <VStack className="orbit-words">
            <Title />
            <Search places={places} chosen={chosen} onChoose={choose} />
            <Summary places={places} town={town} onChoose={choose} />
          </VStack>
          <Lights places={places} chosen={chosen} onChoose={choose} />
        </VStack>
      </VStack>
      {town[5].length > 0 && <PlaceLog key={chosen} data={data} places={places} town={town} />}
    </>
  );
}

type Choice = { places: Places; chosen: number; onChoose: (index: number) => void };
type Item = { id: string; label: string; auxiliaryData: string };
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9 ]/g, '');

function Search({ places, chosen, onChoose }: Choice) {
  const source = useMemo(() => {
    const items = places.towns.map((town, index): Item => ({
      id: String(index),
      label: town[0],
      auxiliaryData: within(town, places),
    }));
    const words = places.towns.map(([name, district, state]) =>
      [name, places.districts[district], places.states[state]].map(plain),
    );
    /** Towns by name come first, then those in a district or state of that name. */
    const rankOf = ([name, district, state]: string[], wanted: string) => {
      if (name === wanted) return 0;
      if (name.startsWith(wanted)) return 1;
      if (`${name} ${district}`.startsWith(wanted) || `${name} ${state}`.startsWith(wanted))
        return 2;
      if (district.startsWith(wanted)) return 3;
      if (state.startsWith(wanted)) return 4;
      return name.includes(wanted) ? 5 : 6;
    };
    return {
      bootstrap: () => [],
      search(query: string) {
        const wanted = plain(query).trim();
        const ranks = words.map((item) => rankOf(item, wanted));
        // Towns are held largest first, and sorting keeps that order inside each rank.
        return items
          .filter((_, index) => ranks[index] < 6)
          .sort((a, b) => ranks[Number(a.id)] - ranks[Number(b.id)])
          .slice(0, 8);
      },
    };
  }, [places]);
  const town = places.towns[chosen];
  return (
    <Typeahead<Item>
      label="Town, district or state"
      size="lg"
      searchSource={source}
      value={{ id: String(chosen), label: town[0], auxiliaryData: within(town, places) }}
      onChange={(item) => item && onChoose(Number(item.id))}
      renderItem={(item) => <TypeaheadItem item={item} description={item.auxiliaryData} />}
      placeholder="Try Nashik or Wayanad"
      emptySearchText="No town of that name. Try the district, or tap the map."
      debounceMs={60}
      hasClear={false}
    />
  );
}

type Here = { places: Places; town: Town; onChoose: (index: number) => void };

/** The chosen place in large type, with what it was warned about in one sentence. */
function Summary({ places, town, onChoose }: Here) {
  const counts = new Map<string, number>();
  for (const hit of town[5])
    for (const type of places.warnings[numberOf(hit)][3])
      counts.set(type, (counts.get(type) ?? 0) + 1);
  const isShared = [...counts.values()].reduce((sum, count) => sum + count, 0) > town[5].length;
  const total = town[5].length;
  const kinds = [...counts]
    .sort(([, a], [, b]) => b - a)
    .map(([type, count]) =>
      total === 1
        ? TYPES[type].one
        : `${TYPES[type].one} in ${count === total ? `all ${count}` : count}`,
    );
  const told = listed(kinds);
  const sentence =
    total === 0
      ? ''
      : total === 1
        ? `1 warning since ${day(places.from)}, for ${told}.`
        : `${plural(total, 'warning')} since ${day(places.from)}. ${told[0].toUpperCase()}${told.slice(1)}.${isShared ? ` One warning can name more than one danger, so these add up to more than ${total}.` : ''}`;
  return (
    <VStack className="orbit-place" role="status">
      <Heading level={2} className="orbit-name">
        {town[0]}
      </Heading>
      <Text as="p" display="block" color="secondary">
        {within(town, places)}
      </Text>
      {town[5].length ? (
        <Text as="p" display="block" className="lede">
          {sentence}
        </Text>
      ) : (
        <Quiet places={places} town={town} onChoose={onChoose} />
      )}
    </VStack>
  );
}

function Quiet({ places, town, onChoose }: Here) {
  const away = (index: number) => kmBetween(town, places.towns[index][3], places.towns[index][4]);
  const nearest = places.towns.reduce(
    (best, other, index) =>
      other[5].length && (best < 0 || away(index) < away(best)) ? index : best,
    -1,
  );
  return (
    <>
      <Text as="p" display="block" className="lede">
        No warning in the archive has covered this place since {day(places.from)}. That does not
        mean nothing happened here, or that it is safe.
      </Text>
      {nearest >= 0 && (
        <VStack className="orbit-next">
          <Button
            variant="secondary"
            label={`See ${places.towns[nearest][0]}, the nearest warned town`}
            onClick={() => onChoose(nearest)}
          />
        </VStack>
      )}
    </>
  );
}

const UNLIT = '#3c5566';
/** Lamp colours from a single warning to the most any town has had, in red, green and blue. */
const GLOW = [
  [150, 92, 36],
  [236, 158, 66],
  [255, 214, 136],
  [255, 250, 232],
];

/** The colour a share of the way along the scale. */
function glowAt(share: number) {
  const place = share * (GLOW.length - 1);
  const step = Math.min(Math.floor(place), GLOW.length - 2);
  return GLOW[step].map(
    (value, channel) => value + (GLOW[step + 1][channel] - value) * (place - step),
  );
}

/** One lamp on black, drawn once for each number of warnings and then stamped on every town with that many. */
function lampFor(share: number, size: number, dense: number) {
  const picture = document.createElement('canvas');
  const reach = (4 + 5 * share) * size * dense;
  picture.width = picture.height = Math.ceil(reach) * 2;
  const context = picture.getContext('2d')!;
  const middle = picture.width / 2;
  const colour = glowAt(share);
  const dimmed = (by: number) => `rgb(${colour.map((value) => Math.round(value * by)).join(' ')})`;
  const halo = context.createRadialGradient(middle, middle, 0, middle, middle, reach);
  halo.addColorStop(0, dimmed(0.42));
  halo.addColorStop(0.45, dimmed(0.12));
  halo.addColorStop(1, 'black');
  context.fillStyle = halo;
  context.fillRect(0, 0, picture.width, picture.width);
  context.fillStyle = dimmed(1);
  context.beginPath();
  context.arc(middle, middle, (0.8 + 0.5 * share) * size * dense, 0, 2 * Math.PI);
  context.fill();
  return picture;
}

/** Every town as a lamp, as if seen from above at night. The more warnings, the paler it burns. */
function Lights({ places, chosen, onChoose }: Choice) {
  const frame = useFrame();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState<number | null>(null);
  const { width } = frame;
  const scale = width / ((BOUNDS.east - BOUNDS.west) * SQUEEZE);
  const height = Math.round((BOUNDS.north - BOUNDS.south) * scale);
  const x = (lon: number) => (lon - BOUNDS.west) * SQUEEZE * scale;
  const y = (lat: number) => (BOUNDS.north - lat) * scale;
  const most = useMemo(() => Math.max(...places.towns.map((town) => town[5].length)), [places]);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context || !width) return;
    const dense = Math.min(window.devicePixelRatio, 2);
    element.width = width * dense;
    element.height = height * dense;
    context.scale(dense, dense);
    const size = width < 500 ? 0.75 : 1;
    // Drawn on black, and the stylesheet lets only the light through to the scene behind.
    context.fillRect(0, 0, width, height);
    const spot = ([, , , lon, lat]: Town): [number, number] => [
      (lon - BOUNDS.west) * SQUEEZE * scale,
      (BOUNDS.north - lat) * scale,
    ];
    context.fillStyle = UNLIT;
    for (const town of places.towns) {
      if (town[5].length) continue;
      const [left, top] = spot(town);
      context.fillRect(left - 0.7 * size, top - 0.7 * size, 1.4 * size, 1.4 * size);
    }
    // Only the brightest light at any point is kept, so a crowd of towns never looks like more warnings.
    context.globalCompositeOperation = 'lighten';
    const lamps = new Map<number, HTMLCanvasElement>();
    for (const town of [...places.towns].sort((a, b) => a[5].length - b[5].length)) {
      const count = town[5].length;
      if (!count) continue;
      if (!lamps.has(count)) lamps.set(count, lampFor(count / most, size, dense));
      const lamp = lamps.get(count)!;
      const [left, top] = spot(town);
      const wide = lamp.width / dense;
      context.drawImage(lamp, left - wide / 2, top - wide / 2, wide, wide);
    }
  }, [places, most, width, height, scale]);

  const townAt = (event: MouseEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    let best: number | null = null;
    let reach = REACH;
    places.towns.forEach(([, , , lon, lat], index) => {
      const gap = Math.hypot(x(lon) - event.clientX + box.left, y(lat) - event.clientY + box.top);
      if (gap < reach) [best, reach] = [index, gap];
    });
    return best;
  };
  const town = places.towns[chosen];
  const [left, top] = [x(town[3]), y(town[4])];
  const isFlipped = left > width * 0.68;
  const hovered = near === null ? null : places.towns[near];
  const tip: Tip | null = hovered && {
    x: x(hovered[3]),
    y: y(hovered[4]),
    title: hovered[0],
    lines: [
      within(hovered, places),
      hovered[5].length ? plural(hovered[5].length, 'warning') : 'No warning on record',
    ],
  };
  return (
    <VStack className="orbit-map">
      <canvas ref={canvas} className="orbit-lamps" aria-hidden="true" />
      <Chart
        frame={frame}
        height={height}
        tip={tip}
        onLeave={() => setNear(null)}
        label={`Map of ${places.towns.length} Indian towns, paler where more warnings applied. ${town[0]} is marked.`}
        svgProps={{
          onPointerMove: (event) => event.pointerType === 'mouse' && setNear(townAt(event)),
          onClick: (event) => {
            const index = townAt(event);
            if (index !== null) onChoose(index);
          },
        }}
      >
        {CITIES.filter(([, lon, lat]) => Math.hypot(x(lon) - left, y(lat) - top) > CROWDED).map(
          ([name, lon, lat]) => (
            <text
              key={name}
              x={Math.min(x(lon) + 7, width - 8 * name.length)}
              y={y(lat) + 5}
              className="named orbit-city"
            >
              {name}
            </text>
          ),
        )}
        <circle cx={left} cy={top} r={9} className="orbit-ring" />
        <circle cx={left} cy={top} r={9} className="ring" />
        <text
          x={left + (isFlipped ? -16 : 16)}
          y={top + 6}
          textAnchor={isFlipped ? 'end' : 'start'}
          className="strong named orbit-here"
        >
          {town[0]}
        </text>
      </Chart>
      <VStack className="orbit-key">
        <Text size="sm">
          <svg width="14" height="18" aria-hidden="true">
            <circle cx="7" cy="9" r="2" fill={UNLIT} />
          </svg>
          No warning
        </Text>
        <Text size="sm">
          1
          <svg width="112" height="10" aria-hidden="true">
            <defs>
              <linearGradient id="orbit-scale">
                {GLOW.map((colour, index) => (
                  <stop
                    key={index}
                    offset={index / (GLOW.length - 1)}
                    stopColor={`rgb(${colour.join(' ')})`}
                  />
                ))}
              </linearGradient>
            </defs>
            <rect width="112" height="10" fill="url(#orbit-scale)" />
          </svg>
          {most} warnings
        </Text>
        <Text size="sm" color="secondary">
          Tap a lamp to open that town.
        </Text>
      </VStack>
    </VStack>
  );
}
