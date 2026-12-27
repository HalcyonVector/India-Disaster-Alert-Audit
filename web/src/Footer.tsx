import type { ReactNode } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Link } from '@astryxdesign/core/Link';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { day } from './data';
import type { Results } from './data';

const REPOSITORY = 'https://github.com/HalcyonVector/India-Disaster-Alert-Audit';

const Out = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} target="_blank" rel="noreferrer" hasUnderline color="primary" type="inherit">
    {children}
  </Link>
);
const Line = ({ children }: { children: ReactNode }) => (
  <Text as="p" display="block" size="sm" color="secondary">
    {children}
  </Text>
);

export function Footer({ data }: { data: Results }) {
  return (
    <VStack as="footer" className="footer">
      <VStack className="page" gap={8}>
        <VStack className="footer-columns">
          <VStack gap={3}>
            <Heading level={2} className="footer-title">
              About
            </Heading>
            <Line>
              An independent audit of the official disaster alerts on India’s public feed: how fast
              they are passed on, what they say, and whether they come true.
            </Line>
            <Line>
              This is a student project, not a warning channel. Always follow official alerts.
            </Line>
            <Line>
              {data.warnings} warnings from {day(data.from)} to {day(data.newest)}{' '}
              {data.newest.slice(0, 4)}.
            </Line>
            <Line>
              <Out href={REPOSITORY}>Source code</Out>
            </Line>
          </VStack>
          <VStack gap={3}>
            <Heading level={2} className="footer-title">
              Data
            </Heading>
            <Line>
              <Out href="https://sachet.ndma.gov.in/">NDMA SACHET</Out>: official alerts and warned
              areas
            </Line>
            <Line>
              <Out href="https://mesonet.agron.iastate.edu/request/download.phtml">
                Iowa Environmental Mesonet
              </Out>
              : airport weather reports
            </Line>
            <Line>
              <Out href="https://gpm.nasa.gov/data/imerg">NASA IMERG</Out>: satellite rain
              estimates, as archived by the Mesonet
            </Line>
            <Line>
              <Out href="https://firms.modaps.eosdis.nasa.gov/active_fire/">NASA FIRMS</Out>:
              satellite fire detections
            </Line>
            <Line>
              <Out href="https://www.geonames.org/">GeoNames</Out>: names and positions of towns,
              under CC BY 4.0
            </Line>
            <Line>
              <Out href="https://github.com/shrinivas-sn/india-disaster-alerts-api">
                India Disaster Alerts API
              </Out>
              : IDs of alerts from before collection began
            </Line>
          </VStack>
          <VStack gap={3}>
            <Heading level={2} className="footer-title">
              References
            </Heading>
            <Line>
              <Out href="https://docs.oasis-open.org/emergency/cap/v1.2/CAP-v1.2.html">
                Common Alerting Protocol 1.2
              </Out>
              : the format of every alert
            </Line>
            <Line>
              <Out href="https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm">
                NIST handbook, confidence intervals
              </Out>
              : the interval used for shares
            </Line>
            <Line>
              <Out href="https://en.wikipedia.org/wiki/Visibility">
                Visibility and the Koschmieder equation
              </Out>
              : how the runway lights fade
            </Line>
            <Line>
              <Out href={`${REPOSITORY}/blob/main/docs/fog_method.md`}>Fog</Out>,{' '}
              <Out href={`${REPOSITORY}/blob/main/docs/rain_method.md`}>rain</Out> and{' '}
              <Out href={`${REPOSITORY}/blob/main/docs/fire_cold_wind_method.md`}>
                fire, cold and wind rules
              </Out>
              : fixed before any alert was scored
            </Line>
          </VStack>
        </VStack>
        <VStack className="footer-bar">
          <Text size="sm">
            Built by{' '}
            <Text size="sm" weight="semibold">
              Sagnik
            </Text>
          </Text>
          <Text size="sm">
            GitHub: <Out href="https://github.com/HalcyonVector">@HalcyonVector</Out>
          </Text>
          <Text size="sm">
            <Out href={REPOSITORY}>Repository</Out>
          </Text>
          <Text size="sm">
            <Out href={`${REPOSITORY}/blob/main/LICENSE`}>MIT License</Out>
          </Text>
        </VStack>
      </VStack>
    </VStack>
  );
}
