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
import {RainDays, RainScores} from './Rain';
import {Relays} from './Relays';
import {Snowline} from './Snow';
import {Storms, ThunderScores} from './Thunder';
import {Advice, LateWarning, States, Wording} from './Warnings';
import {Wind, WindNotes} from './Wind';
import {plural} from './data';
import type {Results} from './data';
import {forecastTheme} from './themes/forecast/forecast.js';
import {OVERVIEW, TYPES, addressOf} from './types';

type Mood = 'night' | 'morning';
type Open = (type: string) => void;
const SITE = 'India Disaster Alert Audit';

/** Pages run between night and morning, and the theme's two modes are those two kinds of light. */
const Light = ({of, tint = OVERVIEW, children}: {of: Mood; tint?: string; children: ReactNode}) => (
  <Theme theme={forecastTheme} mode={of === 'night' ? 'dark' : 'light'}>
    <VStack className={`light of-${tint}`}>{children}</VStack>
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

const Dusk = () => <VStack className="dusk" aria-hidden="true" />;

function Overview({data, onOpen}: {data: Results; onOpen: Open}) {
  return (
    <>
      <Light of="night">
        <Board data={data} onOpen={onOpen} />
        <Relays data={data} />
        {data.late && <LateWarning example={data.late} />}
      </Light>
      <VStack className="dawn" aria-hidden="true" />
      <Light of="morning">
        <States data={data} />
        <Wording data={data} />
        <Advice data={data} />
      </Light>
      <Dusk />
    </>
  );
}

type Page = {mood: Mood; show: (data: Results) => ReactNode; after?: (data: Results) => ReactNode};

/** What each type shows before the part that every type shares. Cold opens in morning light. */
const PAGES: Record<string, Page> = {
  fog: {
    mood: 'night',
    show: data => (
      <>
        <FogNight data={data} />
        <FogScores data={data} />
        <Nights data={data} />
        <FogMap data={data} />
      </>
    ),
  },
  rain: {mood: 'night', show: data => <><RainDays data={data} /><RainScores data={data} /></>},
  thunder: {mood: 'night', show: data => <><Storms data={data} /><ThunderScores data={data} /></>},
  snow: {mood: 'night', show: data => <Snowline data={data} />},
  fire: {mood: 'night', show: data => <><Fires data={data} /><FireFacts data={data} /></>},
  cold: {mood: 'morning', show: data => <Cold data={data} />, after: data => <ColdNotes data={data} />},
  wind: {mood: 'night', show: data => <><Wind data={data} /><WindNotes data={data} /></>},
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

function TypePage({data, type}: {data: Results; type: string}) {
  const page = PAGES[type];
  const mood = page?.mood ?? 'night';
  return (
    <>
      <Light of={mood} tint={type}>{page ? page.show(data) : <Plain data={data} type={type} />}</Light>
      {mood === 'morning' && <Dusk />}
      <Light of="night" tint={type}>
        {page?.after?.(data)}
        <Passage data={data} type={type} />
      </Light>
    </>
  );
}

const typeInAddress = () => new URLSearchParams(window.location.search).get('type') ?? OVERVIEW;

export default function App() {
  const [data, setData] = useState<Results | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const [wanted, setWanted] = useState(typeInAddress);
  const main = useRef<HTMLElement>(null);
  const hasMoved = useRef(false);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data.json`)
      .then(response => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then(setData, () => setHasFailed(true));
    const follow = () => setWanted(typeInAddress());
    window.addEventListener('popstate', follow);
    return () => window.removeEventListener('popstate', follow);
  }, []);

  const types = data ? Object.keys(data.types).sort((a, b) => data.types[b].warnings - data.types[a].warnings) : [];
  const type = types.includes(wanted) ? wanted : OVERVIEW;
  useEffect(() => {
    document.title = type === OVERVIEW ? SITE : `${TYPES[type].name} warnings, ${SITE}`;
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
      <Light of="night" tint={type}>
        <VStack className="page top">
          <Text weight="semibold">{SITE}</Text>
          {data && (
            <TabList value={type} onChange={open} role="tablist" aria-label="Disaster types">
              <Tab value={OVERVIEW} label="All" panelId="dashboard" />
              {types.map(name => <Tab key={name} value={name} label={TYPES[name].name} panelId="dashboard" />)}
            </TabList>
          )}
        </VStack>
      </Light>
      {data ? (
        <VStack as="main" id="dashboard" key={type} ref={main} tabIndex={-1}>
          {type === OVERVIEW ? <Overview data={data} onOpen={open} /> : <TypePage data={data} type={type} />}
        </VStack>
      ) : (
        <VStack as="main" className="waiting">
          {hasFailed
            ? <Banner status="error" title="The results did not load" description="Check your connection and reload the page." />
            : <Text color="secondary">Loading the latest warnings</Text>}
        </VStack>
      )}
      <Footer data={data} />
    </>
  );
}
