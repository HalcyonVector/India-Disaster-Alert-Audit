import { createRoot, hydrateRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import './themes/forecast/forecast.css';
import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource-variable/anek-gurmukhi';
import './styles.css';
import { Page } from './Page';
import { inAddress } from './types';

const root = document.getElementById('root')!;
const page = <Page data={JSON.parse(document.getElementById('results')!.textContent!)} />;
// The published page holds the overview for all states, so any other address is drawn afresh over it.
if (root.hasChildNodes() && !inAddress('type') && !inAddress('state')) hydrateRoot(root, page);
else flushSync(() => createRoot(root).render(page));
document.documentElement.classList.remove('elsewhere');
