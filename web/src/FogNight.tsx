import {useEffect, useRef, useState} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {Heading} from '@astryxdesign/core/Heading';
import {Selector} from '@astryxdesign/core/Selector';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {useFrame} from './Chart';
import {createScene} from './runway';
import type {Scene} from './runway';
import {day, duration, fogIn, hourLabel} from './data';
import type {Night, Results} from './data';

const HOURS = 24;
const NOON = 12;
/** How long the whole night takes to play, in seconds. */
const PLAY_SECONDS = 26;
const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const timeOf = (hour: number) => {
  const minutes = Math.round((hour * 60) / 10) * 10;
  return `${String(Math.floor(minutes / 60 + NOON) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

/** Visibility between two reports, taken on a log scale so that thin and thick fog blend evenly. */
function visibilityAt({readings}: Night, hour: number) {
  const next = readings.findIndex(([at]) => at >= hour);
  if (next < 0) return readings.at(-1)![1];
  if (next === 0) return readings[0][1];
  const [[from, before], [to, after]] = [readings[next - 1], readings[next]];
  const part = (hour - from) / (to - from);
  return Math.exp(Math.log(before + 20) * (1 - part) + Math.log(after + 20) * part) - 20;
}

const reportAt = ({readings}: Night, hour: number) => (readings.findLast(([at]) => at <= hour) ?? readings[0])[1];
const isCovered = ({alerts}: Night, hour: number) => alerts.some(([from, to]) => from <= hour && hour <= to);

/** What happened that night, in one or two sentences worked out from the reports. */
function story(night: Night) {
  const {foggy} = fogIn(night);
  const began = foggy[0];
  const fog = `Dense fog reached Amritsar airport at ${timeOf(began)}.`;
  if (isCovered(night, began)) return `${fog} An alert was already in force.`;
  const first = night.alerts.filter(([from]) => from > began && from <= foggy.at(-1)! + 0.5)[0];
  if (!first) return `${fog} No fog alert on the public feed covered it all night.`;
  return `${fog} The first alert on the public feed took effect ${duration(Math.round((first[0] - began) * 60))} later.`;
}

/** The night when fog waited longest for an alert that did come. */
function longestWait(nights: Night[]) {
  const wait = (night: Night) => {
    const {foggy} = fogIn(night);
    const first = night.alerts.find(([from, to]) => to > foggy[0] && from <= foggy.at(-1)!);
    return first ? first[0] - foggy[0] : 0;
  };
  return nights.reduce((best, night) => (wait(night) > wait(best) ? night : best)).night;
}

export function FogNight({data}: {data: Results}) {
  const nights = data.amritsar.nights.filter(night => fogIn(night).foggy.length > 0);
  const [chosen, setChosen] = useState(() => longestWait(nights));
  const night = nights.find(item => item.night === chosen)!;
  const began = fogIn(night).foggy[0];
  const [hour, setHour] = useState(() => (prefersStill() ? began + 2 : Math.max(began - 3, 0)));
  const [isPlaying, setIsPlaying] = useState(() => !prefersStill());

  useEffect(() => {
    if (!isPlaying) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const step = (Math.min(now - last, 100) / 1000) * (HOURS / PLAY_SECONDS);
      last = now;
      setHour(value => Math.min(value + step, HOURS));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isPlaying]);
  useEffect(() => {
    if (hour >= HOURS) setIsPlaying(false);
  }, [hour]);

  const choose = (next: string | null) => {
    if (!next) return;
    setChosen(next);
    setHour(Math.max(fogIn(nights.find(item => item.night === next)!).foggy[0] - 3, 0));
    setIsPlaying(!prefersStill());
  };
  const play = () => {
    if (hour >= HOURS) setHour(Math.max(began - 3, 0));
    setIsPlaying(value => !value);
  };

  const metres = reportAt(night, hour);
  return (
    <VStack as="header" className="hero">
      <Runway visibility={visibilityAt(night, hour)} />
      <VStack className="page hero-words">
        <Heading level={1} className="title">Do India’s disaster warnings arrive in time?</Heading>
        <Text as="p" display="block" className="lede">{story(night)}</Text>
      </VStack>
      <VStack className="page console">
        <VStack className="console-top">
          <VStack className="reading" role="status" aria-live="off">
            <Text className="reading-time">{timeOf(hour)}</Text>
            <Text className="reading-figure">{metres >= 5000 ? 'Over 5 km' : metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${metres} m`}</Text>
            <Text className="reading-note">visibility reported, {isCovered(night, hour) ? 'fog alert in force' : 'no fog alert'}. The lights fade to match.</Text>
          </VStack>
          <VStack className="console-controls">
            <Button label={isPlaying ? 'Pause' : 'Play the night'} variant="secondary" onClick={play} />
            <Selector label="Night beginning" isLabelHidden width={170} value={chosen} onChange={choose} options={nights.map(item => ({value: item.night, label: `Night of ${day(item.night)}`}))} />
          </VStack>
        </VStack>
        <Strip night={night} hour={hour} onMove={value => { setIsPlaying(false); setHour(value); }} />
      </VStack>
    </VStack>
  );
}

