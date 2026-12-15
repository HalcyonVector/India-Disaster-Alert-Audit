import {useState} from 'react';
import {Card} from '@astryxdesign/core/Card';
import {VStack} from '@astryxdesign/core/VStack';
import {Chart, Legend, useFrame} from './Chart';
import type {Tip} from './Chart';
import {More} from './More';
import {Intro, Part} from './Part';
import {day, hourLabel, percent, plural} from './data';
import type {FogScore, Night, Results} from './data';

type Scored = [name: string, score: FogScore];

export function Fog({data}: {data: Results}) {
  const {fog} = data;
  const rows: Scored[] = [];
  if (fog.very_dense_alerts_under_200m) rows.push(['Very dense fog alerts', fog.very_dense_alerts_under_200m]);
  if (fog.dense_alerts_under_200m) rows.push(['Dense fog alerts', fog.dense_alerts_under_200m]);
  const verdicts = rows.map(([name, score]) => `${name} ${score.gap_interval[0] > 0 ? 'did better than chance' : 'cannot yet be told apart from chance'}.`);
  return (
    <Part
      id="fog"
      title="Did the fog arrive?"
      intro={`${fog.scored} of ${fog.fog_alerts} fog alerts covered an airport that could judge them. Fog counts as seen if visibility fell below 200 m while the alert was valid. ${verdicts.join(' ')}`}
    >
      <Card padding={5}>
        <VStack gap={4}>
          <Scores rows={rows} />
          <Legend items={[['blue', 'dot', 'Seen at an airport in the area'], ['wash', 'block', '95% interval'], ['mark', 'dot', 'Expected by chance']]} />
        </VStack>
      </Card>
      <Nights data={data} />
    </Part>
  );
}

const GAP = 80;

function Scores({rows}: {rows: Scored[]}) {
  const frame = useFrame();
  const [tip, setTip] = useState<Tip | null>(null);
  const height = rows.length * GAP + 36;
  const x = (value: number) => 8 + (value / 100) * (frame.width - 24);
  return (
    <Chart frame={frame} height={height} tip={tip} onLeave={() => setTip(null)} label="Share of fog alerts where fog was seen, beside the share expected by chance">
      {[0, 25, 50, 75, 100].map(value => (
        <g key={value}>
          <line x1={x(value)} x2={x(value)} y1={24} y2={height - 28} className="grid" />
          <text x={x(value)} y={height - 8} textAnchor={value === 0 ? 'start' : value === 100 ? 'end' : 'middle'}>{value}%</text>
        </g>
      ))}
      {rows.map(([name, score], index) => {
        const top = index * GAP;
        const middle = top + 46;
        const [low, high] = score.seen_interval;
        const [from, to] = score.gap_interval.map(Math.round);
        const summary = `Seen ${percent(score.seen_percent)}, chance ${percent(score.chance_percent)}`;
        const show = () =>
          setTip({
            x: x(score.seen_percent),
            y: middle,
            title: summary,
            lines: [`${score.seen} of ${score.alerts} alerts, over ${score.nights} nights`, `${Math.round(score.gap_points)} points apart, 95% interval ${from} to ${to}`],
          });
        return (
          <g key={name} onPointerEnter={show} onFocus={show} tabIndex={0} role="img" aria-label={`${name}. ${summary}`}>
            <rect y={top} width={frame.width} height={GAP} className="hit" />
            <text x={8} y={top + 16} className="strong">{name} ({score.alerts})</text>
            <rect x={x(low)} y={middle - 5} width={Math.max(x(high) - x(low), 0)} height={10} rx={5} className="is-wash" />
            <circle cx={x(score.chance_percent)} cy={middle} r={7} className="dot is-mark" />
            <circle cx={x(score.seen_percent)} cy={middle} r={7} className="dot is-blue" />
            <text x={x(score.chance_percent)} y={middle + 24} textAnchor="middle">{percent(score.chance_percent)}</text>
            <text x={x(score.seen_percent)} y={middle + 24} textAnchor="middle" className="strong">{percent(score.seen_percent)}</text>
          </g>
        );
      })}
    </Chart>
  );
}

