// Calcola il cielo dietro il fiore: una nebulosa viola e la luce diffusa della Via Lattea. Le
// stelle no, quelle le disegna il sito (src/three/flower/sky.js).
// Lo lancia build_sky.py, che poi salva l'immagine: qui si scrivono i pixel in .cache/sky.raw.
//
// Per ogni pixel un raggio attraversa una nube in tre dimensioni di gas e polvere. Dentro ci sono
// alcune stelle calde: il gas attorno a loro si accende, la polvere rimanda la loro luce e insieme
// la ferma, così le nubi hanno un lato chiaro e uno in ombra e i filamenti si coprono l'un l'altro,
// come nelle foto vere. Alla fine del raggio c'è la Via Lattea, attenuata da quello che ha davanti.
//
// Proiezione: longitudine e latitudine attorno alla direzione in cui guarda la telecamera sul fiore
// aperto, più fitte lì e più rade dietro (vedi FOVEA e skyUv in sky.js).

import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FOVEA = [1, 0.7]; // più è piccolo, più il centro è fitto rispetto al resto

// La nube sta tra queste distanze dall'osservatore, in un cubo di lato 2 * REACH
const NEAR = 4;
const FAR = 10;
const REACH = 10.2;
const GRID = 168; // celle per lato della griglia della luce

// Dove si addensa: [longitudine, latitudine, semiassi, quanto] (radianti; x a destra, y in alto)
const CLOUDS = [
  [0.5, 0.1, 0.34, 0.26, 1.0],
  [0.1, 0.27, 0.46, 0.13, 0.82],
  [-0.42, 0.13, 0.3, 0.2, 0.86],
  [-0.4, -0.3, 0.34, 0.12, 0.55],
  [0.42, -0.3, 0.3, 0.1, 0.45],
  [1.5, -0.15, 0.5, 0.4, 0.95],
  [-1.5, 0.05, 0.5, 0.35, 0.9],
  [2.7, -0.35, 0.6, 0.4, 0.9],
  [-2.4, -0.5, 0.4, 0.3, 0.7],
];
// Le stelle che la illuminano: [longitudine, latitudine, distanza, forza]
const STARS = [
  [0.52, 0.17, 7.2, 1.0],
  [-0.36, 0.2, 7.6, 0.5],
  [0.02, 0.3, 8.2, 0.34],
  [1.45, -0.05, 7, 0.8],
  [-1.55, 0.1, 7, 0.7],
  [2.75, -0.3, 7, 0.7],
];
const DUST = 6; // quanta luce ferma la polvere
const EMISSION = [0.5, 0.2, 1.0]; // gas acceso
const HOT = [0.86, 0.62, 1.0]; // vicino alle stelle
const SCATTER = [0.36, 0.34, 1.0]; // polvere che rimanda la luce
const ABSORB = [1.15, 1.25, 0.85]; // la polvere ferma ogni colore in modo diverso

const onSphere = (lon, lat, r = 1) => [Math.sin(lon) * Math.cos(lat) * r, Math.sin(lat) * r, Math.cos(lon) * Math.cos(lat) * r];
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ------------------------------------------------------------------------------------------------
// Rumore di Perlin, da -1 a 1

