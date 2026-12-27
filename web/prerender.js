// Writes the overview's text into dist/index.html, so it shows before any script has loaded.
import { readFileSync, writeFileSync } from 'node:fs';
import { render } from './node_modules/.prerender/prerender.js';

const file = new URL('./dist/index.html', import.meta.url);
const html = readFileSync(file, 'utf8');
const results = html.match(/<script type="application\/json" id="results">(.*?)<\/script>/s);
const empty = '<div id="root"></div>';
if (!results || !html.includes(empty))
  throw new Error('dist/index.html has no results or no empty root to fill');
const page = render(JSON.parse(results[1]));
if (!page.includes('<h1')) throw new Error('The rendered page has no headline');
writeFileSync(
  file,
  html.replace(empty, () => `<div id="root">${page}</div>`),
);
console.log(`Wrote ${page.length} characters of page into dist/index.html`);
