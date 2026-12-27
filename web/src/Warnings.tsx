import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { useFrame } from './Chart';
import { clock, day, duration, minuteOfDay, percent } from './data';
import type { Example, Results, Share, State } from './data';

const PROMISE = /in next 3 hours/i;

/** One real alert, a stroke for every minute: those spent waiting, then those still of use. */
export function LateWarning({ example }: { example: Example }) {
  const frame = useFrame();
  const [start, relay, end] = [example.issued, example.relayed, example.expires].map(minuteOfDay);
  const [waited, left] = [relay - start, end - relay];
  const step = frame.width / (waited + left);
  const text = example.texts.at(-1)!.text;
  const promise = text.match(PROMISE)?.[0];
  const [before, after] = promise ? text.split(promise) : [text, ''];
  return (
    <VStack as="section" className="page late">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          A three-hour warning with {left} minutes left
        </Heading>
        <Text as="p" display="block" color="secondary">
          {example.state}, {day(example.issued)}. Each stroke is one minute of the alert’s life.{' '}
          {example.lost_percent}% of them had gone before the state passed it on.
        </Text>
      </VStack>
      <VStack>
        <VStack ref={frame.ref} style={{ minHeight: 140 }}>
          {frame.width > 0 && (
            <svg
              width={frame.width}
              height={140}
              role="img"
              aria-label={`${waited} minutes waiting, then ${left} minutes left`}
            >
              {Array.from({ length: waited + left }, (_, minute) => (
                <rect
                  key={minute}
                  x={minute * step}
                  y={minute < waited ? 78 : 0}
                  width={Math.max(step * 0.5, 0.9)}
                  height={minute < waited ? 62 : 140}
                  className={minute < waited ? 'is-late' : 'is-lamp'}
                />
              ))}
            </svg>
          )}
        </VStack>
        <VStack className="clocks">
          <VStack>
            <Text className="clock">{clock(example.issued)}</Text>
            <Text color="secondary">{example.agency} issues the alert</Text>
          </VStack>
          <VStack className="clock-late">
            <Text className="clock">{clock(example.relayed)}</Text>
            <Text color="secondary">
              {example.state} passes it on, {duration(example.minutes)} later. It expires at{' '}
              {clock(example.expires)}
            </Text>
          </VStack>
        </VStack>
      </VStack>
      <VStack className="what-it-said">
        <Text color="secondary">What it still said at {clock(example.relayed)}</Text>
        <Text as="p" display="block" className="quote">
          {before}
          {promise && <span className="promise">{promise}</span>}
          {after}
        </Text>
      </VStack>
    </VStack>
  );
}

const PITCH = 22;

/** One lamp per warning: lit if the state passed it on, an empty red ring if it never did. */
function LampRow({ share, name }: { share: Share; name: string }) {
  const frame = useFrame();
  const columns = Math.max(Math.floor(frame.width / PITCH), 1);
  const passed = share.total - share.count;
  return (
    <VStack ref={frame.ref} className="lamp-row">
      {frame.width > 0 && (
        <svg
          width={frame.width}
          height={Math.ceil(share.total / columns) * PITCH}
          role="img"
          aria-label={`${name}: ${passed} of ${share.total} passed on`}
        >
          {Array.from({ length: share.total }, (_, index) => (
            <circle
              key={index}
              cx={(index % columns) * PITCH + 9}
              cy={Math.floor(index / columns) * PITCH + PITCH / 2}
              r={index < passed ? 7 : 6}
              className={index < passed ? 'is-lamp' : 'empty'}
            />
          ))}
        </svg>
      )}
    </VStack>
  );
}

function StateRow({
  state: { name, delay, not_relayed: missing, no_script: script },
}: {
  state: State;
}) {
  if (!missing) return null;
  return (
    <VStack as="li" className="state">
      <VStack>
        <Heading level={3} className="state-name">
          {name}
        </Heading>
        <Text color="secondary">
          {missing.count === missing.total
            ? `None of ${missing.total} passed on`
            : missing.count
              ? `${missing.count} of ${missing.total} not passed on`
              : `All ${missing.total} passed on`}
        </Text>
      </VStack>
      <LampRow share={missing} name={name} />
      <VStack>
        {delay && <Text>Typical delay {duration(delay.median_minutes)}</Text>}
        {script && (
          <Text color="secondary">
            {script.count ? `${script.count} of ${script.total}` : `None of ${script.total}`} lacked
            an Indian script
          </Text>
        )}
        {!delay && !script && (
          <Text color="secondary">
            {missing.count === missing.total ? 'No relay to time' : 'Too few to time'}
          </Text>
        )}
      </VStack>
    </VStack>
  );
}