/** Draws only while on screen, and holds still for people who ask for less motion. */
function Runway({visibility}: {visibility: number}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const wanted = useRef(visibility);
  const redraw = useRef<() => void>(() => {});
  useEffect(() => {
    wanted.current = visibility;
    redraw.current();
  }, [visibility]);

  useEffect(() => {
    const element = canvas.current!;
    const scene: Scene | null = createScene(element);
    if (!scene) return;
    let frame = 0;
    const still = prefersStill();
    const paint = (now: number) => scene.draw(wanted.current, still ? 40 : now / 1000);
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
  }, []);
  return <canvas ref={canvas} className="runway" aria-hidden="true" />;
}

const HIGH = 104;
const TOP = 20;
const FLOOR = 80;

/** The whole night at once: visibility as a skyline, alerts as a bar, and a handle to move through it. */
function Strip({night, hour, onMove}: {night: Night; hour: number; onMove: (hour: number) => void}) {
  const frame = useFrame();
  const x = (at: number) => (at / HOURS) * frame.width;
  const y = (metres: number) => FLOOR - (Math.log(Math.max(metres, 40) / 40) / Math.log(250)) * (FLOOR - TOP);
  const line = night.readings.map(([at, metres], index) => `${index ? 'L' : 'M'}${x(at).toFixed(1)} ${y(metres).toFixed(1)}`).join('') + `H${frame.width}`;
  const bar = night.alerts[0];
  return (
    <VStack ref={frame.ref} className="strip">
      {frame.width > 0 && (
        <svg width={frame.width} height={HIGH} aria-hidden="true">
          <path d={`${line}V${FLOOR}L0 ${FLOOR}Z`} className="strip-air" />
          <path d={line} className="strip-line" />
          {night.alerts.map(([from, to], index) => <rect key={index} x={x(from)} y={3} width={Math.max(x(to) - x(from), 2)} height={6} className="strip-alert" />)}
          {bar && <text x={Math.min(x(bar[0]), frame.width - 112)} y={26} className="strong">Fog alert in force</text>}
          {fogIn(night).foggy.map(at => (
            <rect key={at} x={x(at)} y={FLOOR} width={x(0.5) + 0.8} height={5} className={isCovered(night, at) ? 'is-lamp' : 'is-late'} />
          ))}
          {(frame.width < 600 ? [6, 12, 18] : [3, 6, 9, 12, 15, 18, 21]).map(at => <text key={at} x={x(at)} y={HIGH - 3} textAnchor="middle">{hourLabel(at + NOON)}</text>)}
          <line x1={x(hour)} x2={x(hour)} y1={0} y2={FLOOR + 5} className="strip-hand" />
          <circle cx={x(hour)} cy={y(visibilityAt(night, hour))} r={6} className="strip-knob" />
        </svg>
      )}
      <input
        type="range"
        className="strip-input"
        min={0}
        max={HOURS}
        step={1 / 6}
        value={hour}
        onChange={event => onMove(Number(event.target.value))}
        aria-label="Time of night"
        aria-valuetext={`${timeOf(hour)}, visibility ${reportAt(night, hour)} metres`}
      />
    </VStack>
  );
}
