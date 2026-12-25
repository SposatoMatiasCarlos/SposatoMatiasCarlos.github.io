// Calcola la luce diffusa della galassia da cui nasce il fiore: tutte le stelle troppo piccole per
// vederle una a una (quelle che si vedono sono i grani, vedi GRAINS_VERT in shaders.js).
// Lo lancia build_sky.py, che poi salva l'immagine: qui si scrivono i pixel in .cache/galaxy.raw.
//
// La galassia di faccia: il nucleo, il disco, due bracci a spirale a ciuffi, con grumi di stelle
// giovani, e la polvere scura a filamenti: una lingua lungo il lato interno di ogni braccio e tante
// più fini che lo attraversano. I bracci sono gli stessi che seguono le stelle (SPIRAL in grains.js).

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GALAXY_RADIUS, seeded, SPIRAL } from '../../src/three/flower/grains.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SIZE = Number(process.argv[2] ?? 1280);

const { exp, log, abs, floor, hypot, atan2, sin, cos, min, max, PI } = Math;
const smoothstep = (a, b, x) => {
  const t = min(1, max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Rumore da 0 a 1: valori a caso sui nodi di una griglia, sfumati tra uno e l'altro
const TABLE = 4096;
const VALUE = new Float32Array(TABLE);
const PERM = new Uint16Array(TABLE * 2 + 1);
{
  const random = seeded(20261203);
  for (let i = 0; i < TABLE; i++) {
    VALUE[i] = random();
    PERM[i] = i;
  }
  for (let i = TABLE - 1; i > 0; i--) {
    const j = floor(random() * (i + 1));
    [PERM[i], PERM[j]] = [PERM[j], PERM[i]];
  }
  PERM.copyWithin(TABLE, 0, TABLE);
}
const M = TABLE - 1;
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
function noise(x, y, z) {
  const i = floor(x);
  const j = floor(y);
  const k = floor(z);
  const u = fade(x - i);
  const v = fade(y - j);
  const w = fade(z - k);
  const A = PERM[i & M] + (j & M);
  const B = PERM[(i + 1) & M] + (j & M);
  const C = k & M;
  const D = (k + 1) & M;
  const a = PERM[A];
  const b = PERM[B];
  const c = PERM[A + 1];
  const d = PERM[B + 1];
  const p = VALUE[PERM[a + C]];
  const q = VALUE[PERM[c + C]];
  const r = VALUE[PERM[a + D]];
  const s = VALUE[PERM[c + D]];
  const pq = p + u * (VALUE[PERM[b + C]] - p);
  const rs = r + u * (VALUE[PERM[b + D]] - r);
  const near = pq + v * (q + u * (VALUE[PERM[d + C]] - q) - pq);
  const far = rs + v * (s + u * (VALUE[PERM[d + D]] - s) - rs);
  return near + w * (far - near);
}
// Da una scala alla successiva: più fine e girata, così non si vedono righe dritte
const turnX = (x, y, z) => -1.6 * y - 1.2 * z;
const turnY = (x, y, z) => 1.6 * x + 0.72 * y - 0.96 * z;
const turnZ = (x, y, z) => 1.2 * x - 0.96 * y + 1.28 * z;
function fbm(x, y, z) {
  let sum = 0;
  let norm = 0;
  let amp = 0.5;
  for (let i = 0; i < 8; i++) {
    sum += amp * noise(x, y, z);
    norm += amp;
    amp *= 0.54;
    const a = turnX(x, y, z) + 4.1;
    const b = turnY(x, y, z) + 4.1;
    z = turnZ(x, y, z) + 4.1;
    x = a;
    y = b;
  }
  return sum / norm;
}
// Creste sottili: filamenti
function threads(x, y, z) {
  let sum = 0;
  let last = 1;
  let amp = 0.5;
  for (let i = 0; i < 7; i++) {
    const n = (1 - abs(noise(x, y, z) * 2 - 1)) ** 3;
    sum += amp * n * last;
    last = min(1, n * 1.8);
    amp *= 0.6;
    const a = turnX(x, y, z) + 2.7;
    const b = turnY(x, y, z) + 2.7;
    z = turnZ(x, y, z) + 2.7;
    x = a;
    y = b;
  }
  return sum;
}

const spiral = r => -SPIRAL.wind * log(max(r, 0.05) / 0.12);

function lightAt(px, py) {
  const r = hypot(px, py);
  const inner = smoothstep(0.07, 0.25, r);
  // I bracci si sfrangiano
  let qx = px + 0.12 * inner * (fbm(px * 3.4, py * 3.4, 2) - 0.5);
  let qy = py + 0.12 * inner * (fbm(px * 3.4, py * 3.4, 31.7) - 0.5);
  qx += 0.03 * inner * (fbm(px * 13, py * 13, 12) - 0.5);
  qy += 0.03 * inner * (fbm(px * 13, py * 13, 41.7) - 0.5);
  const rq = max(hypot(qx, qy), 0.02);
  const g = atan2(qy, qx) - spiral(rq);
  const across = ((((g + PI / 2) % PI) + PI) % PI) - PI / 2; // distanza (angolo) dal braccio più vicino
  // Coordinate srotolate: cambiano piano lungo i bracci e in fretta di traverso
  const [wx, wy, wz] = [cos(g), sin(g), log(rq) * 0.9];
  const tufts = fbm(wx * 3.2 + 9, wy * 3.2 + 9, wz * 3.2 + 9);
  const clouds = fbm(qx * 9, qy * 9, 3);
  const arm = exp(-((across / (across < 0 ? 0.3 : 0.62)) ** 2));
  const spurs = smoothstep(0.46, 0.72, fbm(wx * 5 + 21, wy * 5 + 21, wz * 3 + 21)); // rametti tra i bracci
  const young = smoothstep(0.5, 0.9, noise(qx * 34, qy * 34, 8)) * smoothstep(0.42, 0.7, clouds); // grumi di stelle giovani

  let light = exp(-rq / 0.3) * (0.1 + 0.6 * tufts * clouds);
  light += inner * exp(-rq / 0.42) * (arm * (0.1 + 2.5 * tufts * clouds + 1.1 * young) + 0.28 * spurs * clouds);
  light += 1.5 * exp(-((r / 0.045) ** 0.85)) + 0.3 * exp(-r / 0.11);

  const patchy = smoothstep(0.3, 0.62, fbm(qx * 6, qy * 6, 17));
  const lane = exp(-(((across + SPIRAL.lane + 0.5 * (tufts - 0.5)) / 0.15) ** 2));
  const feathers = smoothstep(0.24, 0.62, threads(qx * 5 + 0.6 * wx, qy * 5 + 0.6 * wy, 6 + 0.6 * wz));
  const dust = lane * (0.35 + 0.65 * patchy) + feathers * (0.3 + 0.7 * patchy) * (0.35 + 0.65 * arm);
  light *= 1 - inner * min(0.92, 0.95 * dust);
  return light * (1 - smoothstep(0.5, GALAXY_RADIUS * 0.96, r));
}

const began = performance.now();
const pixels = new Float32Array(SIZE * SIZE);
for (let j = 0; j < SIZE; j++) {
  for (let i = 0; i < SIZE; i++) {
    pixels[j * SIZE + i] = lightAt(((2 * (i + 0.5)) / SIZE - 1) * GALAXY_RADIUS, ((2 * (j + 0.5)) / SIZE - 1) * GALAXY_RADIUS);
  }
}
mkdirSync(path.join(HERE, '.cache'), { recursive: true });
writeFileSync(path.join(HERE, '.cache', 'galaxy.raw'), pixels);
writeFileSync(path.join(HERE, '.cache', 'galaxy.json'), JSON.stringify({ width: SIZE, height: SIZE }));
console.log(`galassia ${SIZE}x${SIZE} in ${((performance.now() - began) / 1000).toFixed(1)} s`);