const PERM = new Uint8Array(1024);
{
  let seed = 20261225;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 1024; i++) PERM[i] = p[i & 255];
}
// Le 12 direzioni di Perlin (4 ripetute), in tabelle: senza if, che qui costano più dei conti
const GX = Float64Array.of(1, -1, 1, -1, 1, -1, 1, -1, 0, 0, 0, 0, 1, 0, -1, 0);
const GY = Float64Array.of(1, 1, -1, -1, 0, 0, 0, 0, 1, -1, 1, -1, 1, -1, 1, -1);
const GZ = Float64Array.of(0, 0, 0, 0, 1, 1, -1, -1, 1, 1, -1, -1, 0, 1, 0, -1);
function noise(x, y, z) {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const fz = Math.floor(z);
  x -= fx;
  y -= fy;
  z -= fz;
  const X = fx & 255;
  const Y = fy & 255;
  const Z = fz & 255;
  const A = PERM[X] + Y;
  const B = PERM[X + 1] + Y;
  const AA = PERM[A] + Z;
  const AB = PERM[A + 1] + Z;
  const BA = PERM[B] + Z;
  const BB = PERM[B + 1] + Z;
  const h0 = PERM[AA] & 15;
  const h1 = PERM[BA] & 15;
  const h2 = PERM[AB] & 15;
  const h3 = PERM[BB] & 15;
  const h4 = PERM[AA + 1] & 15;
  const h5 = PERM[BA + 1] & 15;
  const h6 = PERM[AB + 1] & 15;
  const h7 = PERM[BB + 1] & 15;
  const x1 = x - 1;
  const y1 = y - 1;
  const z1 = z - 1;
  const u = x * x * x * (x * (x * 6 - 15) + 10);
  const v = y * y * y * (y * (y * 6 - 15) + 10);
  const w = z * z * z * (z * (z * 6 - 15) + 10);
  const a0 = GX[h0] * x + GY[h0] * y + GZ[h0] * z;
  const a1 = GX[h1] * x1 + GY[h1] * y + GZ[h1] * z;
  const a2 = GX[h2] * x + GY[h2] * y1 + GZ[h2] * z;
  const a3 = GX[h3] * x1 + GY[h3] * y1 + GZ[h3] * z;
  const b0 = GX[h4] * x + GY[h4] * y + GZ[h4] * z1;
  const b1 = GX[h5] * x1 + GY[h5] * y + GZ[h5] * z1;
  const b2 = GX[h6] * x + GY[h6] * y1 + GZ[h6] * z1;
  const b3 = GX[h7] * x1 + GY[h7] * y1 + GZ[h7] * z1;
  const i0 = a0 + u * (a1 - a0);
  const i1 = a2 + u * (a3 - a2);
  const j0 = b0 + u * (b1 - b0);
  const j1 = b2 + u * (b3 - b2);
  const p = i0 + v * (i1 - i0);
  return p + w * (j0 + v * (j1 - j0) - p);
}
// A più scale: ognuna metà della prima, girata, così non si vedono righe dritte
function fbm(x, y, z, octaves, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x, y, z);
    norm += amp;
    amp *= gain;
    const nx = 1.62 * y + 1.22 * z + 3.7;
    const ny = -1.62 * x + 0.73 * y - 0.97 * z + 1.3;
    const nz = -1.22 * x - 0.97 * y + 1.3 * z + 7.1;
    x = nx;
    y = ny;
    z = nz;
  }
  return sum / norm;
}

// ------------------------------------------------------------------------------------------------
// La nube nel punto (x, y, z): gas e polvere, in `cloud`. detail: quante scale fini

