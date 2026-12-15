import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral';

/** Cool greys with one weather blue. The vermilion is kept for warning time or cover that was lost. */
export const forecastTheme = defineTheme({
  name: 'forecast',
  extends: neutralTheme,
  typography: {
    scale: {base: 17, ratio: 1.2},
    body: {family: 'Anek Latin Variable', fallbacks: "'Anek Gurmukhi Variable', ui-sans-serif, system-ui, sans-serif"},
    heading: {family: 'Anek Latin Variable', fallbacks: 'ui-sans-serif, system-ui, sans-serif'},
  },
  tokens: {
    '--color-background-body': ['#f5f6f6', '#101213'],
    '--color-background-surface': ['#ffffff', '#17191b'],
    '--color-background-card': ['#ffffff', '#17191b'],
    '--color-background-popover': ['#ffffff', '#1f2224'],
    '--color-background-muted': ['#eceeef', '#22262a'],
    '--color-text-primary': ['#1b1e20', '#eceeef'],
    '--color-text-secondary': ['#555c61', '#a2aaaf'],
    '--color-text-accent': ['#1f6fb2', '#6aabe0'],
    '--color-accent': ['#1f6fb2', '#4b96d6'],
    '--color-border': ['#e1e4e5', '#2b2f32'],
    '--color-border-emphasized': ['#8f999e', '#7d868c'],
    '--radius-inner': '3px',
    '--radius-element': '6px',
    '--radius-container': '8px',
  },
  localTokens: {
    '--chart-blue': ['#1f6fb2', '#4b96d6'],
    '--chart-blue-wash': ['#cfe1f0', '#1f3a52'],
    '--chart-late': ['#cf4420', '#e8663f'],
    '--chart-mark': ['#8f999e', '#7d868c'],
    '--chart-band': ['#d5dadc', '#3a4044'],
  },
});
