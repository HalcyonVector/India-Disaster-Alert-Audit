import { renderToString } from 'react-dom/server';
import { Page } from './Page';
import type { Results } from './data';

/** The overview as HTML. */
export const render = (data: Results) => renderToString(<Page data={data} />);
