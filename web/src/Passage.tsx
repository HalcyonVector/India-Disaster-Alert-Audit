import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { useFrame } from './Chart';
import { duration, plural } from './data';
import type { Results, TypeAudit } from './data';
import { TYPES } from './types';

const FEW = 20;
const LATE = 60;
const TICKS: [number, string][] = [
  [1, '1 min'],
  [5, '5 min'],
  [15, '15 min'],
  [60, '1 hour'],
  [240, '4 hours'],
  [1440, '1 day'],
];

function heading({ relay_delay: delay }: TypeAudit) {
  if (!delay) return 'None was passed on by a state';
  if (delay.relays < FEW)
    return `Only ${delay.relays} ${delay.relays === 1 ? 'was' : 'were'} passed on, too few to judge speed`;
  const late = delay.over_60_minutes.count;
  return `Half were passed on within ${duration(delay.median_minutes)}${late ? `, but ${late} took over an hour` : ''}`;
}

/** How the warnings of one type travelled, what they said and in which script. */
export function Passage({ data, type }: { data: Results; type: string }) {
  const audit = data.types[type];
  const {
    not_relayed: missing,
    no_indian_script: script,
    instruction_field: advice,
    warnings,
  } = audit;
  return (
    <VStack as="section" className="page part">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {heading(audit)}
        </Heading>
        <Text as="p" display="block" color="secondary">
          Each lamp is one {TYPES[type].one} warning that a state passed on, placed by how long it
          waited. Warnings a state wrote itself had no one to pass them on.
        </Text>
      </VStack>
      <Waits data={data} type={type} />
      <VStack className="three-up">
        <Fact figure={`${missing.count} of ${missing.total}`}>
          agency warnings with no relay on the public feed after 24 hours.
        </Fact>
        <Fact figure={`${script.count} of ${script.total}`}>
          state warnings with no text in an Indian script.
        </Fact>
        <Fact figure={`${advice.specific.count} of ${warnings}`}>
          say what to do.
          {advice.generic.count > 0 && ` ${advice.generic.count} hold only a stock line.`}
          {advice.blank.count > 0 && ` ${advice.blank.count} leave it blank.`}
        </Fact>
      </VStack>
    </VStack>
  );
}

const Fact = ({ figure, children }: { figure: string; children: React.ReactNode }) => (
  <VStack gap={2}>
    <Text className="score-figure">{figure}</Text>
    <Text as="p" display="block" color="secondary">
      {children}
    </Text>
  </VStack>
);

function Waits({ data, type }: { data: Results; type: string }) {
  const frame = useFrame();
  const { types, points } = data.relays;
  const index = types.indexOf(type);
  const waits = points
    .filter((point) => point[5].includes(index))
    .map((point) => point[1])
    .sort((a, b) => a - b);
  if (!waits.length) return <VStack ref={frame.ref} />;
  const isNarrow = frame.width < 600;
  const pitch = isNarrow ? 9 : 15;
  const edge = 16;
  const x = (minutes: number) =>
    edge + Math.min(Math.log(Math.max(minutes, 1)) / Math.log(1440), 1) * (frame.width - 2 * edge);
  // Lamps that would touch are piled up, so the height of a pile is the number that waited about that long.
  const piles = new Map<number, number>();
  const lamps = waits.map((minutes) => {
    const slot = Math.round(x(minutes) / pitch);
    const level = piles.get(slot) ?? 0;
    piles.set(slot, level + 1);
    return { x: slot * pitch, level, isLate: minutes > LATE };
  });
  const tall = Math.max(...piles.values()) * pitch + 30;
  return (
    <VStack ref={frame.ref}>
      {frame.width > 0 && (
        <svg
          width={frame.width}
          height={tall + 34}
          className="plot"
          role="img"
          aria-label={`${plural(waits.length, 'relay')} by time waited. The longest waited ${duration(waits.at(-1)!)}.`}
        >
          <line x1={x(LATE)} x2={x(LATE)} y1={0} y2={tall} className="reference" />
          <line x1={0} x2={frame.width} y1={tall} y2={tall} className="grid" />
          {lamps.map((lamp, key) => (
            <g key={key}>
              <circle
                cx={lamp.x}
                cy={tall - (lamp.level + 0.7) * pitch}
                r={pitch}
                fill={`url(#glow-${lamp.isLate ? 'late' : 'lamp'})`}
              />
              <circle
                cx={lamp.x}
                cy={tall - (lamp.level + 0.7) * pitch}
                r={pitch * 0.34}
                className={lamp.isLate ? 'is-late' : 'is-lamp'}
              />
            </g>
          ))}
          {TICKS.filter(([minutes]) => !isNarrow || minutes !== 5).map(([minutes, label]) => (
            <text
              key={label}
              x={x(minutes)}
              y={tall + 24}
              textAnchor={minutes === 1 ? 'start' : minutes === 1440 ? 'end' : 'middle'}
              className={minutes === LATE ? 'strong' : ''}
            >
              {label}
            </text>
          ))}
        </svg>
      )}
    </VStack>
  );
}
