import {useEffect, useState} from 'react';
import {Banner} from '@astryxdesign/core/Banner';
import {Heading} from '@astryxdesign/core/Heading';
import {Link} from '@astryxdesign/core/Link';
import {Skeleton} from '@astryxdesign/core/Skeleton';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {Fog} from './Fog';
import {FogMap} from './FogMap';
import {Footer} from './Footer';
import {Relays} from './Relays';
import {LateWarning, States, Wording} from './Warnings';
import type {Results} from './data';

const SECTIONS = [['#states', 'States'], ['#words', 'Wording'], ['#fog', 'Fog'], ['#map', 'Map']];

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
      <VStack className="page">
        <VStack as="nav" className="top" aria-label="Sections">
          <Text weight="semibold">India Disaster Alert Audit</Text>
          {SECTIONS.map(([href, name]) => <Link key={href} href={href} color="secondary" size="sm">{name}</Link>)}
        </VStack>
        <VStack as="main">
          <VStack as="header" gap={3} className="opening">
            <Heading level={1} textWrap="balance">Do India’s disaster warnings arrive in time?</Heading>
            <Text as="p" display="block" type="large" weight="normal" color="secondary" textWrap="pretty" className="measure">
              A forecast agency issues the warning, then a state passes it on to the public. This page measures the gap.
            </Text>
          </VStack>
          {data ? (
            <>
              <Relays data={data} />
              {data.late && <LateWarning example={data.late} />}
              <States data={data} />
              <Wording data={data} />
              <Fog data={data} />
              <FogMap data={data} />
            </>
          ) : hasFailed ? (
            <Banner status="error" title="The results did not load" description="Check your connection and reload the page." />
          ) : (
            <Skeleton width="100%" height={560} />
          )}
        </VStack>
      </VStack>
      <Footer data={data} />
    </>
  );
}
