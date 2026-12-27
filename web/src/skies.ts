/**
 * The sky behind each dashboard, drawn like the runway: one small program per scene, no pictures.
 *
 * `force` runs from 0 to 1 and comes from the data where the data has a day to show, such as how wet or fiery it was.
 * Brightness is held down where text and charts lie over a scene. Lightning swells and fades slowly and never flickers.
 */
import type { Scene } from './runway';

export type SkyName = 'rain' | 'thunder' | 'snow' | 'fire' | 'cold' | 'wind' | 'place' | 'all';

const VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

const SHARED = `
precision highp float;
uniform vec2 size;
uniform float time;
uniform float force;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) {
  float sum = 0.0, gain = 0.5;
  for (int i = 0; i < 5; i++) { sum += gain * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.1; gain *= 0.5; }
  return sum;
}
float ridge(vec2 p) {
  float sum = 0.0, gain = 0.5, last = 1.0;
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(noise(p) * 2.0 - 1.0);
    n *= n;
    sum += n * gain * last;
    last = n;
    p = mat2(1.7, 1.1, -1.1, 1.7) * p + 5.3;
    gain *= 0.52;
  }
  return sum;
}
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;

const END = `
void main() {
  vec2 uv = gl_FragCoord.xy / size;
  vec2 p = (gl_FragCoord.xy - 0.5 * size) / size.y;
  vec3 colour = scene(uv, p);
  colour += (hash(gl_FragCoord.xy + fract(time)) - 0.5) / 180.0;
  gl_FragColor = vec4(colour, 1.0);
}
`;

/** Low cloud, curtains of rain and drops ringing on flood water. Wetter days bring more of it. */
const RAIN = `
float streaks(vec2 p, float scale, float speed, float amount) {
  p.x += p.y * 0.14;
  vec2 q = p * vec2(scale, scale * 0.085);
  float column = floor(q.x);
  q.y += time * speed + hash(vec2(column, 7.0)) * 40.0;
  float drop = hash(vec2(column, floor(q.y)));
  float along = fract(q.y), across = abs(fract(q.x) - 0.5);
  return step(1.0 - amount, drop) * smoothstep(0.16, 0.0, across) * smoothstep(0.0, 0.08, along) * smoothstep(0.62, 0.1, along);
}
float rings(vec2 ground) {
  vec2 cell = floor(ground), at = fract(ground) - 0.5;
  float start = hash(cell), age = fract(time * 0.7 + start);
  vec2 shift = (vec2(hash(cell + floor(time * 0.7 + start)), hash(cell + 9.0)) - 0.5) * 0.4;
  float r = length(at - shift);
  return smoothstep(0.05, 0.0, abs(r - age * 0.3)) * (1.0 - age) * step(hash(cell + 3.0), 0.35 + 0.6 * force);
}
vec3 scene(vec2 uv, vec2 p) {
  float low = clouds(vec2(p.x * 1.2 + time * 0.014, p.y * 2.8));
  float deck = clouds(vec2(p.x * 2.4 - time * 0.02 + low * 1.6, p.y * 5.2 + low));
  vec3 colour = mix(vec3(0.085, 0.150, 0.178), vec3(0.030, 0.062, 0.082), smoothstep(0.1, 0.95, uv.y));
  colour *= 0.35 + 1.75 * deck * mix(0.8, 1.35, smoothstep(0.45, 1.0, uv.y));
  float curtain = noise(vec2(p.x * 4.0 + p.y * 0.6 - time * 0.05, 3.0)) * noise(vec2(p.x * 11.0 + p.y * 1.5 + time * 0.08, 8.0));
  colour += vec3(0.075, 0.125, 0.145) * curtain * (0.3 + force) * smoothstep(0.95, 0.35, uv.y);
  float shore = 0.17;
  if (uv.y < shore) {
    float away = 0.05 / (shore - uv.y + 0.012);
    vec2 ground = vec2(p.x * away * 9.0, away * 9.0);
    float gleam = noise(vec2(p.x * 14.0, uv.y * 90.0 + time * 0.8));
    vec3 water = mix(vec3(0.026, 0.060, 0.076), colour * 0.75, 0.45) + vec3(0.030, 0.050, 0.056) * gleam;
    colour = mix(colour, water, smoothstep(0.0, 0.05, shore - uv.y));
    colour += vec3(0.20, 0.30, 0.33) * rings(ground) * smoothstep(3.2, 0.4, away);
  }
  float amount = 0.10 + 0.55 * force;
  float fall = streaks(p, 46.0, 2.6, amount) * 0.30 + streaks(p + 3.7, 85.0, 3.3, amount) * 0.17 + streaks(p + 8.1, 150.0, 4.0, amount) * 0.10;
  return colour + vec3(0.62, 0.80, 0.86) * fall;
}
`;

/** A storm cloud lit from inside every few seconds. It throws no bolts, because every bolt on the page is a warning. */
const THUNDER = `
float glow(float span, float seed, out vec2 at) {
  float slot = floor(time / span + seed), since = (time / span + seed - slot) * span;
  at = vec2((hash(vec2(slot, seed)) - 0.5) * size.x / size.y * 0.95, 0.12 + 0.22 * hash(vec2(seed, slot)));
  return smoothstep(0.0, 0.22, since) * exp(-since * 1.15) * (0.55 + 0.45 * hash(vec2(slot, 4.0)));
}
float heaps(vec2 p) {
  float sum = 0.0, gain = 0.5;
  for (int i = 0; i < 5; i++) { sum += gain * abs(noise(p) * 2.0 - 1.0); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 11.7; gain *= 0.5; }
  return sum;
}
vec3 scene(vec2 uv, vec2 p) {
  vec2 drift = vec2(time * 0.010, 0.0);
  float warp = clouds(p * vec2(1.4, 2.2) + drift);
  vec2 q = p * vec2(1.9, 2.9) + warp * 1.3 - drift * 1.5;
  float heap = heaps(q), toward = heaps(q + vec2(-0.07, 0.10));
  float base = 0.02 + 0.16 * (warp - 0.5) + 0.05 * heap;
  float cloud = smoothstep(base - 0.05, base + 0.08, p.y);
  vec3 air = mix(vec3(0.118, 0.142, 0.158), vec3(0.052, 0.067, 0.094), smoothstep(-0.42, 0.05, p.y));
  float shaft = noise(vec2(p.x * 5.0 + p.y * 0.9 + time * 0.04, 2.0)) * noise(vec2(p.x * 19.0 + p.y * 2.0, 5.0));
  air += vec3(0.070, 0.088, 0.105) * shaft * smoothstep(-0.45, 0.0, p.y);
  float relief = clamp(0.46 + (heap - toward) * 1.9, 0.0, 1.0);
  float round = smoothstep(0.05, 0.55, heap);
  vec3 body = mix(vec3(0.034, 0.042, 0.060), vec3(0.275, 0.308, 0.362), relief * (0.35 + 0.65 * round));
  body *= 0.62 + 0.75 * smoothstep(0.0, 0.5, p.y);
  vec2 a, b;
  float first = glow(7.0, 0.13, a), second = glow(11.0, 0.61, b);
  float inside = first * exp(-length((p - a) * vec2(1.0, 1.6)) * 3.0) + 0.7 * second * exp(-length((p - b) * vec2(1.0, 1.6)) * 3.8);
  body += vec3(0.58, 0.66, 0.86) * inside * (0.18 + 0.9 * round + 0.6 * relief);
  vec3 colour = mix(air, body, cloud);
  colour += vec3(0.16, 0.18, 0.23) * first * exp(-abs(p.x - a.x) * 2.2) * (1.0 - cloud);
  float land = -0.36 + 0.035 * noise(vec2(p.x * 3.0, 1.0)) + 0.010 * noise(vec2(p.x * 30.0, 2.0));
  return min(mix(vec3(0.022, 0.027, 0.038), colour, smoothstep(land - 0.002, land + 0.004, p.y)), vec3(0.37, 0.41, 0.50));
}
`;

/** High ranges under the moon, with snow falling between them and the eye. */
const SNOW = `
float flakes(vec2 p, float scale, float speed, float reach) {
  p.y += time * speed;
  p.x += sin(time * 0.35 + p.y * 3.0) * 0.02 + time * speed * 0.22;
  vec2 cell = floor(p * scale), at = fract(p * scale) - 0.5;
  vec2 shift = (vec2(hash(cell), hash(cell + 31.0)) - 0.5) * 0.7;
  return smoothstep(reach, reach * 0.15, length(at - shift)) * step(0.45, hash(cell + 11.0));
}
vec3 scene(vec2 uv, vec2 p) {
  vec2 moon = size.x > size.y ? vec2(0.26, 0.36) : vec2(0.14, 0.40);
  float far = length(p - moon);
  vec3 colour = mix(vec3(0.150, 0.245, 0.370), vec3(0.030, 0.062, 0.125), smoothstep(-0.05, 0.5, p.y));
  colour += vec3(0.30, 0.40, 0.52) * exp(-far * 5.5) + vec3(0.80, 0.86, 0.90) * smoothstep(0.027, 0.024, far) * step(size.y, size.x);
  vec2 star = floor(p * 90.0);
  colour += vec3(0.75) * step(0.992, hash(star)) * smoothstep(0.35, 0.0, length(fract(p * 90.0) - 0.5)) * smoothstep(0.05, 0.4, p.y) * smoothstep(0.08, 0.25, far);
  for (int i = 0; i < 4; i++) {
    float k = float(i);
    float seed = 11.7 * k + 2.0;
    float top = 0.36 - k * 0.135 + (ridge(vec2(p.x * (1.15 + 0.35 * k) + seed, seed)) - 0.62) * (0.40 - 0.05 * k);
    top -= (1.0 - smoothstep(-0.75, 0.25, p.x)) * (0.15 - 0.04 * k);
    float depth = top - p.y;
    if (depth > 0.0) {
      float fan = (noise(vec2(p.x * 2.6 + seed, depth * 3.0)) - 0.5) * 1.1;
      vec2 face = vec2((p.x + fan * depth) * (5.5 + 1.5 * k) + seed, depth * (2.0 + 0.5 * k) + seed);
      float here = ridge(face), beside = ridge(face + vec2(0.070, 0.012));
      float light = clamp(0.56 + (beside - here) * 2.3, 0.0, 1.0);
      float bare = smoothstep(0.60, 0.88, noise(face * vec2(3.0, 5.0)) * 0.55 + (1.0 - light) * 0.45 + depth * 0.55);
      vec3 snow = mix(vec3(0.120, 0.205, 0.330), vec3(0.660, 0.760, 0.860), light * light * (3.0 - 2.0 * light));
      vec3 wall = mix(snow, vec3(0.040, 0.066, 0.105), bare * 0.55);
      vec3 mist = vec3(0.125, 0.205, 0.310);
      colour = mix(wall * (0.85 - 0.14 * k), mist, clamp(0.36 - 0.09 * k + depth * 1.5, 0.0, 0.93));
      colour = mix(colour, mist * 1.35, smoothstep(0.006, 0.0, depth) * 0.25);
    }
  }
  float drift = clouds(vec2(p.x * 1.4 - time * 0.02, p.y * 3.0));
  colour = mix(colour, vec3(0.050, 0.098, 0.165), smoothstep(0.10, -0.34, p.y) * (0.70 + 0.35 * drift));
  float fall = flakes(p, 7.0, 0.085, 0.050) * 0.60 + flakes(p + 4.1, 13.0, 0.060, 0.075) * 0.50 + flakes(p + 9.4, 24.0, 0.042, 0.14) * 0.35 + flakes(p + 2.6, 42.0, 0.028, 0.18) * 0.22;
  return colour + vec3(0.80, 0.88, 0.96) * fall * 0.75;
}
`;

/** A forest with fire behind the trunks. The glow grows with the number of hot spots seen that day. */
const FIRE = `
float trunks(vec2 p, float scale, float seed, float lean) {
  float total = 0.0;
  for (int i = -1; i <= 1; i++) {
    float cell = floor(p.x * scale) + float(i);
    float centre = (cell + 0.5 + (hash(vec2(cell, seed)) - 0.5) * 0.7) / scale;
    float thin = (0.05 + 0.08 * hash(vec2(cell, seed + 3.0))) / scale;
    float bend = (hash(vec2(cell, seed + 5.0)) - 0.5) * lean * (p.y + 0.5) + (noise(vec2(p.y * 9.0, cell)) - 0.5) * 0.012;
    total = max(total, smoothstep(thin * 1.25 + 0.001, thin, abs(p.x - centre - bend)));
  }
  return total;
}
float canopy(vec2 p, float line, float seed) {
  float edge = line + 0.09 * (noise(vec2(p.x * 5.0, seed)) - 0.5) + 0.05 * (noise(vec2(p.x * 17.0, seed + 4.0)) - 0.5);
  float leaf = clouds(vec2(p.x * 15.0 + seed, p.y * 18.0));
  return smoothstep(0.43, 0.50, leaf + 0.20 - abs(p.y - edge + 0.045) * 4.2);
}
vec3 scene(vec2 uv, vec2 p) {
  float heat = (0.70 + 0.45 * force) * (size.x > size.y ? 1.0 : 0.62);
  float breath = 0.90 + 0.10 * noise(vec2(time * 0.7, 1.0));
  vec2 rise = vec2(p.x * 1.6 + time * 0.012, p.y * 2.2 - time * 0.045);
  float swirl = clouds(rise), smoke = clouds(rise * 1.7 + swirl * 1.9);
  float up = clamp(p.y + 0.36, 0.0, 1.0);
  float spread = 0.60 + 0.65 * noise(vec2(p.x * 2.1, 4.0 + time * 0.03));
  vec3 colour = vec3(0.040, 0.027, 0.023);
  colour += vec3(0.50, 0.130, 0.030) * exp(-up * 4.6 / spread) * heat * breath;
  colour += vec3(0.210, 0.078, 0.042) * exp(-up * 1.9) * smoke * smoke * 2.3 * heat;
  float tongue = clouds(vec2(p.x * 8.0, p.y * 4.5 - time * 0.55)) + 0.35 * noise(vec2(p.x * 23.0, p.y * 11.0 - time * 1.3));
  float flame = smoothstep(0.30, 0.95, tongue * spread * 1.15 - (p.y + 0.365) * 3.6) * smoothstep(-0.41, -0.35, p.y);
  colour += mix(vec3(0.62, 0.150, 0.020), vec3(1.0, 0.56, 0.16), flame) * flame * heat * breath * 0.85;
  float back = max(trunks(p, 12.0, 1.0, 0.10) * step(p.y, -0.10), canopy(p, -0.09, 2.0));
  colour = mix(colour, vec3(0.110, 0.038, 0.020) * heat, back * 0.85);
  float front = max(trunks(p + 0.31, 4.2, 7.0, 0.16) * step(p.y, 0.02), canopy(p, 0.045, 9.0) * 0.96);
  colour = mix(colour, vec3(0.034, 0.017, 0.013), front);
  float ground = -0.385 + 0.030 * noise(vec2(p.x * 4.0, 3.0)) + 0.014 * noise(vec2(p.x * 31.0, 6.0));
  colour = mix(vec3(0.050, 0.026, 0.018), colour, smoothstep(ground - 0.003, ground + 0.012, p.y));
  for (int i = 0; i < 3; i++) {
    float k = float(i), scale = 11.0 + 8.0 * k;
    vec2 q = p + vec2(sin(time * 0.5 + p.y * 7.0 + k) * 0.022, -time * (0.055 + 0.022 * k));
    vec2 cell = floor(q * scale), at = fract(q * scale) - 0.5 - (vec2(hash(cell), hash(cell + 13.0)) - 0.5) * 0.7;
    float twinkle = 0.5 + 0.5 * sin(time * 1.1 + hash(cell + 2.0) * 40.0);
    float alive = step(0.86 - 0.08 * force, hash(cell + 5.0)) * smoothstep(0.30, -0.25, p.y) * step(-0.37, p.y);
    // Sparks stay off the map, where a bright point means a fire seen from space.
    if (size.x > 1.15 * size.y) alive *= smoothstep(-0.10, -0.26, p.x);
    colour += vec3(1.0, 0.46, 0.14) * smoothstep(0.085, 0.0, length(at)) * twinkle * alive * 0.8;
  }
  return min(colour, vec3(0.92, 0.46, 0.16));
}
`;

/** A freezing morning through a window: low sun in mist, and frost grown in from the edges of the glass. */
const COLD = `
float needles(vec2 p) {
  float best = 0.0;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    vec2 q = turn(1.047 * k + 0.35) * p;
    q += (vec2(noise(p * 3.0 + k), noise(p * 3.0 + 7.0 + k)) - 0.5) * 0.35;
    float stem = abs(fract(q.x * 5.0) - 0.5);
    float barb = abs(fract(q.y * 26.0 + stem * 9.0) - 0.5);
    float on = step(0.35, hash(vec2(floor(q.x * 5.0), k)));
    best = max(best, on * (smoothstep(0.06, 0.0, abs(stem - 0.25) - 0.01) + smoothstep(0.30, 0.0, barb) * smoothstep(0.24, 0.05, abs(stem - 0.25)) * 0.75));
  }
  return clamp(best, 0.0, 1.0);
}
vec3 scene(vec2 uv, vec2 p) {
  vec2 sun = size.x > size.y ? vec2(0.085, 0.27) : vec2(0.10, 0.28);
  float far = length(p - sun);
  vec3 colour = mix(vec3(0.800, 0.848, 0.872), vec3(0.625, 0.735, 0.805), smoothstep(-0.2, 0.55, p.y));
  colour += vec3(0.20, 0.165, 0.110) * exp(-far * 3.4) + vec3(0.16, 0.145, 0.11) * smoothstep(0.046, 0.040, far) * step(size.y, size.x);
  float mist = clouds(vec2(p.x * 1.6 + time * 0.016, p.y * 5.0));
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float line = 0.015 - 0.075 * k + 0.055 * noise(vec2(p.x * (2.2 + k) + k * 9.0, k)) + 0.018 * noise(vec2(p.x * (26.0 + 16.0 * k), 5.0 + k));
    vec3 trees = mix(vec3(0.590, 0.700, 0.765), vec3(0.510, 0.625, 0.700), k * 0.5);
    float body = smoothstep(0.004, -0.004, p.y - line) * exp(-max(line - p.y, 0.0) * 13.0);
    colour = mix(colour, trees, body * (0.75 - 0.3 * mist));
  }
  colour = mix(colour, vec3(0.835, 0.882, 0.906), smoothstep(0.02, -0.18, p.y) * (0.65 + 0.4 * mist));
  vec2 edge = min(uv, 1.0 - uv) * vec2(size.x / size.y, 1.0);
  float border = min(edge.x, edge.y);
  float reach = (size.x > size.y ? 0.05 : 0.02) + 0.17 * clouds(p * 2.6 + 4.0);
  float grown = smoothstep(reach, reach * 0.15, border);
  float ice = needles(p * 1.9);
  colour = mix(colour, vec3(0.965, 0.982, 0.990), grown * (0.30 + 0.65 * ice));
  colour -= vec3(0.12, 0.075, 0.045) * grown * (1.0 - ice) * 0.45;
  vec2 cell = floor((p + vec2(time * 0.004, time * 0.008)) * 30.0);
  vec2 at = fract((p + vec2(time * 0.004, time * 0.008)) * 30.0) - 0.5;
  colour += vec3(0.25) * step(0.95, hash(cell)) * smoothstep(0.12, 0.0, length(at)) * (0.5 + 0.5 * sin(time * 0.9 + hash(cell + 3.0) * 30.0));
  return colour;
}
`;

/** A cyclone from above, turning anticlockwise as they do north of the equator, over a dark sea. */
const WIND = `
vec3 scene(vec2 uv, vec2 p) {
  bool wide = size.x > size.y;
  vec2 d = p - (wide ? vec2(0.40, 0.10) : vec2(0.10, 0.13));
  d.y *= 1.18;
  float r = length(d), span = wide ? 1.0 : 0.72;
  float spin = -1.9 * log(r / span + 0.07) - time * 0.028;
  vec2 q = turn(spin) * d / span;
  float band = 0.5 + 0.5 * cos(2.0 * atan(q.y, q.x + 1e-5));
  float puff = clouds(turn(-time * 0.028) * d * 9.0 + q * 2.0);
  float fine = 0.55 * clouds(q * 6.5 + 3.0) + 0.45 * puff;
  float broad = clouds(q * 2.6 + fine * 0.5);
  float wall = smoothstep(0.030, 0.072, r / span);
  float cover = smoothstep(0.36, 0.70, broad * 0.62 + puff * 0.22 + band * 0.34 + 0.50 * exp(-r / span * 5.0) - r / span * 0.30) * wall;
  vec2 sun = turn(spin) * (d + vec2(0.012, -0.016)) / span;
  float relief = clamp(0.55 + (clouds(q * 6.5 + 3.0) - clouds(sun * 6.5 + 3.0)) * 2.6 + (puff - clouds(turn(-time * 0.028) * (d + vec2(0.010, -0.013)) * 9.0 + q * 2.0)) * 3.4, 0.0, 1.0);
  vec2 sea = vec2(p.x * 26.0 + noise(p * 8.0) * 3.0, p.y * 60.0 + time * 0.25);
  vec3 colour = mix(vec3(0.016, 0.066, 0.080), vec3(0.026, 0.108, 0.122), clouds(p * 2.0 + 5.0));
  colour += vec3(0.030, 0.062, 0.064) * smoothstep(0.62, 0.95, noise(sea)) * 0.7;
  vec3 cloud = mix(vec3(0.075, 0.155, 0.175), vec3(0.450, 0.545, 0.560), relief * (0.40 + 0.80 * fine));
  colour = mix(colour, cloud, cover * 0.92);
  colour *= mix(0.48, 1.0, smoothstep(-0.50, 0.10, wide ? p.x : 0.1));
  return mix(colour, vec3(0.026, 0.094, 0.108), smoothstep(0.02, -0.40, p.y) * 0.80);
}
`;

/** One wide country with each kind of weather somewhere in it. Here `force` is the time of day, from night at 0 to morning at 1. */
const ALL = `
vec3 scene(vec2 uv, vec2 p) {
  float day = force, reach = size.x / size.y;
  float early = smoothstep(0.0, 0.55, day), late = smoothstep(0.40, 1.0, day), glow = early * (1.0 - late);
  float x = p.x / reach, flat_ = -0.20;
  float up = clamp((p.y - flat_) / 0.70, 0.0, 1.0);
  vec3 night = mix(vec3(0.085, 0.120, 0.150), vec3(0.026, 0.042, 0.064), pow(up, 0.55));
  vec3 dawn = mix(vec3(0.830, 0.560, 0.390), vec3(0.185, 0.255, 0.350), pow(up, 0.50));
  vec3 morning = mix(vec3(0.895, 0.895, 0.870), vec3(0.690, 0.775, 0.825), up);
  vec3 colour = mix(mix(night, dawn, early), morning, late);
  vec2 star = floor(p * 80.0);
  colour += vec3(0.50) * step(0.990, hash(star)) * smoothstep(0.22, 0.0, length(fract(p * 80.0) - 0.5)) * smoothstep(0.55, 0.95, up) * (1.0 - smoothstep(0.0, 0.35, day));

  vec2 sun = vec2(0.15 * reach, flat_ - 0.06 + 0.34 * day);
  float far = length(p - sun);
  colour += vec3(0.42, 0.235, 0.105) * exp(-far * 3.2) * (glow + 0.25 * late) + vec3(0.42, 0.27, 0.15) * smoothstep(0.042, 0.037, far) * smoothstep(0.05, 0.4, day);

  // High cloud, lit from below as the sun comes up.
  float veil = clouds(vec2(p.x * 1.3 - time * 0.010, p.y * 4.2 + 3.0));
  float lower = clouds(vec2(p.x * 1.3 - time * 0.010, p.y * 4.2 + 3.22));
  float sheet = smoothstep(0.42, 0.75, veil) * smoothstep(0.02, 0.35, up);
  vec3 lit = mix(mix(vec3(0.095, 0.122, 0.150), vec3(0.820, 0.470, 0.350), early), vec3(0.955, 0.965, 0.965), late);
  colour = mix(colour, lit * (0.80 + 1.1 * (lower - veil + 0.10)), sheet * 0.62);

  // A storm in the distance, with rain under it. It lights up slowly from inside and never flickers.
  vec2 s = p - vec2(-0.01 * reach, 0.03);
  float lump = clouds(s * 5.0 + vec2(time * 0.012, -time * 0.006));
  float tower = smoothstep(0.02, 0.16, lump * 0.62 - length(s * vec2(1.15, 1.9)) + 0.02) * smoothstep(-0.115, -0.07, s.y + 0.04 * lump);
  float relief = clamp(0.5 + (lump - clouds(s * 5.0 + vec2(time * 0.012 - 0.22, 0.24 - time * 0.006))) * 2.4, 0.0, 1.0);
  float slot = floor(time / 8.0), since = fract(time / 8.0) * 8.0;
  float flash = smoothstep(0.0, 0.25, since) * exp(-since * 1.1) * (1.0 - early * 0.8);
  vec2 heart = vec2((hash(vec2(slot, 2.0)) - 0.5) * 0.22, 0.03 * hash(vec2(slot, 5.0)));
  vec3 storm = mix(mix(vec3(0.062, 0.080, 0.106), vec3(0.235, 0.280, 0.325), relief), mix(vec3(0.320, 0.300, 0.340), vec3(0.760, 0.520, 0.430), relief), early);
  storm = mix(storm, mix(vec3(0.560, 0.630, 0.670), vec3(0.860, 0.890, 0.900), relief), late);
  storm += vec3(0.42, 0.48, 0.60) * flash * exp(-length(s - heart) * 8.0) * (0.4 + relief);
  float shaft = smoothstep(0.20, 0.05, abs(s.x - 0.02 + s.y * 0.25)) * smoothstep(0.0, -0.06, s.y) * step(flat_ - 0.03, p.y);
  shaft *= 0.45 + 0.55 * noise(vec2((s.x + s.y * 0.25) * 60.0, s.y * 3.0 + time * 1.1));
  colour = mix(colour, storm * 0.85 + vec3(0.02), shaft * 0.55);
  colour = mix(colour, storm, tower);

  // Snow peaks rise on the right.
  for (int i = 0; i < 3; i++) {
    float k = float(i), seed = 9.3 * k + 3.0;
    float climb = smoothstep(0.04 + 0.05 * k, 0.46, x);
    // Straight slopes between sharp tops, at three sizes.
    float tooth = 0.0, size_ = 0.56, wide = 3.1 + 0.8 * k;
    for (int j = 0; j < 4; j++) {
      float at = p.x * wide + seed + float(j) * 3.7, cell = floor(at), part = fract(at);
      tooth += size_ * mix(hash(vec2(cell, seed)), hash(vec2(cell + 1.0, seed)), part);
      size_ *= 0.46; wide *= 2.7;
    }
    float top = flat_ - 0.03 + climb * (0.36 - 0.09 * k) * (0.25 + 0.95 * tooth);
    float depth = top - p.y;
    if (depth > 0.0 && climb > 0.0) {
      vec2 face = vec2((p.x + (noise(vec2(p.x * 7.0 + seed, depth * 5.0)) - 0.5) * depth * 1.6) * (9.0 + 3.0 * k) + seed, depth * 4.5 + seed);
      float light = clamp(0.50 + (ridge(face + vec2(0.07, 0.012)) - ridge(face)) * 2.6, 0.0, 1.0);
      float cap = smoothstep(0.20, 0.05, depth + 0.10 * noise(face * 3.0) + 0.05 * k) * (0.35 + 0.65 * light);
      vec3 rock = mix(mix(vec3(0.050, 0.072, 0.096), vec3(0.250, 0.235, 0.290), early), vec3(0.590, 0.665, 0.710), late);
      vec3 white = mix(mix(vec3(0.270, 0.335, 0.400), vec3(0.950, 0.660, 0.530), early), vec3(0.960, 0.970, 0.975), late);
      vec3 mist = mix(mix(vec3(0.075, 0.105, 0.130), vec3(0.560, 0.420, 0.370), early), vec3(0.820, 0.855, 0.865), late);
      colour = mix(mix(rock, white, cap), mist, smoothstep(0.02, 0.30, depth) * 0.85);
    }
  }

  // Low hills, with a far forest fire glowing behind them on the left.
  float hill = flat_ + 0.020 + 0.055 * noise(vec2(p.x * 2.3, 4.0)) + 0.008 * noise(vec2(p.x * 34.0, 8.0));
  vec2 f = p - vec2(-0.37 * reach, hill);
  float burn = 0.85 + 0.15 * noise(vec2(time * 0.8, 3.0));
  float smoke = clouds(vec2(f.x * 5.0 - f.y * 2.2 + time * 0.02, f.y * 5.0 - time * 0.05));
  float plume = (1.0 - smoothstep(0.0, 0.10 + max(f.y, 0.0) * 0.35, abs(f.x - f.y * 0.55))) * smoothstep(0.0, 0.03, f.y) * smoothstep(0.42, 0.05, f.y) * smoothstep(0.30, 0.62, smoke);
  colour = mix(colour, mix(vec3(0.105, 0.075, 0.068), vec3(0.560, 0.570, 0.575), late), plume * 0.55);
  colour += vec3(0.78, 0.270, 0.070) * exp(-length(f * vec2(1.0, 2.2)) * 9.0) * burn * (1.0 - 0.85 * late);
  vec3 land = mix(mix(vec3(0.026, 0.038, 0.050), vec3(0.130, 0.125, 0.145), early), vec3(0.725, 0.780, 0.795), late);
  float below = hill - p.y;
  vec3 field = land * (0.86 + 0.30 * noise(vec2(p.x / (max(below, 0.0) + 0.08) * 1.6, 1.4 / (max(below, 0.0) + 0.05))));
  colour = mix(colour, field, smoothstep(-0.001, 0.003, below));

  // Fog lies on the plain in front of everything.
  float bank = clouds(vec2(p.x * 1.5 + time * 0.018, p.y * 8.0)) * exp(-121.0 * (p.y - flat_ + 0.075) * (p.y - flat_ + 0.075));
  vec3 fog = mix(mix(vec3(0.185, 0.225, 0.250), vec3(0.760, 0.590, 0.500), early), vec3(0.925, 0.935, 0.930), late);
  colour = mix(colour, fog, clamp(bank * 1.35, 0.0, 0.85));
  return colour;
}
`;

/** The night side of the Earth from orbit: stars, the thin glow of the air at its edge, and cloud by moonlight. */
const PLACE = `
vec3 scene(vec2 uv, vec2 p) {
  vec2 centre = vec2(0.35, -2.62);
  float above = length(p - centre) - 3.02;
  vec2 grid = p * 190.0, cell = floor(grid);
  float star = step(0.9972, hash(cell)) * (0.35 + 0.5 * hash(cell + 5.0)) * smoothstep(0.35, 0.18, length(fract(grid) - 0.5));
  vec3 colour = vec3(0.012, 0.020, 0.038) + vec3(0.62, 0.70, 0.80) * star * smoothstep(0.02, 0.10, above);

  // The surface turns slowly below.
  vec2 ground = turn(time * 0.0016) * (p - centre) * 2.1;
  float swirl = clouds(ground * 1.4 + 3.0);
  float cover = smoothstep(0.42, 0.86, clouds(ground * 2.6 + vec2(swirl * 1.9, time * 0.006)));
  vec3 earth = mix(vec3(0.020, 0.042, 0.066), vec3(0.028, 0.062, 0.082), swirl) + vec3(0.085, 0.112, 0.140) * cover;
  earth *= 0.75 + 0.5 * smoothstep(-0.9, 0.0, above);
  colour = mix(earth, colour, smoothstep(-0.002, 0.002, above));

  // The air glows green just above the edge, with blue below it.
  float band = (above - 0.020) / 0.010;
  colour += vec3(0.120, 0.300, 0.290) * exp(-band * band) * (0.75 + 0.35 * noise(vec2(p.x * 2.0 + time * 0.03, 1.0)));
  colour += vec3(0.045, 0.125, 0.185) * (above > 0.0 ? exp(-above / 0.028) : exp(above / 0.075));
  return colour;
}
`;

const SOURCES: Record<SkyName, string> = {
  rain: RAIN,
  thunder: THUNDER,
  snow: SNOW,
  fire: FIRE,
  cold: COLD,
  wind: WIND,
  place: PLACE,
  all: ALL,
};
/** The scenes are soft, so they are drawn at no more than this many pixels and stretched to fit. */
const MOST_PIXELS = 1_500_000;

/** Returns null where the browser cannot draw it, and the page then keeps its plain colour. */
export const createSky =
  (name: SkyName) =>
  (canvas: HTMLCanvasElement): Scene | null => {
    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      powerPreference: 'low-power',
    });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, SHARED + SOURCES[name] + END],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        console.error(name, gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    const corners = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'corner');
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const [size, time, force] = ['size', 'time', 'force'].map((key) =>
      gl.getUniformLocation(program, key),
    );

    return {
      resize() {
        const { clientWidth, clientHeight } = canvas;
        const scale = Math.min(
          window.devicePixelRatio,
          1.5,
          Math.sqrt(MOST_PIXELS / Math.max(clientWidth * clientHeight, 1)),
        );
        canvas.width = Math.round(clientWidth * scale);
        canvas.height = Math.round(clientHeight * scale);
        gl.viewport(0, 0, canvas.width, canvas.height);
      },
      draw(value, seconds) {
        gl.uniform2f(size, canvas.width, canvas.height);
        gl.uniform1f(time, seconds);
        gl.uniform1f(force, value);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      stop() {
        gl.deleteBuffer(corners);
        gl.deleteProgram(program);
      },
    };
  };
