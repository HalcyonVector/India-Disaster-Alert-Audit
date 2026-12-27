import { StrictMode } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { forecastTheme } from './themes/forecast/forecast.js';
import App from './App';
import type { Results } from './data';

/** The whole page. The build renders it to HTML and the browser takes over from there, so both must use this. */
export const Page = ({ data }: { data: Results }) => (
  <StrictMode>
    <Theme theme={forecastTheme} mode="dark">
      <App data={data} />
    </Theme>
  </StrictMode>
);
