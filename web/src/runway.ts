/**
 * A runway at night, seen on the approach, through fog of a given visibility.
 *
 * Nothing here is a filter laid over a picture. Surfaces fade by Koschmieder's law and lamps by Allard's law,
 * so the distance at which the lights disappear is the visibility the airport reported.
 * Lights follow the standard layout: white approach bars, green threshold, white edges and centreline, white touchdown bars, red end.
 */

const FOCAL = 1.1;
const EYE = 8.5;
/** Distance to the start of the runway. */
const START = 72;
/** Meteorological visibility is where contrast falls to 5%, which is exp(-3). */
const FADE = 3;
/** The airport reports 0 m in the thickest fog, but a lamp at arm's length is still seen. */
const LEAST = 28;

const SHARED = `
precision highp float;
uniform vec2 size;
uniform vec2 vanish;
uniform float visibility;
uniform float time;
const float FOCAL = ${FOCAL.toFixed(2)};
const float EYE = ${EYE.toFixed(2)};
const float FADE = ${FADE.toFixed(2)};
const float START = ${START.toFixed(2)};
`;

const SCENE_VERTEX = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

const SCENE_FRAGMENT = `${SHARED}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) {
  float sum = 0.0, gain = 0.5;
  for (int i = 0; i < 5; i++) { sum += gain * noise(p); p = p * 2.03 + 17.1; gain *= 0.5; }
  return sum;
}
void main() {
  vec2 p = (gl_FragCoord.xy - vanish * size) / size.y;
  float thick = clamp(1.0 - log(visibility / 28.0) / log(120.0), 0.0, 1.0);

  // The surface the eye would meet in clear air.
  float away = 6000.0;
  vec3 surface = mix(vec3(0.030, 0.047, 0.066), vec3(0.012, 0.020, 0.032), smoothstep(0.0, 0.5, p.y));
  if (p.y < 0.0) {
    away = EYE * FOCAL / max(-p.y, 0.0004);
    float across = p.x / FOCAL * away;
    float grain = noise(vec2(across * 1.6, away * 0.5)) * 0.5 + noise(vec2(across * 7.0, away * 2.0)) * 0.5;
    vec3 tarmac = vec3(0.034, 0.043, 0.052) * (0.7 + 0.6 * grain);
    vec3 grass = vec3(0.014, 0.024, 0.022) * (0.6 + 0.8 * grain);
    float paved = (1.0 - smoothstep(25.0, 27.0, abs(across))) * smoothstep(START - 3.0, START - 1.0, away);
    surface = mix(grass, tarmac, paved);
    float soft = away * 0.0022;
    float line = (1.0 - smoothstep(0.45 - soft * 0.4, 0.45 + soft, abs(across))) * step(0.4, fract((away - START) / 50.0)) * step(START + 40.0, away);
    float keys = smoothstep(0.42, 0.5, abs(fract(across / 3.6) - 0.5) * 1.6) * step(3.0, abs(across)) * step(abs(across), 21.6) * smoothstep(START + 5.0, START + 7.0, away) * (1.0 - smoothstep(START + 35.0, START + 38.0, away));
    surface += vec3(0.17, 0.18, 0.18) * max(line, keys) * (0.7 + 0.3 * grain);
    // Lamp light lying on the damp tarmac.
    surface += (vec3(0.085, 0.070, 0.047) * exp(-pow((abs(across) - 23.0) / 4.0, 2.0)) + vec3(0.050, 0.042, 0.029) * exp(-across * across / 30.0)) * (0.5 + grain);
  }

  // Fog drifts in three sheets at different depths.
  float drift = time * 0.012;
  float far = clouds(vec2(p.x * 2.2 + drift, p.y * 5.0 - drift * 0.4));
  float near = clouds(vec2(p.x * 1.1 - drift * 1.9 + 9.0, p.y * 2.3 + drift * 0.7));
  float low = exp(-abs(p.y + 0.02) * 5.0);
  float patchy = mix(1.0, 0.55 + 0.9 * near, 0.75);
  float through = exp(-FADE * away / visibility * patchy);

  // The airfield's own lights make the fog glow, most of all near the ground.
  vec3 air = mix(vec3(0.075, 0.102, 0.124), vec3(0.275, 0.310, 0.325), low * (0.35 + 0.65 * thick));
  air += vec3(0.190, 0.155, 0.100) * exp(-length(p * vec2(1.0, 2.2)) * 3.0) * (0.35 + 0.45 * thick);
  air *= 0.62 + 0.42 * far + 0.42 * near;
  air = mix(air * 0.75, air, thick);
  float veil = p.y > 0.0 ? mix(exp(-p.y * 7.0), 1.0, smoothstep(0.1, 0.75, thick)) : 1.0;

  vec3 colour = mix(surface, air, (1.0 - through) * veil);
  colour += (hash(gl_FragCoord.xy + fract(time)) - 0.5) / 255.0;
  gl_FragColor = vec4(colour, 1.0);
}
`;

