// I grani di luce del fiore: punti a caso sulla sua superficie, fitti uguale ovunque. Ognuno sta su
// un triangolo della mesh (tri: i tre vertici, bary: i pesi del secondo e del terzo), così segue i
// petali mentre si aprono. All'inizio ogni grano è una stella di una galassia (star, vedi sotto) e
// poi va al suo posto (vedi GRAINS_VERT in shaders.js).
// Sono in ordine casuale: i primi N sono un fiore intero, solo meno fitto.
// Si calcolano in un worker, così la pagina non si ferma (loadGrains in flowerData.js).

export const GALAXY_RADIUS = 1.3; // dove finisce il disco, in raggi della galassia
// I suoi due bracci: quanto si avvolgono, e di quanto li precede la polvere (radianti). Gli stessi per
// le stelle (shaders.js) e per l'immagine della loro luce diffusa (scripts/sky/bake_galaxy.mjs)
export const SPIRAL = { wind: 2.75, lane: 0.42 };

// Quando tocca a un punto del fiore, mentre si compone (0 primo, 1 ultimo): i petali dalla base
// alla punta. Nella rosa (vedi arrival.js) il gambo e le foglie stanno tutti nel nucleo; nell'ibisco
// vanno dal fiore in giù, e la stessa formula è in POSE_VERT (shaders.js)
export const ORDER = { petal: [0.08, 0.8], stem: [0.1, 0.32] };
const ORDER_ROSE = { petal: [0, 1], stem: [0, 0] };

// Quanto è fitto di grani ogni pezzo del fiore
const DENSITY = { petal: 1, 'petal-inner': 1, filament: 1.6, stigma: 2.4, column: 1.6, anther: 2, leaf: 0.5, calyx: 0.8 };

export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// flower: i suoi dati, da loadFlower · petals: quante parti, le prime, sono petali · count: quanti grani
export function makeGrains({ header, index, param, part, ...shapes }, petals, count) {
  const random = seeded(20261201);
  const orders = header.rig === 'petals' ? ORDER_ROSE : ORDER;
  const shape = header.rig === 'petals' ? 'open' : 'rest';
  const position = shapes[shape];
  const { min, size } = header.boxes[shape];
  const density = header.parts.map(p => DENSITY[p] ?? 0.7);
  const triangles = index.length / 3;
  const at = (v, k) => min[k] + (size[k] * position[v * 4 + k]) / 65535;

  // Triangoli in proporzione alla loro area
  const areas = new Float64Array(triangles + 1);
  for (let t = 0; t < triangles; t++) {
    const [a, b, c] = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
    const [ux, uy, uz] = [at(b, 0) - at(a, 0), at(b, 1) - at(a, 1), at(b, 2) - at(a, 2)];
    const [vx, vy, vz] = [at(c, 0) - at(a, 0), at(c, 1) - at(a, 1), at(c, 2) - at(a, 2)];
    areas[t + 1] = areas[t] + Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) * density[part[a]];
  }
  const find = (cdf, x) => {
    let lo = 0;
    let hi = cdf.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] <= x) lo = mid;
      else hi = mid;
    }
    return lo;
  };

  const tri = new Uint16Array(count * 4);
  const bary = new Uint16Array(count * 2);
  const rnd = new Uint8Array(count * 4);
  const star = new Uint16Array(count * 4);
  const order = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = find(areas, random() * areas[triangles]);
    const [a, b, c] = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]];
    const r = Math.sqrt(random());
    const s = random();
    const [u, v] = [r * (1 - s), r * s];
    tri.set([a, b, c], i * 4);
    bary.set([u * 65535, v * 65535], i * 2);
    for (let k = 0; k < 4; k++) rnd[i * 4 + k] = random() * 256;
    const mix = (x, y, z) => x * (1 - u - v) + y * u + z * v;
    const petal = part[a] < petals;
    const [from, scale] = petal ? orders.petal : orders.stem;
    const along = petal ? mix(param[a * 4 + 1], param[b * 4 + 1], param[c * 4 + 1]) / 255 : -0.42 - mix(at(a, 1), at(b, 1), at(c, 1));
    order[i] = Math.min(1, Math.max(0, from + scale * along));
    star[i * 4 + 1] = order[i] * 65535;
    star[i * 4 + 2] = mix(param[a * 4 + 2], param[b * 4 + 2], param[c * 4 + 2]) * 257; // distanza dal bordo del petalo
  }

  // La galassia. Il raggio di ogni stella: prima arrivano quelle al centro, poi il disco e i
  // bracci, che si avvolgono nel fiore. I raggi si distribuiscono come la luce di una galassia
  // vera: un nucleo piccolo e fitto e un disco che sfuma piano verso fuori
  const bulge = x => 5 * Math.exp(-x / 0.06);
  const disk = x => Math.exp(-x / 0.33) * (1 - 0.75 * Math.exp(-x / 0.07));
  const steps = 1024;
  const cdf = new Float64Array(steps + 1);
  for (let k = 1; k <= steps; k++) {
    const x = ((k - 0.5) / steps) * GALAXY_RADIUS;
    cdf[k] = cdf[k - 1] + x * (bulge(x) + disk(x));
  }
  // In ordine di arrivo, a secchi (veloce, e un po' di caso serve)
  const buckets = 4096;
  const place = new Uint16Array(count);
  const start = new Uint32Array(buckets + 1);
  for (let i = 0; i < count; i++) {
    place[i] = Math.min(buckets - 1, Math.max(0, Math.floor((order[i] * 0.9 + random() * 0.1) * buckets)));
    start[place[i] + 1]++;
  }
  for (let k = 1; k <= buckets; k++) start[k] += start[k - 1];
  for (let i = 0; i < count; i++) {
    const q = ((start[place[i]]++ + 0.5) / count) * cdf[steps];
    const k = find(cdf, q);
    const x = ((k + (q - cdf[k]) / (cdf[k + 1] - cdf[k])) / steps) * GALAXY_RADIUS;
    star[i * 4] = (x / GALAXY_RADIUS) * 65535;
    star[i * 4 + 3] = random() < bulge(x) / (bulge(x) + disk(x)) ? 65535 : 0; // del nucleo
  }
  return { tri, bary, rnd, star, arrival: arrivals(star, count) };
}

// Quando partono, in media, le stelle a ogni raggio della galassia, dal centro (0-1): con loro si
// avvolge anche la luce diffusa del disco (createDisc in flowerParts.js)
const RINGS = 64;
function arrivals(star, count) {
  const sum = new Float32Array(RINGS + 1);
  const n = new Uint32Array(RINGS + 1);
  for (let i = 0; i < count; i++) {
    const ring = Math.round((star[i * 4] / 65535) * RINGS);
    sum[ring] += star[i * 4 + 1] / 65535;
    n[ring]++;
  }
  // (dove non ce ne sono, come nell'anello prima)
  for (let k = 0, last = 0; k <= RINGS; k++) sum[k] = last = n[k] ? sum[k] / n[k] : last;
  return sum;
}
