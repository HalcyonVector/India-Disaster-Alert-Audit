import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

/**
 * An airfield from fog at night to fog in the morning. Dark mode is the night and light mode the morning.
 * Lamp colours come from runway lighting: warm white along the way, red where it ends.
 */
export const forecastTheme = defineTheme({
  name: 'forecast',
  extends: neutralTheme,
  typography: {
    scale: { base: 18, ratio: 1.2 },
    body: {
      family: 'Anek Latin Variable',
      fallbacks: "'Anek Gurmukhi Variable', ui-sans-serif, system-ui, sans-serif",
    },
    heading: { family: 'Anek Latin Variable', fallbacks: 'ui-sans-serif, system-ui, sans-serif' },
  },
  tokens: {
    '--color-background-body': ['#d9e1e4', '#0d161d'],
    '--color-background-surface': ['#e6ecee', '#16232c'],
    '--color-background-card': ['#e6ecee', '#16232c'],
    '--color-background-popover': ['#eef2f3', '#1a2933'],
    '--color-background-muted': ['#c8d3d8', '#1d2d38'],
    '--color-text-primary': ['#12202a', '#edf2f3'],
    '--color-text-secondary': ['#3f505c', '#a7b8c1'],
    '--color-text-accent': ['#12202a', '#ffe0a8'],
    '--color-accent': ['#12202a', '#ffe0a8'],
    '--color-on-accent': ['#ffffff', '#12202a'],
    '--color-border': ['#b3c1c8', '#2a3c48'],
    '--color-border-emphasized': ['#6d808b', '#5e7683'],
    '--radius-inner': '2px',
    '--radius-element': '3px',
    '--radius-container': '3px',
  },
  localTokens: {
    '--lamp': ['#12202a', '#ffdc9e'],
    '--late': ['#b8301c', '#ff6547'],
    '--unlit': ['#8b9ca5', '#54707f'],
    '--fog': ['#f3f6f7', '#7e99a7'],
    '--chill': ['#1f6f9c', '#8ecbe8'],
    '--band': ['#bccad0', '#2c4452'],
    /* Steps from night to day, the same in both modes, for the bands where the light changes. */
    '--night': '#0d161d',
    '--gloom': '#24343f',
    '--sky': '#3c5868',
    '--haze': '#566a76',
    '--pale': '#9fafb7',
    '--day': '#d9e1e4',
  },
});
