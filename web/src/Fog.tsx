import { useState } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { Chart, useFrame } from './Chart';
import type { Tip } from './Chart';
import { More } from './More';
import { day, fogIn, hourLabel, plural } from './data';
import type { Airfield, FogScore, Results } from './data';

export function FogScores({ data }: { data: Results }) {
  const { fog } = data;
  const [very, dense, strict] = [
    fog.very_dense_alerts_under_200m,
    fog.dense_alerts_under_200m,
    fog.very_dense_alerts_under_50m,
  ];
  const beats = very && very.gap_interval[0] > 0;
  return (
    <VStack as="section" id="fog" className="page part">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {beats
            ? 'The strongest fog alerts are right more often than luck'
            : 'Fog alerts cannot yet be told apart from luck'}
        </Heading>
        <Text as="p" display="block" color="secondary">
          {fog.scored} of {fog.fog_alerts} fog alerts covered an airport that could judge them. Fog
          counts as seen if visibility there fell below 200 m while the alert was valid. One clear
          airport does not prove the rest of the area was clear.
        </Text>
      </VStack>
      {very && <Score name="Very dense fog" what="fog was seen" score={very} />}
      {dense && <Score name="Dense fog" what="fog was seen" score={dense} />}
      {strict && (
        <Text as="p" display="block" color="secondary" className="aside">
          Very dense fog officially means under 50 m. By that stricter limit {strict.seen} of{' '}
          {strict.alerts} were right, against about{' '}
          {Math.round((strict.chance_percent / 100) * strict.alerts)} by luck
          {strict.gap_interval[0] > 0 ? '' : ', and the gap is not yet certain'}.
        </Text>
      )}
    </VStack>
  );
}

/** One lamp per alert, lit if fog was seen, against the number that luck would light. */
export function Score({ name, what, score }: { name: string; what: string; score: FogScore }) {
  const frame = useFrame();
  const pitch = Math.min(frame.width / score.alerts, 44);
  const radius = Math.min(pitch * 0.36, 13);
  const luck = (score.chance_percent / 100) * score.alerts;
  const [low, high] = score.seen_interval.map((value) => (value / 100) * score.alerts);
  const isClear = score.gap_interval[0] > 0;
  const isCrowded = luck * pitch > frame.width * 0.6;
  return (
    <VStack className="score">
      <VStack>
        <Text className="score-figure">
          {score.seen} of {score.alerts}
        </Text>
        <Text as="p" display="block" color="secondary">
          {name} alerts where {what}.{' '}
          {isClear ? 'More than luck would explain.' : 'Too close to luck to call.'}
        </Text>
      </VStack>
      <VStack ref={frame.ref}>
        {frame.width > 0 && (
          <svg
            width={frame.width}
            height={118}
            className="plot"
            role="img"
            aria-label={`${score.seen} of ${score.alerts} alerts came true. Luck alone would give about ${Math.round(luck)}.`}
          >
            <text
              x={luck * pitch + (isCrowded ? -8 : 8)}
              y={14}
              textAnchor={isCrowded ? 'end' : 'start'}
              className="strong"
            >
              Luck alone: {luck < 1 ? 'under 1' : `about ${Math.round(luck)}`}
            </text>
            {Array.from({ length: score.alerts }, (_, index) => (
              <g key={index}>
                {index < score.seen && (
                  <circle
                    cx={(index + 0.5) * pitch}
                    cy={54}
                    r={radius * 2.2}
                    fill="url(#glow-lamp)"
                  />
                )}
                <circle
                  cx={(index + 0.5) * pitch}
                  cy={54}
                  r={radius}
                  className={index < score.seen ? 'is-lamp' : 'unlit'}
                />
              </g>
            ))}
            <line x1={luck * pitch} x2={luck * pitch} y1={2} y2={78} className="luck" />
            <path d={`M${low * pitch} 84v8H${high * pitch}v-8`} className="span" />
            <text x={((low + high) / 2) * pitch} y={111} textAnchor="middle">
              95% interval, {Math.round(low)} to {Math.round(high)}
            </text>
          </svg>
        )}
      </VStack>
    </VStack>
  );
}

const SHOWN = 30;
const REPORT_HOURS = 0.5;

