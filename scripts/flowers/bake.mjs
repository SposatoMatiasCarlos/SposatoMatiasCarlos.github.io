// Secondo passo della preparazione dei fiori (il primo è build_flowers.py, che lancia anche questo):
// legge .cache/<nome>.geo e scrive public/flowers/<nome>.bin.
//
//   node scripts/flowers/bake.mjs rose hibiscus
//
// 1. Alleggerisce la mesh, tenendo lisce sia la forma aperta sia quella chiusa.
// 2. Calcola la luce del fiore aperto. Da ogni vertice partono RAYS raggi: quelli che escono dal
//    fiore vedono il cielo, gli altri toccano un altro petalo, che rimanda la luce che riceve lui
//    (BOUNCES rimbalzi); un po' ne passa anche attraverso i petali, che sono sottili. Il risultato,
//    per ogni vertice, sono 16 numeri: quanta luce rimanda per ogni armonica sferica del cielo
//    (vedi src/three/flower/sh.js). Uno in più è per la luce che viene dal cuore del fiore, dove
//    sta la cartella, e un altro dice quanto cielo vede il vertice quando il fiore è un bocciolo.
// 3. Comprime tutto: numeri piccoli, differenze tra vertici vicini, un byte alla volta, gzip.
//
// Il file, scompattato: uint32 lunghezza dell'intestazione, intestazione JSON (con l'elenco dei
// dati, in ordine: name, type, components, count), poi i dati. Per ogni componente ci sono le
// differenze tra un valore e quello prima; quelle a 16 bit prima i byte alti e poi i bassi.
// Lo legge src/three/flower/flowerData.js.

import { readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { gzipSync } from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { SH_COUNT, shBasis } from '../../src/three/flower/sh.js';
import { buildBvh, cast, hit } from './bvh.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RAYS = Number(process.env.RAYS ?? 512); // con meno (RAYS=64) si prova in fretta
const BUD_RAYS = 128;
const BOUNCES = 7;
const CHANNELS = SH_COUNT + 1; // l'ultimo è la luce del cuore
const HEART = { radius: 0.13, samples: 48 };
const SKIN = 0.014; // quanto è spesso al massimo un petalo (vedi cast)

// Per ogni parte: quanti triangoli tenere (in proporzione), quanta luce rimanda e quanta ne
// lascia passare. I petali bianchi si illuminano a vicenda
const PARTS = {
  petal: { keep: 0.38, reflect: 0.74, transmit: 0.17 },
  'petal-inner': { keep: 0.3, reflect: 0.74, transmit: 0.17 },
  leaf: { keep: 0.36, reflect: 0.45, transmit: 0.1 },
  calyx: { keep: 0.3, reflect: 0.45, transmit: 0.1 },
  stem: { keep: 0.34, reflect: 0.4, transmit: 0 },
  stalk: { keep: 0.5, reflect: 0.4, transmit: 0 },
  thorn: { keep: 0.6, reflect: 0.4, transmit: 0 },
};
const OTHER = { keep: 0.5, reflect: 0.7, transmit: 0 };

if (isMainThread) await main();
else work();

// -----------------------------------------------------------------------------------------------

async function main() {
  await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
  for (const name of process.argv.slice(2)) {
    const started = performance.now();
    const geo = read(path.join(HERE, '.cache', `${name}.geo`));
    const mesh = simplify(geo);
    const light = await bake(mesh, geo.header);
    const file = path.join(HERE, '..', '..', 'public', 'flowers', `${name}.bin`);
    const bytes = pack(geo, mesh, light);
    writeFileSync(file, bytes);
    console.log(
      `${name} -> ${path.relative(process.cwd(), file)} ${Math.round(bytes.length / 1024)} KB, ${mesh.count} vertici,`,
      `${mesh.index.length / 3} triangoli, ${((performance.now() - started) / 1000).toFixed(1)} s`,
    );
  }
}

function read(file) {
  const raw = readFileSync(file);
  const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  const length = new DataView(buffer).getUint32(0, true);
  const { arrays, ...header } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const types = { float32: Float32Array, uint32: Uint32Array, uint8: Uint8Array };
  const data = Object.fromEntries(Object.entries(arrays).map(([k, a]) => [k, new types[a.type](buffer, 4 + length + a.offset, a.length)]));
  return { header, ...data };
}

// Un solo vertice dove ce n'erano di uguali, poi meno triangoli parte per parte, poi i vertici
// nell'ordine in cui servono
function simplify(geo) {
  const n = geo.open.length / 3;
  const same = new Map();
  const weld = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const at = k => `${Math.round(geo.open[i * 3 + k] * 2e4)},${Math.round(geo.closed[i * 3 + k] * 2e4)},${Math.round(geo.openN[i * 3 + k] * 25)}`;
    const key = `${geo.part[i]}|${at(0)}|${at(1)}|${at(2)}`;
    if (!same.has(key)) same.set(key, i);
    weld[i] = same.get(key);
  }
  // La semplificazione guarda anche la forma chiusa e le normali di tutte e due
  const attributes = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) {
    attributes.set(geo.closed.subarray(i * 3, i * 3 + 3), i * 9);
    attributes.set(geo.openN.subarray(i * 3, i * 3 + 3), i * 9 + 3);
    attributes.set(geo.closedN.subarray(i * 3, i * 3 + 3), i * 9 + 6);
  }
  const weights = [0.8, 0.8, 0.8, 0.3, 0.3, 0.3, 0.1, 0.1, 0.1];
  const kept = geo.header.parts.map((part, p) => {
    const triangles = [];
    for (let t = 0; t < geo.index.length; t += 3) {
      if (geo.part[geo.index[t]] !== p) continue;
      const [a, b, c] = [weld[geo.index[t]], weld[geo.index[t + 1]], weld[geo.index[t + 2]]];
      if (a !== b && b !== c && c !== a) triangles.push(a, b, c);
    }
    const goal = Math.round((triangles.length * (PARTS[part] ?? OTHER).keep) / 3) * 3;
    const [kept, error] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(triangles), geo.open, 3, attributes, 9, weights, null, goal, 1);
    console.log(`  ${part}: ${triangles.length / 3} -> ${kept.length / 3} triangoli, errore ${error.toFixed(5)}`);
    return kept;
  });
  const index = new Uint32Array(kept.reduce((sum, k) => sum + k.length, 0));
  kept.reduce((at, k) => (index.set(k, at), at + k.length), 0);
  const [remap, count] = MeshoptEncoder.reorderMesh(index, true, true); // riscrive anche index
  const pick = (source, size) => {
    const out = new source.constructor(new SharedArrayBuffer(count * size * source.BYTES_PER_ELEMENT));
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) out.set(source.subarray(i * size, i * size + size), remap[i] * size);
    return out;
  };
  const mesh = { count, index: new Uint32Array(new SharedArrayBuffer(index.byteLength)) };
  mesh.index.set(index);
  for (const key of ['open', 'openN', 'closed', 'closedN', 'rest', 'restN']) mesh[key] = pick(geo[key], 3);
  mesh.param = pick(geo.param, 4);
  mesh.part = pick(geo.part, 1);
  if (geo.piece) mesh.piece = pick(geo.piece, 1);
  if (geo.bone) mesh.bone = pick(geo.bone, 3);
  return mesh;
}

// Divide i vertici tra tutti i core. Ogni rimbalzo legge la luce di quello prima
async function bake(mesh, header) {
  const shared = (Type, length) => new Type(new SharedArrayBuffer(length * Type.BYTES_PER_ELEMENT));
  const { count } = mesh;
  const job = {
    mesh,
    heart: header.heart,
    materials: header.parts.map(p => PARTS[p] ?? OTHER),
    hits: shared(Int32Array, count * RAYS), // il triangolo toccato da ogni raggio (-1: il cielo)
    spots: shared(Float32Array, count * RAYS * 2), // e dove (coordinate baricentriche)
    behind: shared(Int32Array, count), // lo stesso, dall'altra parte del petalo
    behindSpot: shared(Float32Array, count * 2),
    direct: shared(Float32Array, count * CHANNELS), // luce che arriva dal cielo e dal cuore
    light: [shared(Float32Array, count * CHANNELS), shared(Float32Array, count * CHANNELS)], // rimandata
    sky: shared(Float32Array, count),
  };
  const threads = Math.max(1, availableParallelism() - 2);
  const workers = Array.from({ length: threads }, (_, k) => new Worker(fileURLToPath(import.meta.url), { workerData: { job, k, threads } }));
  const run = message =>
    Promise.all(
      workers.map(
        w =>
          new Promise((resolve, reject) => {
            w.once('message', resolve);
            w.once('error', reject);
            w.postMessage(message);
          }),
      ),
    );
  await run({ step: 'rays' });
  for (let b = 0; b < BOUNCES; b++) await run({ step: 'bounce', from: b % 2 });
  await Promise.all(workers.map(w => w.terminate()));
  return { light: job.light[BOUNCES % 2], sky: job.sky };
}