const LAMP_VERTEX = `${SHARED}
attribute vec4 lamp;
attribute vec3 tint;
uniform float halo;
varying vec3 colour;
varying float strength;
void main() {
  float away = lamp.z;
  vec2 p = vec2(lamp.x, lamp.y - EYE) * FOCAL / away;
  vec2 at = vanish + p * vec2(size.y / size.x, 1.0);
  gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0);
  float thick = clamp(1.0 - log(visibility / 28.0) / log(120.0), 0.0, 1.0);
  // Allard's law: light falls with distance squared and with the fog along the way.
  float lit = lamp.w * exp(-FADE * away / visibility) * pow(60.0 / away, 1.1);
  float seen = clamp(pow(lit, 0.42), 0.0, 1.6);
  float core = size.y * clamp(0.36 / away, 0.0015, 0.008);
  if (halo > 0.5) {
    gl_PointSize = min(size.y * (0.05 + 0.34 * thick) * (0.4 + seen) * pow(40.0 / away, 0.35), 900.0);
    strength = seen * (0.10 + 0.26 * thick);
  } else {
    gl_PointSize = max(core * 5.0, 3.0);
    strength = seen;
  }
  colour = tint;
}
`;

const LAMP_FRAGMENT = `${SHARED}
uniform float halo;
varying vec3 colour;
varying float strength;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r > 1.0) discard;
  float fall = 1.0 - r;
  float light = halo > 0.5 ? fall * fall * fall : smoothstep(0.0, 0.75, fall);
  vec3 tone = halo > 0.5 ? colour : mix(colour, vec3(1.0), smoothstep(0.55, 1.0, fall) * 0.7);
  gl_FragColor = vec4(tone * light * strength, 1.0);
}
`;

const WHITE = [1, 0.88, 0.68];
const GREEN = [0.25, 1, 0.62];
const RED = [1, 0.22, 0.14];

/** Each lamp is x, height, distance, power, then its colour. */
function lamps() {
  const list: number[] = [];
  const add = (x: number, away: number, power: number, tint: number[]) =>
    list.push(x, 0.2, away, power, ...tint);
  for (let away = 27; away < START - 4; away += 9)
    for (const x of [-2, -1, 0, 1, 2]) add(x, away, 0.5, WHITE);
  for (let x = -12; x <= 12; x += 1.5) if (Math.abs(x) > 3) add(x, 45, 0.45, WHITE);
  for (let x = -25.5; x <= 25.5; x += 3) add(x, START, 1.1, GREEN);
  for (let away = START + 12; away < 2700; away += 30)
    for (const side of [-24, 24]) add(side, away, 1.6, WHITE);
  for (let away = START + 8; away < 2700; away += 15) add(0, away, 0.7, away > 2400 ? RED : WHITE);
  for (let away = START + 30; away < 900; away += 30)
    for (const side of [-1, 1]) for (const x of [9, 10.5, 12]) add(side * x, away, 0.8, WHITE);
  for (let x = -24; x <= 24; x += 6) add(x, 2720, 2, RED);
  return new Float32Array(list);
}

export type Scene = {
  draw: (visibility: number, seconds: number) => void;
  resize: () => void;
  stop: () => void;
};

/** Returns null where the browser cannot draw it, and the page then shows its still fog background. */
export function createScene(canvas: HTMLCanvasElement): Scene | null {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    powerPreference: 'low-power',
  });
  if (!gl) return null;

  const build = (vertex: string, fragment: string) => {
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        console.error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
  };
  const sceneProgram = build(SCENE_VERTEX, SCENE_FRAGMENT);
  const lampProgram = build(LAMP_VERTEX, LAMP_FRAGMENT);
  if (!sceneProgram || !lampProgram) return null;

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const points = lamps();
  const lampBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, lampBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);

  const uniforms = (program: WebGLProgram, visibility: number, seconds: number) => {
    gl.useProgram(program);
    const isTall = canvas.height > canvas.width;
    gl.uniform2f(gl.getUniformLocation(program, 'size'), canvas.width, canvas.height);
    gl.uniform2f(
      gl.getUniformLocation(program, 'vanish'),
      isTall ? 0.56 : 0.69,
      isTall ? 0.47 : 0.56,
    );
    gl.uniform1f(gl.getUniformLocation(program, 'visibility'), Math.max(visibility, LEAST));
    gl.uniform1f(gl.getUniformLocation(program, 'time'), seconds);
  };
  const attribute = (
    program: WebGLProgram,
    name: string,
    length: number,
    stride: number,
    offset: number,
  ) => {
    const place = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, length, gl.FLOAT, false, stride * 4, offset * 4);
  };

  return {
    resize() {
      const scale = Math.min(window.devicePixelRatio, 1.5);
      canvas.width = Math.round(canvas.clientWidth * scale);
      canvas.height = Math.round(canvas.clientHeight * scale);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    draw(visibility, seconds) {
      gl.disable(gl.BLEND);
      uniforms(sceneProgram, visibility, seconds);
      gl.bindBuffer(gl.ARRAY_BUFFER, corners);
      attribute(sceneProgram, 'corner', 2, 2, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      uniforms(lampProgram, visibility, seconds);
      gl.bindBuffer(gl.ARRAY_BUFFER, lampBuffer);
      attribute(lampProgram, 'lamp', 4, 7, 0);
      attribute(lampProgram, 'tint', 3, 7, 4);
      for (const halo of [1, 0]) {
        gl.uniform1f(gl.getUniformLocation(lampProgram, 'halo'), halo);
        gl.drawArrays(gl.POINTS, 0, points.length / 7);
      }
    },
    stop() {
      gl.deleteBuffer(corners);
      gl.deleteBuffer(lampBuffer);
      gl.deleteProgram(sceneProgram);
      gl.deleteProgram(lampProgram);
    },
  };
}