export function Nights({ airfield }: { airfield: Airfield }) {
  const { name, nights, fog_nights: total, warned } = airfield;
  const frame = useFrame();
  const [tip, setTip] = useState<Tip | null>(null);
  const recent = nights.slice(-SHOWN);
  const isNarrow = frame.width < 600;
  const row = isNarrow ? 22 : 26;
  const edge = { left: isNarrow ? 56 : 76, right: 2, top: 30 };
  const height = edge.top + recent.length * row + 4;
  const x = (hour: number) => edge.left + (hour / 24) * (frame.width - edge.left - edge.right);
  return (
    <VStack as="section" className="page part nights">
      <VStack className="nights-words">
        <Heading level={2} className="headline">
          At {name}, {total - warned} of {plural(total, 'fog night')} had no alert
        </Heading>
        <VStack gap={3}>
          <Text as="p" display="block" color="secondary">
            Each row is one night at the airport, noon to noon.
            {nights.length > SHOWN ? ` The latest ${SHOWN} are shown.` : ''} The long bars are the
            hours an alert was in force. Rain or hill cloud can also bring visibility under 200 m.
            Choose another airport at the top of the page.
          </Text>
          <VStack className="night-key">
            <Text>
              <svg width="26" height="10" aria-hidden="true">
                <rect width="26" height="10" className="is-late" />
              </svg>
              Dense fog, no alert
            </Text>
            <Text>
              <svg width="26" height="10" aria-hidden="true">
                <rect width="26" height="10" className="is-lamp" />
              </svg>
              Dense fog, alert in force
            </Text>
          </VStack>
        </VStack>
        <More
          title="Read the nights as a table"
          columns={[
            'Night beginning',
            { name: 'Reports under 200 m', isNumber: true },
            { name: 'With an alert in force', isNumber: true },
          ]}
          rows={recent.map((night) => {
            const { foggy, isWarned } = fogIn(night);
            return [day(night.night), String(foggy.length), String(foggy.filter(isWarned).length)];
          })}
        />
      </VStack>
      <Chart
        frame={frame}
        height={height}
        tip={tip}
        onLeave={() => setTip(null)}
        label={`Dense fog and alerts in force at ${name} airport, by night`}
      >
        {(isNarrow ? [0, 6, 12, 18, 24] : [0, 3, 6, 9, 12, 15, 18, 21, 24]).map((hour) => (
          <text
            key={hour}
            x={x(hour)}
            y={14}
            textAnchor={hour === 0 ? 'start' : hour === 24 ? 'end' : 'middle'}
          >
            {hourLabel(hour + 12)}
          </text>
        ))}
        {recent.map((night, index) => {
          const top = edge.top + index * row;
          const { foggy, isWarned, isMissed } = fogIn(night);
          const show = () =>
            setTip({
              x: frame.width / 2,
              y: top + row / 2,
              title: `Night of ${day(night.night)}`,
              lines: [
                foggy.length
                  ? `Dense fog in ${plural(foggy.length, 'report')}`
                  : 'No dense fog reported',
                night.alerts.length
                  ? `${plural(night.alerts.length, 'fog alert')} in force`
                  : 'No fog alert',
              ],
            });
          return (
            <g key={night.night} onPointerEnter={show}>
              <rect y={top} width={frame.width} height={row} className="hit" />
              <text
                x={edge.left - 12}
                y={top + row / 2 + 5}
                textAnchor="end"
                className={isMissed ? 'strong' : ''}
              >
                {day(night.night)}
              </text>
              <line
                x1={edge.left}
                x2={frame.width}
                y1={top + row / 2}
                y2={top + row / 2}
                className="grid"
              />
              {night.alerts.map(([from, to], order) => (
                <rect
                  key={order}
                  x={x(from)}
                  y={top + 2}
                  width={Math.max(x(to) - x(from), 1)}
                  height={row - 4}
                  className="is-band"
                />
              ))}
              {foggy.map((hour) => (
                <rect
                  key={hour}
                  x={x(hour)}
                  y={top + row / 2 - 5}
                  width={Math.max(x(Math.min(hour + REPORT_HOURS, 24)) - x(hour), 0) + 0.8}
                  height={10}
                  className={isWarned(hour) ? 'is-lamp' : 'is-late'}
                />
              ))}
            </g>
          );
        })}
      </Chart>
    </VStack>
  );
}