// -----------------------------------------------------------------------------------------------
// In ogni thread

function work() {
  const { job, k, threads } = workerData;
  const { mesh, materials } = job;
  const first = Math.floor((mesh.count * k) / threads);
  const last = Math.floor((mesh.count * (k + 1)) / threads);
  parentPort.on('message', message => {
    if (message.step === 'rays') castRays(job, first, last);
    else bounce(job, materials, first, last, message.from);
    parentPort.postMessage('ok');
  });
}

// Punti sparsi in modo uniforme (Hammersley): per ogni vertice gli stessi, girati a caso
const SPREAD = new Map();
function spread(n) {
  if (!SPREAD.has(n)) {
    const reversed = i => {
      let out = 0;
      for (let bit = 0; bit < 32; bit++) if ((i >>> bit) & 1) out += 2 ** -(bit + 1);
      return out;
    };
    SPREAD.set(n, Float64Array.from({ length: n * 2 }, (_, i) => (i % 2 ? reversed(i >> 1) : ((i >> 1) + 0.5) / n)));
  }
  return SPREAD.get(n);
}
const random = seed => {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// n direzioni attorno alla normale di un vertice, più fitte quelle dritte (come conta la luce che
// arriva): chiama visit(x, y, z, quale) per ognuna
function around(normals, i, n, visit) {
  const [nx, ny, nz] = [normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]];
  // Due assi di traverso alla normale
  const flat = Math.abs(ny) < 0.9;
  let [sx, sy, sz] = flat ? [nz, 0, -nx] : [0, -nz, ny];
  const length = Math.hypot(sx, sy, sz);
  sx /= length;
  sy /= length;
  sz /= length;
  const [ox, oy, oz] = [ny * sz - nz * sy, nz * sx - nx * sz, nx * sy - ny * sx];
  const points = spread(n);
  const [shift, turn] = [random(i), random(i + 0.37)];
  for (let r = 0; r < n; r++) {
    const u = (points[r * 2] + shift) % 1;
    const angle = 2 * Math.PI * ((points[r * 2 + 1] + turn) % 1);
    const c = Math.sqrt(u) * Math.cos(angle);
    const s = Math.sqrt(u) * Math.sin(angle);
    const up = Math.sqrt(1 - u);
    visit(nx * up + sx * c + ox * s, ny * up + sy * c + oy * s, nz * up + sz * c + oz * s, r);
  }
}

function castRays({ mesh, heart, hits, spots, behind, behindSpot, direct, sky }, first, last) {
  const { open, openN, closed, closedN, index } = mesh;
  // Le due facce di un petalo sono dello stesso (nell'ibisco sono due parti diverse)
  const owner = Uint8Array.from({ length: index.length / 3 }, (_, t) => mesh.piece?.[index[t * 3]] ?? Math.max(1, mesh.part[index[t * 3]]));
  const own = i => mesh.piece?.[i] ?? Math.max(1, mesh.part[i]);
  const bvh = buildBvh(open, index, owner);
  const basis = new Float32Array(SH_COUNT);
  for (let i = first; i < last; i++) {
    const [nx, ny, nz] = [openN[i * 3], openN[i * 3 + 1], openN[i * 3 + 2]];
    const [x, y, z] = [open[i * 3] + nx * 0.0015, open[i * 3 + 1] + ny * 0.0015, open[i * 3 + 2] + nz * 0.0015];
    around(openN, i, RAYS, (dx, dy, dz, r) => {
      const at = i * RAYS + r;
      cast(bvh, x, y, z, dx, dy, dz, Infinity, false, own(i), SKIN);
      hits[at] = hit.triangle;
      if (hit.triangle >= 0) {
        spots[at * 2] = hit.u;
        spots[at * 2 + 1] = hit.v;
      } else {
        shBasis(dx, dy, dz, basis);
        for (let k = 0; k < SH_COUNT; k++) direct[i * CHANNELS + k] += basis[k] / RAYS;
      }
    });
    // La luce del cuore: una piccola sfera luminosa dove sta la cartella
    let glow = 0;
    const points = spread(HEART.samples);
    const turn = random(i);
    for (let s = 0; s < HEART.samples; s++) {
      const h = 1 - 2 * points[s * 2];
      const angle = 2 * Math.PI * ((points[s * 2 + 1] + turn) % 1);
      const across = Math.sqrt(1 - h * h) * HEART.radius;
      const [lx, ly, lz] = [heart[0] + across * Math.cos(angle) - x, heart[1] + h * HEART.radius - y, heart[2] + across * Math.sin(angle) - z];
      const distance = Math.hypot(lx, ly, lz);
      const facing = (lx * nx + ly * ny + lz * nz) / distance;
      if (facing <= 0) continue;
      if (!cast(bvh, x, y, z, lx / distance, ly / distance, lz / distance, distance, true, own(i), SKIN)) glow += facing / (distance * distance + 0.03);
    }
    direct[i * CHANNELS + SH_COUNT] = glow / HEART.samples;
    // Dall'altra parte del petalo
    cast(bvh, open[i * 3] - nx * 0.0004, open[i * 3 + 1] - ny * 0.0004, open[i * 3 + 2] - nz * 0.0004, -nx, -ny, -nz, 0.03);
    behind[i] = hit.triangle;
    behindSpot[i * 2] = hit.u;
    behindSpot[i * 2 + 1] = hit.v;
  }
  const bud = buildBvh(closed, index, owner);
  for (let i = first; i < last; i++) {
    const [x, y, z] = [0, 1, 2].map(k => closed[i * 3 + k] + closedN[i * 3 + k] * 0.0015);
    let seen = 0;
    around(closedN, i, BUD_RAYS, (dx, dy, dz) => {
      if (!cast(bud, x, y, z, dx, dy, dz, Infinity, true, own(i), SKIN)) seen++;
    });
    sky[i] = seen / BUD_RAYS;
  }
}

