import {useEffect, useRef} from 'react';
import {VStack} from '@astryxdesign/core/VStack';
import type {Scene} from './runway';
import {createSky} from './skies';
import type {SkyName} from './skies';

export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The moment shown to people who ask for less motion. */
const STILL_SECONDS = 40.6;
/** Time starts part way in, so that no scene opens on an empty frame. */
const HEAD_START = 30;

type Props = {
  /** Must be the same function on every render. */
  create: (canvas: HTMLCanvasElement) => Scene | null;
  value: number;
  /** The share of the way to a new value covered in each frame. */
  ease?: number;
  className: string;
};

/** A drawn scene behind a page opening. It runs only while on screen, and holds still for people who ask for less motion. */
export function Backdrop({create, value, ease = 1, className}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wanted = useRef(value);
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    wanted.current = value;
    redraw.current();
  }, [value]);

  useEffect(() => {
    const element = canvas.current!;
    const scene = create(element);
    if (!scene) return;
    let frame = 0;
    let shown = wanted.current;
    const still = prefersStill();
    const paint = (now: number) => {
      shown = still ? wanted.current : shown + (wanted.current - shown) * ease;
      scene.draw(shown, still ? STILL_SECONDS : HEAD_START + now / 1000);
    };
    const loop = (now: number) => {
      paint(now);
      frame = requestAnimationFrame(loop);
    };
    if (still) redraw.current = () => paint(0);
    const sizes = new ResizeObserver(() => {
      scene.resize();
      paint(performance.now());
    });
    sizes.observe(element);
    const sight = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry.isIntersecting && !still) frame = requestAnimationFrame(loop);
    });
    sight.observe(element);
    return () => {
      cancelAnimationFrame(frame);
      redraw.current = () => {};
      sizes.disconnect();
      sight.disconnect();
      scene.stop();
    };
  }, [create, ease]);
  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}

const SKIES: Record<SkyName, Props['create']> = {
  rain: createSky('rain'),
  thunder: createSky('thunder'),
  snow: createSky('snow'),
  fire: createSky('fire'),
  cold: createSky('cold'),
  wind: createSky('wind'),
};

/** Fills the screen behind a page opening and stays put while the charts scroll over it. */
export const Sky = ({of, force = 0.5}: {of: SkyName; force?: number}) => (
  <VStack className="sky" aria-hidden="true">
    <Backdrop create={SKIES[of]} value={force} ease={0.06} className="sky-view" />
  </VStack>
);