export function States({ data }: { data: Results }) {
  const { count, total } = data.not_relayed;
  const rank = (state: State) => state.not_relayed?.percent ?? 0;
  return (
    <VStack as="section" id="states" className="page part">
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {count} of {total} warnings have no relay on record
        </Heading>
        <Text as="p" display="block" color="secondary">
          These had no state update on the public feed after 24 hours. A state may use another
          channel, so an empty ring is a gap in this feed, not proof that nobody was told. A state
          appears once it has 20 warnings.
        </Text>
      </VStack>
      <VStack as="ul" className="states">
        {[...data.states]
          .sort((a, b) => rank(b) - rank(a))
          .map((state) => (
            <StateRow key={state.name} state={state} />
          ))}
      </VStack>
    </VStack>
  );
}

const LANGUAGES: Record<string, [name: string, code: string]> = {
  PN: ['Punjabi', 'pa'],
  HI: ['Hindi', 'hi'],
  'en-IN': ['English', 'en-IN'],
};

export function Wording({ data }: { data: Results }) {
  const { no_script: script, two_languages: example } = data;
  const names = example?.texts
    .map(({ language }) => LANGUAGES[language]?.[0] ?? language)
    .join(' and ');
  return (
    <VStack as="section" id="words" className="page part">
      <VStack gap={5}>
        {example?.texts.map(({ language, text }) => {
          const code = LANGUAGES[language]?.[1];
          return (
            <Text
              key={language}
              as="p"
              display="block"
              className={code === 'en-IN' ? 'english-text' : 'script-text'}
            >
              <span lang={code}>{text.replace(/\.(?=[A-Z])/g, '. ')}</span>
            </Text>
          );
        })}
      </VStack>
      <VStack className="two-up">
        <Heading level={2} className="headline">
          {percent(script.percent)} had no text in an Indian script
        </Heading>
        <Text as="p" display="block" color="secondary">
          That is {script.count} of {script.total} state alerts, not counting five states that
          mostly write in Latin script.
          {example && ` The one above, from ${example.state}, came in ${names}.`}
        </Text>
      </VStack>
    </VStack>
  );
}

const WIDE = 10;
const TALL = 34;

/** One stroke per warning, so the few that say what to do can be counted against the rest. */
export function Advice({ data }: { data: Results }) {
  const { specific, generic, blank } = data.instruction;
  const frame = useFrame();
  const columns = Math.max(Math.floor(frame.width / WIDE), 1);
  const kinds = [specific, generic, blank].flatMap((share, index) =>
    Array<string>(share.count).fill(['stroke-says', 'stroke-stock', 'stroke-blank'][index]),
  );
  return (
    <VStack as="section" className="page part">
      <Heading level={2} className="headline">
        {specific.count} of {specific.total} say what to do
      </Heading>
      <VStack ref={frame.ref}>
        {frame.width > 0 && (
          <svg
            width={frame.width}
            height={Math.ceil(kinds.length / columns) * TALL}
            role="img"
            aria-label={`${specific.count} say what to do, ${generic.count} hold a stock line and ${blank.count} are blank`}
          >
            {kinds.map((kind, index) => (
              <rect
                key={index}
                x={(index % columns) * WIDE + 1}
                y={Math.floor(index / columns) * TALL + 1}
                width={5}
                height={TALL - 9}
                className={kind}
              />
            ))}
          </svg>
        )}
      </VStack>
      <VStack className="three-up">
        <Reading kind="stroke-says" count={specific.count}>
          give real advice in the instruction field
        </Reading>
        <Reading kind="stroke-stock" count={generic.count}>
          hold only a stock line, such as “{data.two_languages?.instruction}”
        </Reading>
        <Reading kind="stroke-blank" count={blank.count}>
          leave it blank
        </Reading>
      </VStack>
    </VStack>
  );
}

const Reading = ({
  kind,
  count,
  children,
}: {
  kind: string;
  count: number;
  children: React.ReactNode;
}) => (
  <VStack className="reading-key">
    <svg width="8" height="27" aria-hidden="true">
      <rect x="1" y="1" width="5" height="25" className={kind} />
    </svg>
    <Text as="p" display="block">
      <Text weight="semibold">{count}</Text> {children}
    </Text>
  </VStack>
);