// Un rimbalzo: ogni vertice raccoglie la luce rimandata, al giro prima, da quello che vede
function bounce({ mesh, hits, spots, behind, behindSpot, direct, light }, materials, first, last, from) {
  const before = light[from];
  const after = light[1 - from];
  const { index } = mesh;
  const received = new Float32Array(CHANNELS);
  const gather = (triangle, u, v, weight) => {
    const ia = index[triangle * 3] * CHANNELS;
    const ib = index[triangle * 3 + 1] * CHANNELS;
    const ic = index[triangle * 3 + 2] * CHANNELS;
    const w = 1 - u - v;
    for (let k = 0; k < CHANNELS; k++) received[k] += weight * (w * before[ia + k] + u * before[ib + k] + v * before[ic + k]);
  };
  // Quello che arriva su un vertice: diretto e di rimbalzo. Tenuto da parte per la faccia opposta
  const incoming = new Float32Array((last - first) * CHANNELS);
  for (let i = first; i < last; i++) {
    received.fill(0);
    for (let r = i * RAYS; r < (i + 1) * RAYS; r++) if (hits[r] >= 0) gather(hits[r], spots[r * 2], spots[r * 2 + 1], 1 / RAYS);
    for (let k = 0; k < CHANNELS; k++) incoming[(i - first) * CHANNELS + k] = received[k] + direct[i * CHANNELS + k];
  }
  for (let i = first; i < last; i++) {
    const { reflect, transmit } = materials[mesh.part[i]];
    received.fill(0);
    // Attraverso il petalo passa una parte della luce che arriva sull'altra faccia: quella che lei
    // rimanda, divisa per quanto ne rimanda
    if (transmit > 0 && behind[i] >= 0) gather(behind[i], behindSpot[i * 2], behindSpot[i * 2 + 1], transmit / (reflect + transmit));
    for (let k = 0; k < CHANNELS; k++) after[i * CHANNELS + k] = reflect * incoming[(i - first) * CHANNELS + k] + received[k];
  }
}

// -----------------------------------------------------------------------------------------------

