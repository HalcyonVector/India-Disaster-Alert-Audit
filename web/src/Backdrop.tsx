import { useEffect, useRef } from 'react';
import { VStack } from '@astryxdesign/core/VStack';
import type { Scene } from './runway';
import { createSky } from './skies';
import type { SkyName } from './skies';

export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The moment shown to people who ask for less motion. */
const STILL_SECONDS = 40.6;
/** Time starts part way in, so that no scene opens on an empty frame. */
const HEAD_START = 30;

/** How much of a scene is left behind the text once its opening has been read. */
const REST = 0.2;
/** Scenes this faint are drawn at half the frame rate. */
const FAINT = 0.5;

/** How strongly the scene shows, from 0 to 1, and optionally the value to draw it with. */
type Place = { seen: number; value?: number };

const smooth = (share: number) => {
  const t = Math.min(Math.max(share, 0), 1);
  return t * t * (3 - 2 * t);
};

/** The scene quietens as the end of the page opening rises through the window, so no edge ever scrolls past. */
const quietTo =
  (rest: number, end = 0) =>
  (canvas: HTMLCanvasElement): Place => {
    const left =
      canvas.closest('.stage')!.querySelector('header')!.getBoundingClientRect().bottom /
      window.innerHeight;
    return { seen: rest + (1 - rest) * smooth((left - end) / (1 - end)) };
  };
const afterOpening = quietTo(REST);
/** For a scene with lamps in it, which would look like data behind a chart of lamps. It is gone by the middle of the window. */
export const untilGone = quietTo(0, 0.5);

/** On the overview the sun rises in the first gap between sections and sets in the second. */
const throughTheDay = (canvas: HTMLCanvasElement): Place => {
  const stage = canvas.closest<HTMLElement>('.stage')!;
  const high = window.innerHeight;
  const gaps = [...stage.querySelectorAll('.gap')].map((gap) => {
    const { top, bottom, height } = gap.getBoundingClientRect();
    return {
      open: (Math.min(bottom, high) - Math.max(top, 0)) / high,
      turned: smooth((0.3 * high - top) / (height - 0.65 * high)),
    };
  });
  const day = gaps[0].turned * (1 - gaps[1].turned);
  stage.style.setProperty('--day-share', `${(day * 100).toFixed(1)}%`);
  return {
    seen: Math.max(
      afterOpening(canvas).seen,
      REST + (1 - REST) * smooth(Math.max(...gaps.map((gap) => gap.open)) * 1.25),
    ),
    value: day,
  };
};

type Props = {
  /** Must be the same function on every render. */
  create: (canvas: HTMLCanvasElement) => Scene | null;
  value: number;
  /** The share of the way to a new value covered in each frame. */
  ease?: number;
  /** Reads the scene's strength from how far the page has scrolled. Must be the same function on every render. */
  place?: (canvas: HTMLCanvasElement) => Place;
  className: string;
};

/** A drawn scene behind a page. It runs only while on screen, and holds still for people who ask for less motion. */
export function Backdrop({ create, value, ease = 1, place = afterOpening, className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wanted = useRef(value);
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    if (place === throughTheDay) return;
    wanted.current = value;
    redraw.current();
  }, [value, place]);

  useEffect(() => {
    const element = canvas.current!;
    const scene = create(element);
    if (!scene) return;
    let frame = 0;
    let count = 0;
    let seen = 1;
    const follow = () => {
      const next = place(element);
      seen = next.seen;
      element.style.opacity = seen.toFixed(3);
      if (next.value !== undefined) {
        wanted.current = next.value;
        redraw.current();
      }
    };
    follow();
    let shown = wanted.current;
    const still = prefersStill();
    const paint = (now: number) => {
      shown = still ? wanted.current : shown + (wanted.current - shown) * ease;
      scene.draw(shown, still ? STILL_SECONDS : HEAD_START + now / 1000);
    };
    const loop = (now: number) => {
      count += 1;
      if (seen > FAINT || (seen > 0 && count % 2)) paint(now);
      frame = requestAnimationFrame(loop);
    };
    if (still) redraw.current = () => paint(0);
    const sizes = new ResizeObserver(() => {
      scene.resize();
      follow();
      paint(performance.now());
    });
    sizes.observe(element);
    const sight = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting && !still) frame = requestAnimationFrame(loop);
    });
    sight.observe(element);
    window.addEventListener('scroll', follow, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      redraw.current = () => {};
      sizes.disconnect();
      sight.disconnect();
      window.removeEventListener('scroll', follow);
      scene.stop();
    };
  }, [create, ease, place]);
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}

const SKIES: Record<SkyName, Props['create']> = {
  rain: createSky('rain'),
  thunder: createSky('thunder'),
  snow: createSky('snow'),
  fire: createSky('fire'),
  cold: createSky('cold'),
  wind: createSky('wind'),
  place: createSky('place'),
  all: createSky('all'),
};

/** Fills the window behind a whole page and stays put while everything scrolls over it. */
export const Sky = ({ of, force = 0.5 }: { of: SkyName; force?: number }) => (
  <VStack className="sky" aria-hidden="true">
    <Backdrop
      create={SKIES[of]}
      value={force}
      ease={of === 'all' ? 0.25 : 0.06}
      place={of === 'all' ? throughTheDay : afterOpening}
      className="sky-view"
    />
  </VStack>
);
