import {Card} from '@astryxdesign/core/Card';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {Chart, Legend, useFrame} from './Chart';
import {Rows} from './More';
import {Part} from './Part';
import {clock, day, duration, minuteOfDay, percent} from './data';
import type {Example, Results, Share} from './data';

/** One real alert, from issue to expiry. */
export function LateWarning({example}: {example: Example}) {
  const frame = useFrame();
  const [start, relay, end] = [example.issued, example.relayed, example.expires].map(minuteOfDay);
  const left = end - relay;
  const split = ((relay - start) / (end - start)) * frame.width;
  const isNarrow = frame.width < 600;
  return (
    <Part
      title={`A fog alert passed on with ${left} minutes left`}
      intro={`${example.state}, ${day(example.issued)}. By the time the state update went out, ${example.lost_percent}% of the alert’s valid time had gone. The text still said "in next 3 hours".`}
    >
      <Card padding={5}>
        <VStack gap={4}>
          <Chart frame={frame} height={84} label={`Issued ${clock(example.issued)}, passed on ${clock(example.relayed)}, expired ${clock(example.expires)}`}>
            <text y={16} className="strong">{clock(example.issued)} issued{isNarrow ? '' : ` by ${example.agency}`}</text>
            <text x={split} y={16} textAnchor="end" className="strong">{clock(example.relayed)} passed on</text>
            <text x={frame.width} y={16} textAnchor="end" className="strong">{clock(example.expires)}{isNarrow ? '' : ' expired'}</text>
            <rect y={28} width={Math.max(split - 1, 0)} height={24} rx={4} className="is-late" />
            <rect x={split + 1} y={28} width={Math.max(frame.width - split - 1, 0)} height={24} rx={4} className="is-blue" />
            <text y={74}>{duration(example.minutes)} waiting</text>
            <text x={frame.width} y={74} textAnchor="end">{left} min left</text>
          </Chart>
          <Text as="p" display="block" type="large" weight="normal" textWrap="pretty" className="quote">&ldquo;{example.texts.at(-1)!.text}&rdquo;</Text>
        </VStack>
      </Card>
    </Part>
  );
}

function Meter({share}: {share: Share | null}) {
  if (!share) return <Text color="secondary">Too few</Text>;
  const detail = `${share.count} of ${share.total}, 95% interval ${share.interval[0]} to ${share.interval[1]}%`;
  return (
    <VStack className="meter">
      <Text hasTabularNumbers>{percent(share.percent)}</Text>
      <svg width="100%" height="8" role="img" aria-label={detail}>
        <title>{detail}</title>
        <rect width="100%" height="8" rx="4" className="track" />
        <rect width={`${share.percent}%`} height="8" rx="4" className="is-late" />
      </svg>
    </VStack>
  );
}

export function States({data}: {data: Results}) {
  const rank = (share: Share | null) => share?.percent ?? -1;
  return (
    <Part
      id="states"
      title="Passing it on varies by state"
      intro={'A state appears once it has 20 warnings to judge. "Not passed on" means the public feed showed no state update after 24 hours. The state may have used another channel.'}
    >
      <Card padding={5}>
        <Rows
          columns={['State', {name: 'Typical delay', isNumber: true}, 'Not passed on', 'No Indian script']}
          rows={[...data.states]
            .sort((a, b) => rank(b.not_relayed) - rank(a.not_relayed))
            .map(state => [
              state.name,
              state.delay ? duration(state.delay.median_minutes) : <Text color="secondary">Too few</Text>,
              <Meter share={state.not_relayed} />,
              <Meter share={state.no_script} />,
            ])}
        />
      </Card>
    </Part>
  );
}

const LANGUAGES: Record<string, [name: string, code: string]> = {
  PN: ['Punjabi', 'pa'],
  HI: ['Hindi', 'hi'],
  'en-IN': ['English', 'en-IN'],
};

export function Wording({data}: {data: Results}) {
  const {specific, generic, blank} = data.instruction;
  const parts = [
    {kind: 'blue', label: 'Says what to do', share: specific},
    {kind: 'mark', label: 'Only a generic line', share: generic},
    {kind: 'band', label: 'Blank', share: blank},
  ] as const;
  return (
    <Part
      id="words"
      title="What the warning says"
      intro={`${percent(data.no_script.percent)} of state alerts had no text in an Indian script. That leaves out five states that mostly write in Latin script. In ${percent(generic.percent + blank.percent)} of all warnings, the instruction field did not say what to do.`}
    >
      <VStack className="pair">
        {data.two_languages?.texts.map(({language, text}) => {
          const [name, code] = LANGUAGES[language] ?? [language];
          return (
            <VStack key={language} gap={2}>
              <Text color="secondary">The same {data.two_languages!.state} alert in {name}</Text>
              <Text as="p" display="block" type="large" weight="normal" textWrap="pretty">
                <span lang={code}>{text.replace(/\.(?=[A-Z])/g, '. ')}</span>
              </Text>
            </VStack>
          );
        })}
      </VStack>
      <Card padding={5}>
        <VStack gap={4}>
          <Heading level={3}>What the instruction field holds</Heading>
          <svg width="100%" height="28" role="img" aria-label={parts.map(({label, share}) => `${label}: ${percent(share.percent)}`).join('. ')}>
            {parts.map(({kind, label, share}, index) => (
              <rect
                key={kind}
                x={`${parts.slice(0, index).reduce((sum, part) => sum + part.share.percent, 0)}%`}
                width={`${share.percent}%`}
                height="28"
                rx="4"
                className={`block is-${kind}`}
              >
                <title>{`${label}: ${share.count} of ${share.total}`}</title>
              </rect>
            ))}
          </svg>
          <Legend items={parts.map(({kind, label, share}) => [kind, 'block', `${label}, ${percent(share.percent)}`])} />
        </VStack>
      </Card>
    </Part>
  );
}