function pack({ header, mats }, mesh, { light, sky }) {
  const { count } = mesh;
  const entries = [];
  const blobs = [];
  // Differenze tra un valore e il precedente, componente per componente, col segno in fondo (così
  // quelle piccole restano numeri piccoli); un byte alla volta, così gzip trova le ripetizioni
  const add = (name, type, components, values) => {
    const n = values.length / components;
    const wide = type === 'uint16' || type === 'uint32';
    const bytes = type === 'uint32' ? 4 : wide ? 2 : 1;
    const mask = bytes === 4 ? 0xffffffff : 2 ** (bytes * 8) - 1;
    const out = new Uint8Array(values.length * bytes);
    for (let c = 0; c < components; c++) {
      let previous = 0;
      for (let i = 0; i < n; i++) {
        const value = values[i * components + c];
        const half = 2 ** (bytes * 8 - 1);
        let d = value - previous;
        if (d >= half) d -= 2 * half;
        if (d < -half) d += 2 * half;
        const z = (d < 0 ? -2 * d - 1 : 2 * d) & mask;
        for (let k = 0; k < bytes; k++) out[c * n * bytes + (bytes - 1 - k) * n + i] = (z >>> (8 * k)) & 255;
        previous = value;
      }
    }
    entries.push({ name, type, components, count: n });
    blobs.push(out);
  };
  const box = values => {
    const min = [0, 1, 2].map(k => values.reduce((m, v, i) => (i % 3 === k ? Math.min(m, v) : m), Infinity));
    const size = [0, 1, 2].map(k => values.reduce((m, v, i) => (i % 3 === k ? Math.max(m, v) : m), -Infinity) - min[k]);
    return { min, size };
  };
  const positions = (name, values) => {
    const { min, size } = box(values);
    // A passi di 1/8192: più fini non si vedono, e così il file è più leggero
    add(name, 'uint16', 3, Array.from(values, (v, i) => Math.round(((v - min[i % 3]) / size[i % 3]) * 8191) * 8));
    return { min: min.map(round), size: size.map(round) };
  };
  const round = v => Math.round(v * 1e6) / 1e6;
  const normals = (name, values) => add(name, 'int8', 3, Array.from(values, v => Math.round(v * 127)));
  const byte = v => Math.round(Math.min(1, Math.max(0, v)) * 255);

  const rig = header.rig === 'petals';
  add('index', count > 65535 ? 'uint32' : 'uint16', 1, mesh.index);
  // petals: rest è la forma chiusa già girata attorno alla cerniera, open quella aperta
  const boxes = { rest: positions('rest', mesh.rest), ...(rig && { open: positions('open', mesh.open) }) };
  normals('restNormal', mesh.restN);
  if (rig) normals('openNormal', mesh.openN);
  add('part', 'uint8', 1, mesh.part);
  add(rig ? 'piece' : 'bone', 'uint8', rig ? 1 : 3, rig ? mesh.piece : mesh.bone);
  add('param', 'uint8', 4, Array.from(mesh.param, (v, i) => byte(i % 4 === 0 ? v * 0.5 + 0.5 : v)));

  // La luce: ogni armonica ha la sua scala; il cuore la radice (è fortissimo vicino e debole lontano)
  const lightScale = Array.from({ length: SH_COUNT }, (_, k) => {
    let max = 0;
    for (let i = 0; i < count; i++) max = Math.max(max, Math.abs(light[i * CHANNELS + k]));
    return round(max);
  });
  const coefficients = new Array(count * SH_COUNT);
  const hearts = new Array(count);
  const glows = Array.from({ length: count }, (_, i) => light[i * CHANNELS + SH_COUNT]);
  const heartScale = round([...glows].sort((x, y) => x - y)[Math.floor(count * 0.995)]);
  for (let i = 0; i < count; i++) {
    // Le armoniche più fini (dalla decima) a passi doppi: non si vede, e il file è più leggero
    for (let k = 0; k < SH_COUNT; k++) {
      const step = k < 9 ? 1 : 2;
      coefficients[i * SH_COUNT + k] = Math.round(((light[i * CHANNELS + k] / lightScale[k]) * 127) / step) * step;
    }
    hearts[i] = byte(Math.sqrt(glows[i] / heartScale));
  }
  add('light', 'int8', SH_COUNT, coefficients);
  add('heart', 'uint8', 1, hearts);
  add('sky', 'uint8', 1, Array.from(sky, byte));

  const { name, credit, parts, hinges, frames, bones } = header;
  const info = { version: 2, name, rig: header.rig, vertices: count, parts, boxes, lightScale, heartScale, hinges, frames, bones, credit, data: entries };
  if (mats) {
    entries.push({ name: 'matrices', type: 'float32', components: 1, count: mats.length });
    blobs.push(new Uint8Array(mats.buffer, mats.byteOffset, mats.byteLength));
  }
  let text = Buffer.from(JSON.stringify(info));
  const head = Buffer.alloc(4);
  head.writeUInt32LE(text.length);
  return gzipSync(Buffer.concat([head, text, ...blobs]), { level: 9 });
}