const PLACES = Float64Array.from(CLOUDS.flat());
const cloud = { gas: 0, dust: 0 };
function sample(x, y, z, detail) {
  cloud.gas = 0;
  cloud.dust = 0;
  const r = Math.sqrt(x * x + y * y + z * z);
  if (r < NEAR || r > FAR) return;
  // Dove ce n'è, visto da qui
  const lat = Math.asin(y / r);
  const lon = Math.atan2(x, z);
  const flat = Math.cos(lat);
  let mask = 0;
  for (let c = 0; c < PLACES.length; c += 5) {
    let dx = lon - PLACES[c];
    if (dx > Math.PI) dx -= 2 * Math.PI;
    if (dx < -Math.PI) dx += 2 * Math.PI;
    const u = (dx * flat) / PLACES[c + 2];
    const v = (lat - PLACES[c + 1]) / PLACES[c + 3];
    const d = u * u + v * v;
    if (d < 6) mask += PLACES[c + 4] * Math.exp(-d * 0.75);
  }
  const depth = (r - NEAR) / (FAR - NEAR);
  mask = Math.min(mask, 1.25) * smoothstep(0, 0.28, depth) * smoothstep(1, 0.6, depth);
  if (mask < 0.06) return;

  // Lo spazio deformato due volte: le nubi si avvolgono e si stirano in filamenti
  let px = x + 1.15 * fbm(x * 0.5 + 3.1, y * 0.5 + 1.7, z * 0.5 + 5.3, 2);
  let py = y + 1.15 * fbm(x * 0.5 + 8.2, y * 0.5 + 4.3, z * 0.5 + 2.8, 2);
  let pz = z + 1.15 * fbm(x * 0.5 + 1.7, y * 0.5 + 9.2, z * 0.5 + 4.4, 2);
  const qx = noise(px * 1.7 + 2.3, py * 1.7, pz * 1.7);
  const qy = noise(px * 1.7, py * 1.7 + 6.1, pz * 1.7 + 1.9);
  const qz = noise(px * 1.7 + 4.4, py * 1.7 + 3.3, pz * 1.7);
  px += 0.2 * qx;
  py += 0.2 * qy;
  pz += 0.2 * qz;
  // Il gas: largo e morbido, con creste più luminose
  const body = fbm(px * 0.7 + 11, py * 0.7, pz * 0.7, 2 + detail, 0.52);
  const crest = 1 - Math.abs(fbm(px * 1.2 + 4, py * 1.2 + 7, pz * 1.2, 1 + detail, 0.55)) * 3.4;
  const shape = body * 1.3 + (mask - 0.6) * 0.8;
  cloud.gas = smoothstep(-0.1, 0.55, shape) * mask * (0.6 + 1.1 * Math.max(0, crest) ** 3);
  // La polvere: lingue e grumi fitti, dai bordi netti
  const clump = fbm(px * 1.5 + 21, py * 1.5 + 3, pz * 1.5 + 9, 2 + detail, 0.6);
  const tongue = 1 - Math.abs(fbm(px * 0.85 + 31, py * 0.85 + 13, pz * 0.85 + 2, 1 + detail, 0.55)) * 3;
  cloud.dust = smoothstep(0.24, 0.4, clump * 0.9 + 0.22 * tongue + 0.1 * shape) * Math.min(1, mask * 1.5);
}

// ------------------------------------------------------------------------------------------------
// La griglia della luce: quanta ne arriva in ogni cella da ogni stella

const cell = (2 * REACH) / GRID;
const at = (i, j, k) => (k * GRID + j) * GRID + i;
function lookup(field, x, y, z) {
  const fx = Math.min(GRID - 1.001, Math.max(0, (x + REACH) / cell - 0.5));
  const fy = Math.min(GRID - 1.001, Math.max(0, (y + REACH) / cell - 0.5));
  const fz = Math.min(GRID - 1.001, Math.max(0, (z + REACH) / cell - 0.5));
  const i = fx | 0;
  const j = fy | 0;
  const k = fz | 0;
  const a = fx - i;
  const b = fy - j;
  const c = fz - k;
  const o = at(i, j, k);
  const g = GRID;
  const s = GRID * GRID;
  const x00 = field[o] + a * (field[o + 1] - field[o]);
  const x10 = field[o + g] + a * (field[o + g + 1] - field[o + g]);
  const x01 = field[o + s] + a * (field[o + s + 1] - field[o + s]);
  const x11 = field[o + s + g] + a * (field[o + s + g + 1] - field[o + s + g]);
  const y0 = x00 + b * (x10 - x00);
  return y0 + c * (x01 + b * (x11 - x01) - y0);
}
const STAR_AT = STARS.map(([lon, lat, r]) => onSphere(lon, lat, r));