const SHOWN = 30;
const ROW = 20;
const REPORT_HOURS = 0.5;
const EDGE = {left: 60, right: 4, top: 28};

function fogIn({readings, alerts}: Night) {
  const foggy = readings.filter(([, metres]) => metres < 200).map(([hour]) => hour);
  const isWarned = (hour: number) => alerts.some(([from, to]) => from <= hour && hour <= to);
  return {foggy, isWarned, isMissed: foggy.length > 0 && !foggy.some(isWarned)};
}

function Nights({data}: {data: Results}) {
  const {nights, fog_nights: total, warned} = data.amritsar;
  const frame = useFrame();
  const [tip, setTip] = useState<Tip | null>(null);
  const recent = nights.slice(-SHOWN);
  const height = EDGE.top + recent.length * ROW + 4;
  const x = (hour: number) => EDGE.left + (hour / 24) * (frame.width - EDGE.left - EDGE.right);
  return (
    <VStack gap={5} className="sub">
      <Intro
        title={`At Amritsar, ${total - warned} of ${total} fog nights had no alert`}
        intro={`Each row is one night at the airport, from noon to noon.${nights.length > SHOWN ? ` The latest ${SHOWN} are shown.` : ''} Dense fog means visibility under 200 m.`}
      />
      <Card padding={5}>
        <VStack gap={4}>
          <Legend items={[['late', 'block', 'Dense fog, no alert'], ['blue', 'block', 'Dense fog, alert in force'], ['band', 'block', 'Alert in force']]} />
          <Chart frame={frame} height={height} tip={tip} onLeave={() => setTip(null)} label="Dense fog and alerts in force at Amritsar airport, by night">
            {(frame.width < 600 ? [0, 6, 12, 18, 24] : [0, 3, 6, 9, 12, 15, 18, 21, 24]).map(hour => (
              <g key={hour}>
                <line x1={x(hour)} x2={x(hour)} y1={EDGE.top - 4} y2={height} className="grid" />
                <text x={x(hour)} y={14} textAnchor={hour === 0 ? 'start' : hour === 24 ? 'end' : 'middle'}>{hourLabel(hour + 12)}</text>
              </g>
            ))}
            {recent.map((night, index) => {
              const top = EDGE.top + index * ROW;
              const {foggy, isWarned, isMissed} = fogIn(night);
              const show = () =>
                setTip({
                  x: frame.width / 2,
                  y: top + ROW / 2,
                  title: `Night of ${day(night.night)}`,
                  lines: [
                    foggy.length ? `Dense fog in ${plural(foggy.length, 'report')}` : 'No dense fog reported',
                    night.alerts.length ? `${plural(night.alerts.length, 'fog alert')} in force` : 'No fog alert',
                  ],
                });
              return (
                <g key={night.night} onPointerEnter={show}>
                  <rect y={top} width={frame.width} height={ROW} className="hit" />
                  <text x={EDGE.left - 10} y={top + 15} textAnchor="end" className={isMissed ? 'strong' : ''}>{day(night.night)}</text>
                  {night.alerts.map(([from, to], order) => (
                    <rect key={order} x={x(from)} y={top + 1} width={Math.max(x(to) - x(from), 1)} height={ROW - 2} className="is-band" />
                  ))}
                  {foggy.map(hour => (
                    <rect key={hour} x={x(hour)} y={top + 5} width={Math.max(x(Math.min(hour + REPORT_HOURS, 24)) - x(hour), 0) + 0.3} height={ROW - 10} className={isWarned(hour) ? 'is-blue' : 'is-late'} />
                  ))}
                </g>
              );
            })}
          </Chart>
          <More
            title="Table of nights"
            columns={['Night beginning', {name: 'Reports under 200 m', isNumber: true}, {name: 'With an alert in force', isNumber: true}]}
            rows={recent.map(night => {
              const {foggy, isWarned} = fogIn(night);
              return [day(night.night), String(foggy.length), String(foggy.filter(isWarned).length)];
            })}
          />
        </VStack>
      </Card>
    </VStack>
  );
}
