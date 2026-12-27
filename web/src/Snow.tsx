import { useState } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Sky } from './Backdrop';
import { Chart, useFrame } from './Chart';
import type { Tip } from './Chart';
import { More } from './More';
import { clock, day } from './data';
import type { Avalanche, Results } from './data';

const DANGER = ['Low', 'Medium', 'High', 'Extreme'];
const [FLOOR, TOP] = [1200, 5000];
const CAP = [160, 420, 620, 800];
const GAP = 1.6;
const SHORT: Record<string, string> = {
  'Jammu and Kashmir': 'J&K',
  'Himachal Pradesh': 'HP',
  Uttarakhand: 'UK',
};

/** Warned heights as a mountain range: rock up to the height where danger begins, snow above it. */
export function Snowline({ data }: { data: Results }) {
  const frame = useFrame();
  const [tip, setTip] = useState<Tip | null>(null);
  const { avalanches } = data;
  const { instruction_field: advice, warnings } = data.types.snow;
  const others = Object.entries(data.types).filter(([type]) => type !== 'snow');
  const isOnly =
    advice.specific.count > 0 &&
    others.every(([, audit]) => audit.instruction_field.specific.count === 0);

  const groups = [...new Set(avalanches.map((item) => item[3]))]
    .map((state) => ({ state, alerts: avalanches.filter((item) => item[3] === state) }))
    .sort((a, b) => b.alerts.length - a.alerts.length);
  const isNarrow = frame.width < 700;
  const height = isNarrow ? 330 : 520;
  const left = 62;
  const step = (frame.width - left) / (avalanches.length + (groups.length - 1) * GAP);
  const y = (metres: number) => 34 + ((TOP - metres) / (TOP - FLOOR)) * (height - 64);
  let at = left;
  const massifs = groups.map(({ state, alerts }) => {
    const start = at;
    at += (alerts.length + GAP) * step;
    return {
      state,
      start,
      end: start + alerts.length * step,
      bars: alerts.map((alert, index) => ({ alert, x: start + index * step })),
    };
  });
  const show = ([issued, metres, level, state, places]: Avalanche, x: number) =>
    setTip({
      x: x + step / 2,
      y: y(metres),
      title: `Above ${metres} m`,
      lines: [
        `${DANGER[level]} danger, ${state}`,
        places,
        `Issued ${day(issued)}, ${clock(issued)}`,
      ],
    });

  return (
    <VStack as="header" className="snow scene">
      <Sky of="snow" />
      <VStack className="page two-up">
        <Heading level={1} className="title">
          {isOnly ? 'The only warnings that say what to do' : 'Where the mountains were unsafe'}
        </Heading>
        <Text as="p" display="block" className="lede">
          {advice.specific.count} of {warnings} avalanche and snow warnings give real advice, such
          as staying off slopes.{isOnly && ' No other type gives any.'}
        </Text>
      </VStack>
      <VStack className="page">
        <Chart
          frame={frame}
          height={height}
          tip={tip}
          onLeave={() => setTip(null)}
          label={`${avalanches.length} avalanche alerts by state, each drawn up to the height where danger began`}
        >
          {[2000, 3000, 4000, 5000].map((metres) => (
            <g key={metres}>
              <line x1={left - 6} x2={frame.width} y1={y(metres)} y2={y(metres)} className="grid" />
              <text x={left - 12} y={y(metres) + 5} textAnchor="end">
                {metres} m
              </text>
            </g>
          ))}
          {massifs.map(({ state, start, end, bars }) => (
            <g key={state}>
              <path
                d={`M${start} ${y(FLOOR)}${bars.map(({ alert, x }) => `L${x} ${y(alert[1])}H${x + step}`).join('')}V${y(FLOOR)}Z`}
                className="rock"
              />
              {bars.map(({ alert, x }, index) => (
                <g key={index} onPointerEnter={() => show(alert, x)}>
                  <rect
                    x={x}
                    y={y(alert[1] + CAP[alert[2]])}
                    width={step + 0.4}
                    height={y(alert[1]) - y(alert[1] + CAP[alert[2]])}
                    className={alert[2] ? 'cap is-medium' : 'cap'}
                  />
                  <rect x={x} y={y(TOP)} width={step} height={y(FLOOR) - y(TOP)} className="hit" />
                </g>
              ))}
              <text x={(start + end) / 2} y={height - 8} textAnchor="middle" className="strong">
                {(isNarrow && SHORT[state]) || state}
              </text>
            </g>
          ))}
        </Chart>
        <VStack className="night-key">
          <Text>
            <svg width="26" height="16" aria-hidden="true">
              <rect width="26" height="16" className="rock" />
            </svg>
            Below the warned height
          </Text>
          <Text>
            <svg width="26" height="16" aria-hidden="true">
              <rect x="1" y="1" width="24" height="14" className="cap" />
            </svg>
            Low danger above
          </Text>
          <Text>
            <svg width="26" height="16" aria-hidden="true">
              <rect x="1" y="1" width="24" height="14" className="cap is-medium" />
            </svg>
            Medium danger above
          </Text>
        </VStack>
      </VStack>
      <VStack className="page asides">
        <Text as="p" display="block" color="secondary">
          Each step is one alert, oldest on the left within each state. The steps show the height
          written in the alert, not the shape of real mountains.
        </Text>
        <Text as="p" display="block" color="secondary">
          No open record lists avalanches in India as they happen, so nobody can yet check from
          public data whether these came true.
        </Text>
      </VStack>
      <VStack className="page">
        <More
          title="Read the alerts as a table"
          columns={['Issued', 'State', 'Places', 'Danger', { name: 'Above', isNumber: true }]}
          rows={[...avalanches]
            .reverse()
            .map(([issued, metres, level, state, places]) => [
              `${day(issued)}, ${clock(issued)}`,
              state,
              places,
              DANGER[level],
              `${metres} m`,
            ])}
        />
      </VStack>
    </VStack>
  );
}