function fillDust(dust, k0, k1) {
  for (let k = k0; k < k1; k++)
    for (let j = 0; j < GRID; j++)
      for (let i = 0; i < GRID; i++) {
        sample((i + 0.5) * cell - REACH, (j + 0.5) * cell - REACH, (k + 0.5) * cell - REACH, 1);
        dust[at(i, j, k)] = cloud.dust;
      }
}
function fillLight(dust, light, k0, k1) {
  const steps = 22;
  for (let s = 0; s < STARS.length; s++) {
    const [sx, sy, sz] = STAR_AT[s];
    for (let k = k0; k < k1; k++)
      for (let j = 0; j < GRID; j++)
        for (let i = 0; i < GRID; i++) {
          const x = (i + 0.5) * cell - REACH;
          const y = (j + 0.5) * cell - REACH;
          const z = (k + 0.5) * cell - REACH;
          const d2 = (x - sx) ** 2 + (y - sy) ** 2 + (z - sz) ** 2;
          let flux = 0;
          if (d2 < 20) {
            let sum = 0;
            for (let n = 0; n < steps; n++) {
              const t = (n + 0.5) / steps;
              sum += lookup(dust, x + (sx - x) * t, y + (sy - y) * t, z + (sz - z) * t);
            }
            const tau = (sum / steps) * Math.sqrt(d2) * DUST;
            // Un po' di luce gira attorno alla polvere, rimbalzando
            flux = ((STARS[s][3] * (Math.exp(-tau) + 0.2 * Math.exp(-tau * 0.2))) / (d2 + 0.3)) * (1 - d2 / 20) ** 2;
          }
          light[at(i, j, k)] += flux;
        }
  }
}

// ------------------------------------------------------------------------------------------------
// I pixel

// La luce diffusa della Via Lattea: una fascia di traverso, a nubi, con la fenditura scura
const BAND = onSphere(0, 0); // passa dietro il fiore
const TILT = 0.58;
const ALONG = [Math.cos(TILT), Math.sin(TILT), 0];
const ACROSS = [-Math.sin(TILT), Math.cos(TILT), 0];
function milkyWay(d, out) {
  const a = Math.atan2(d[0] * ALONG[0] + d[1] * ALONG[1], d[2] * BAND[2]);
  const b = Math.asin(d[0] * ACROSS[0] + d[1] * ACROSS[1]) - 0.05 + 0.03 * fbm(a * 2, 3, 1, 3);
  const core = Math.exp(-(((a + 0.25) / 0.7) ** 2));
  const width = 0.1 + 0.1 * core;
  const clouds = 0.62 + 0.8 * fbm(d[0] * 5 + 2, d[1] * 5, d[2] * 5, 6, 0.55);
  let light = Math.exp(-((b / width) ** 2)) * Math.max(0.12, clouds) * (0.5 + 0.9 * core);
  const rift = Math.exp(-(((b - 0.02 * Math.sin(a * 3)) / (0.03 + 0.03 * core)) ** 2));
  light *= 1 - 0.75 * rift * smoothstep(-0.35, 0.3, fbm(d[0] * 9 + 5, d[1] * 9 + 1, d[2] * 9, 6, 0.55));
  light = Math.max(0, light);
  out[0] = light * (0.72 + 0.16 * core);
  out[1] = light * (0.68 + 0.06 * core);
  out[2] = light * 1.0;
}

