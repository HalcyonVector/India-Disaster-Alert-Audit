import {useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import {Banner} from '@astryxdesign/core/Banner';
import {Link} from '@astryxdesign/core/Link';
import {Text} from '@astryxdesign/core/Text';
import {Theme} from '@astryxdesign/core/theme';
import {VStack} from '@astryxdesign/core/VStack';
import {FogNight} from './FogNight';
import {FogScores, Nights} from './Fog';
import {FogMap} from './FogMap';
import {Footer} from './Footer';
import {RainDays, RainScores} from './Rain';
import {Relays} from './Relays';
import {Advice, LateWarning, States, Wording} from './Warnings';
import type {Results} from './data';
import {forecastTheme} from './themes/forecast/forecast.js';

const SECTIONS = [['#relays', 'Delays'], ['#states', 'States'], ['#words', 'Wording'], ['#rain', 'Rain'], ['#fog', 'Fog'], ['#map', 'Map']];

/** The page runs from night to morning and back, and the theme's two modes are those two kinds of light. */
const Light = ({of, children}: {of: 'night' | 'morning'; children: ReactNode}) => (
  <Theme theme={forecastTheme} mode={of === 'night' ? 'dark' : 'light'}>
    <VStack className="light">{children}</VStack>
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

export default function App() {
  const [data, setData] = useState<Results | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data.json`)
      .then(response => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then(setData, () => setHasFailed(true));
  }, []);

  return (
    <>
      <Glows />
      <VStack as="nav" className="page top" aria-label="Sections">
        <Text weight="semibold">India Disaster Alert Audit</Text>
        {SECTIONS.map(([href, name]) => <Link key={href} href={href} color="primary" size="sm">{name}</Link>)}
      </VStack>
      {data ? (
        <VStack as="main">
          <Light of="night">
            <FogNight data={data} />
            <Relays data={data} />
            {data.late && <LateWarning example={data.late} />}
          </Light>
          <VStack className="dawn" aria-hidden="true" />
          <Light of="morning">
            <States data={data} />
            <Wording data={data} />
            <Advice data={data} />
          </Light>
          <VStack className="dusk" aria-hidden="true" />
          <Light of="night">
            <RainDays data={data} />
            <RainScores data={data} />
            <FogScores data={data} />
            <Nights data={data} />
            <FogMap data={data} />
          </Light>
        </VStack>
      ) : (
        <VStack as="main" className="waiting">
          {hasFailed
            ? <Banner status="error" title="The results did not load" description="Check your connection and reload the page." />
            : <Text color="secondary">Loading the latest night</Text>}
        </VStack>
      )}
      <Footer data={data} />
    </>
  );
}
