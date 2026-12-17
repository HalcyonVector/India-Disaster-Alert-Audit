import {useEffect, useRef, useState} from 'react';
import type {ReactNode} from 'react';
import {Banner} from '@astryxdesign/core/Banner';
import {Heading} from '@astryxdesign/core/Heading';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {Text} from '@astryxdesign/core/Text';
import {Theme} from '@astryxdesign/core/theme';
import {VStack} from '@astryxdesign/core/VStack';
import {Board} from './Board';
import {Cold, ColdNotes} from './Cold';
import {FireFacts, Fires} from './Fire';
import {FogNight} from './FogNight';
import {FogScores, Nights} from './Fog';
import {FogMap} from './FogMap';
import {Footer} from './Footer';
import {Passage} from './Passage';
import {Place} from './Place';
import {RainDays, RainScores} from './Rain';
import {Relays} from './Relays';
import {Snowline} from './Snow';
import {Storms, ThunderScores} from './Thunder';
import {Advice, LateWarning, States, Wording} from './Warnings';
import {Wind, WindNotes} from './Wind';
import {plural, useFile} from './data';
import type {Airfield, Results} from './data';
import {forecastTheme} from './themes/forecast/forecast.js';
import {OVERVIEW, PLACE, TYPES, addressOf} from './types';

type Mood = 'night' | 'morning';
type Open = (type: string) => void;
const SITE = 'India Disaster Alert Audit';

/** Pages run between night and morning, and the theme's two modes are those two kinds of light. */
const Light = ({of, className = '', children}: {of: Mood; className?: string; children: ReactNode}) => (
  <Theme theme={forecastTheme} mode={of === 'night' ? 'dark' : 'light'}>
    <VStack className={`light ${className}`}>{children}</VStack>
  </Theme>
);

/** Lamp glows shared by every chart drawn at night. */
const Glows = () => (
  <svg width="0" height="0" className="glows" aria-hidden="true">
    <defs>
      {['lamp', 'late'].map(kind => (
        <radialGradient key={kind} id={`glow-${kind}`}>
          <stop offset="0" className={`glow-${kind}`} stopOpacity="0.55" />
          <stop offset="0.4" className={`glow-${kind}`} stopOpacity="0.16" />
          <stop offset="1" className={`glow-${kind}`} stopOpacity="0" />
        </radialGradient>
      ))}
    </defs>
  </svg>
);

/** An open stretch of the scene, where the light changes between two sections. */
const Gap = ({of}: {of: string}) => <VStack className={`gap ${of}`} aria-hidden="true" />;

function Overview({data, onOpen}: {data: Results; onOpen: Open}) {
  return (
    <>
      <Board data={data} onOpen={onOpen} />
      <Relays data={data} />
      {data.late && <LateWarning example={data.late} />}
      <Gap of="sunrise" />
      <Light of="morning">
        <States data={data} />
        <Wording data={data} />
        <Advice data={data} />
      </Light>
      <Gap of="sunset" />
    </>
  );
}

/** One chosen airport drives both the runway and the chart of its nights. */
function FogPage({data}: {data: Results}) {
  const {file: others} = useFile<Airfield[]>('airfields.json');
  const [name, setName] = useState(data.amritsar.name);
  const airfields = [data.amritsar, ...(others ?? [])];
  const airfield = airfields.find(item => item.name === name)!;
  return (
    <>
      <FogNight airfield={airfield} airfields={airfields} onChoose={setName} />
      <FogScores data={data} />
      <Nights airfield={airfield} />
      <FogMap data={data} />
    </>
  );
}

/** What each type shows before the part that every type shares. */
const PAGES: Record<string, (data: Results) => ReactNode> = {
  fog: data => <FogPage data={data} />,
  rain: data => <><RainDays data={data} /><RainScores data={data} /></>,
  thunder: data => <><Storms data={data} /><ThunderScores data={data} /></>,
  snow: data => <Snowline data={data} />,
  fire: data => <><Fires data={data} /><FireFacts data={data} /></>,
  cold: data => <><Cold data={data} /><ColdNotes data={data} /></>,
  wind: data => <><Wind data={data} /><WindNotes data={data} /></>,
};

/** A type that has appeared in the feed but has no study of its own yet. */
const Plain = ({data, type}: {data: Results; type: string}) => (
  <VStack as="header" className="page board">
    <Heading level={1} className="title">{plural(data.types[type].warnings, `${TYPES[type].one} warning`)} so far</Heading>
    <Text as="p" display="block" className="lede">
      This type is new in the feed, so this project does not yet check whether its warnings come true. How they travelled is below.
    </Text>
  </VStack>
);

const TypePage = ({data, type}: {data: Results; type: string}) => (
  <>
    {PAGES[type]?.(data) ?? <Plain data={data} type={type} />}
    <Passage data={data} type={type} />
  </>
);

const typeInAddress = () => new URLSearchParams(window.location.search).get('type') ?? OVERVIEW;

export default function App() {
  const {file: data, hasFailed} = useFile<Results>('data.json');
  const [wanted, setWanted] = useState(typeInAddress);
  const main = useRef<HTMLElement>(null);
  const hasMoved = useRef(false);
  useEffect(() => {
    const follow = () => setWanted(typeInAddress());
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, []);

  const types = data ? Object.keys(data.types).sort((a, b) => data.types[b].warnings - data.types[a].warnings) : [];
  const type = wanted === PLACE || types.includes(wanted) ? wanted : OVERVIEW;
  useEffect(() => {
    document.title = type === OVERVIEW ? SITE : type === PLACE ? `Find your place, ${SITE}` : `${TYPES[type].name} warnings, ${SITE}`;
    // A row opened on the overview is gone afterwards, so the keyboard continues from the new page.
    if (hasMoved.current && document.activeElement === document.body) main.current?.focus({preventScroll: true});
  }, [type]);

  const open: Open = next => {
    if (next === type) return;
    hasMoved.current = true;
    window.history.pushState(null, '', addressOf(next));
    setWanted(next);
    window.scrollTo({top: 0, behavior: 'instant'});
  };

  return (
    <>
      <Glows />
      {/* Cold is the one page in morning light. */}
      <Light of={type === 'cold' ? 'morning' : 'night'} className={`stage of-${type}`}>
        <VStack className="page top">
          <Text weight="semibold">{SITE}</Text>
          {data && (
            <TabList value={type} onChange={open} role="tablist" aria-label="Disaster types">
              <Tab value={OVERVIEW} label="All" panelId="dashboard" />
              <Tab value={PLACE} label="Your place" panelId="dashboard" />
              {types.map(name => <Tab key={name} value={name} label={TYPES[name].name} panelId="dashboard" />)}
            </TabList>
          )}
        </VStack>
        {data ? (
          <VStack as="main" id="dashboard" key={type} ref={main} tabIndex={-1}>
            {type === OVERVIEW ? <Overview data={data} onOpen={open} /> : type === PLACE ? <Place data={data} /> : <TypePage data={data} type={type} />}
          </VStack>
        ) : (
          <VStack as="main" className="waiting">
            {hasFailed
              ? <Banner status="error" title="The results did not load" description="Check your connection and reload the page." />
              : <Text color="secondary">Loading the latest warnings</Text>}
          </VStack>
        )}
        <VStack className="nightfall" aria-hidden="true" />
      </Light>
      <Footer data={data} />
    </>
  );
}