function render(light, image, { width, height, steps, window }, y0, y1) {
  const back = [0, 0, 0];
  for (let py = y0; py < y1; py++)
    for (let px = 0; px < width; px++) {
      let u = (px + 0.5) / width;
      let v = 1 - (py + 0.5) / height;
      let d;
      if (window) {
        // Anteprima: come la vede la telecamera (window: tangenti dei semiangoli)
        const x = (u * 2 - 1) * window[0];
        const y = (v * 2 - 1) * window[1];
        const l = Math.hypot(x, y, 1);
        d = [x / l, y / l, 1 / l];
      } else {
        const lon = FOVEA[0] * Math.tan((u * 2 - 1) * Math.atan(Math.PI / FOVEA[0]));
        const lat = FOVEA[1] * Math.tan((v * 2 - 1) * Math.atan(Math.PI / 2 / FOVEA[1]));
        d = onSphere(lon, lat);
      }
      let r = 0;
      let g = 0;
      let b = 0;
      let tr = 1;
      let tg = 1;
      let tb = 1;
      const ds = (FAR - NEAR) / steps;
      // Ogni raggio parte un po' sfalsato, senza una trama regolare
      const jitter = (Math.abs(Math.sin(px * 12.9898 + py * 78.233) * 43758.5453) % 1) * ds;
      for (let n = 0; n < steps && tg > 0.01; n++) {
        const t = NEAR + n * ds + jitter;
        const x = d[0] * t;
        const y = d[1] * t;
        const z = d[2] * t;
        sample(x, y, z, 4);
        const { gas, dust } = cloud;
        if (gas <= 0.001 && dust <= 0.001) continue;
        const flux = lookup(light, x, y, z);
        const hot = smoothstep(0.25, 2.2, flux);
        const glow = gas * gas * (1.5 * flux + 0.07) * ds;
        const haze = dust * flux * 1.2 * ds;
        r += tr * (glow * (EMISSION[0] + hot * (HOT[0] - EMISSION[0])) + haze * SCATTER[0]);
        g += tg * (glow * (EMISSION[1] + hot * (HOT[1] - EMISSION[1])) + haze * SCATTER[1]);
        b += tb * (glow * (EMISSION[2] + hot * (HOT[2] - EMISSION[2])) + haze * SCATTER[2]);
        const tau = dust * DUST * ds;
        tr *= Math.exp(-tau * ABSORB[0]);
        tg *= Math.exp(-tau * ABSORB[1]);
        tb *= Math.exp(-tau * ABSORB[2]);
      }
      milkyWay(d, back);
      const o = (py * width + px) * 4;
      image[o] = r + back[0] * tr * 0.05;
      image[o + 1] = g + back[1] * tg * 0.05;
      image[o + 2] = b + back[2] * tb * 0.05;
      image[o + 3] = tg;
    }
}

// ------------------------------------------------------------------------------------------------

if (isMainThread) {
  // node bake_sky.mjs [larghezza] [passi] [anteprima: tangenti dei semiangoli, x,y]
  const width = Number(process.argv[2] ?? 3072);
  const steps = Number(process.argv[3] ?? 110);
  const window = process.argv[4]?.split(',').map(Number);
  const height = window ? Math.round((width * window[1]) / window[0]) : width / 2;
  const shared = n => new Float32Array(new SharedArrayBuffer(n * 4));
  const job = { width, height, steps, window };
  const data = { dust: shared(GRID ** 3), light: shared(GRID ** 3), image: shared(width * height * 4), job };
  const workers = Array.from({ length: Math.max(1, availableParallelism() - 2) }, () => new Worker(fileURLToPath(import.meta.url), { workerData: data }));
  const run = (task, count) =>
    new Promise((resolve, reject) => {
      const chunk = Math.max(1, Math.ceil(count / (workers.length * 6)));
      let next = 0;
      let open = 0;
      const feed = w => {
        if (next >= count) return open === 0 && resolve();
        open++;
        w.postMessage([task, next, (next = Math.min(count, next + chunk))]);
      };
      for (const w of workers) {
        w.removeAllListeners();
        w.on('error', reject);
        w.on('message', () => {
          open--;
          feed(w);
        });
        feed(w);
      }
    });
  const start = performance.now();
  for (const [task, count] of [['dust', GRID], ['light', GRID], ['image', height]]) {
    const from = performance.now();
    await run(task, count);
    console.log(`  ${task} ${((performance.now() - from) / 1000).toFixed(1)} s`);
  }
  await Promise.all(workers.map(w => w.terminate()));
  mkdirSync(path.join(HERE, '.cache'), { recursive: true });
  const name = window ? 'preview' : 'sky';
  writeFileSync(path.join(HERE, '.cache', `${name}.raw`), Buffer.from(data.image.buffer));
  writeFileSync(path.join(HERE, '.cache', `${name}.json`), JSON.stringify({ width, height }));
  console.log(`cielo ${width}x${height} in ${((performance.now() - start) / 1000).toFixed(1)} s`);
} else {
  const { dust, light, image, job } = workerData;
  parentPort.on('message', ([task, from, to]) => {
    if (task === 'dust') fillDust(dust, from, to);
    if (task === 'light') fillLight(dust, light, from, to);
    if (task === 'image') render(light, image, job, from, to);
    parentPort.postMessage(task);
  });
}
