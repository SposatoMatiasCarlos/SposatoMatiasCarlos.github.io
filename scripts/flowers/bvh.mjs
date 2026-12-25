// Albero di scatole (BVH) per sapere in fretta quale triangolo tocca un raggio. Fatto per bake.mjs:
// milioni di raggi, quindi niente oggetti creati per strada; il risultato sta in `hit`.

const BINS = 14;
const LEAF = 3; // triangoli al massimo in una foglia

// owner: di chi è ogni triangolo (vedi cast)
export function buildBvh(position, index, owner) {
  const count = index.length / 3;
  const order = Uint32Array.from({ length: count }, (_, i) => i);
  const low = new Float32Array(count * 3);
  const high = new Float32Array(count * 3);
  const middle = new Float32Array(count * 3);
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [position[index[t * 3] * 3 + k], position[index[t * 3 + 1] * 3 + k], position[index[t * 3 + 2] * 3 + k]];
      low[t * 3 + k] = Math.min(a, b, c);
      high[t * 3 + k] = Math.max(a, b, c);
      middle[t * 3 + k] = (low[t * 3 + k] + high[t * 3 + k]) / 2;
    }
  }
  // Nodi: scatola (6 numeri) e, per una foglia, primo triangolo e quanti; per gli altri il figlio
  // destro (il sinistro viene subito dopo il padre) e 0
  const box = new Float32Array(count * 2 * 6);
  const link = new Uint32Array(count * 2 * 2);
  let nodes = 0;
  const grow = (out, at, t) => {
    for (let k = 0; k < 3; k++) {
      if (low[t * 3 + k] < out[at + k]) out[at + k] = low[t * 3 + k];
      if (high[t * 3 + k] > out[at + 3 + k]) out[at + 3 + k] = high[t * 3 + k];
    }
  };
  const area = (b, at) => {
    const [x, y, z] = [b[at + 3] - b[at], b[at + 4] - b[at + 1], b[at + 5] - b[at + 2]];
    return x < 0 ? 0 : x * y + y * z + z * x;
  };
  const bins = new Float32Array(BINS * 6);
  const sizes = new Uint32Array(BINS);
  const right = new Float32Array(BINS);
  const merged = new Float32Array(6);
  const build = (first, n) => {
    const node = nodes++;
    box.fill(Infinity, node * 6, node * 6 + 3).fill(-Infinity, node * 6 + 3, node * 6 + 6);
    for (let i = first; i < first + n; i++) grow(box, node * 6, order[i]);
    // Il taglio che costa meno, provando le fette di ogni asse (euristica dell'area)
    let best = Infinity;
    let axis = -1;
    let cut = 0;
    let from = 0;
    let scale = 0;
    for (let k = 0; k < 3 && n > LEAF; k++) {
      let min = Infinity;
      let max = -Infinity;
      for (let i = first; i < first + n; i++) {
        min = Math.min(min, middle[order[i] * 3 + k]);
        max = Math.max(max, middle[order[i] * 3 + k]);
      }
      if (max - min < 1e-9) continue;
      const s = (BINS * 0.9999) / (max - min);
      for (let b = 0; b < BINS; b++) bins.fill(Infinity, b * 6, b * 6 + 3).fill(-Infinity, b * 6 + 3, b * 6 + 6);
      sizes.fill(0);
      for (let i = first; i < first + n; i++) {
        const b = Math.floor((middle[order[i] * 3 + k] - min) * s);
        sizes[b]++;
        grow(bins, b * 6, order[i]);
      }
      const sweep = (b, side) => {
        for (let j = 0; j < 3; j++) {
          merged[j] = Math.min(merged[j], bins[b * 6 + j]);
          merged[j + 3] = Math.max(merged[j + 3], bins[b * 6 + 3 + j]);
        }
        return area(merged, 0) * side;
      };
      merged.fill(Infinity, 0, 3).fill(-Infinity, 3, 6);
      for (let b = BINS - 1, seen = 0; b > 0; b--) right[b] = sweep(b, (seen += sizes[b]));
      merged.fill(Infinity, 0, 3).fill(-Infinity, 3, 6);
      for (let b = 0, seen = 0; b < BINS - 1; b++) {
        const cost = sweep(b, (seen += sizes[b])) + right[b + 1];
        if (seen > 0 && seen < n && cost < best) [best, axis, cut, from, scale] = [cost, k, b, min, s];
      }
    }
    if (axis < 0) {
      link[node * 2] = first;
      link[node * 2 + 1] = n;
      return node;
    }
    let i = first;
    let j = first + n - 1;
    while (i <= j) {
      if (Math.floor((middle[order[i] * 3 + axis] - from) * scale) <= cut) i++;
      else [order[i], order[j--]] = [order[j], order[i]];
    }
    build(first, i - first);
    link[node * 2] = build(i, first + n - i);
    link[node * 2 + 1] = 0;
    return node;
  };
  build(0, count);

  // I triangoli nell'ordine dell'albero: un vertice e due lati
  const tri = new Float32Array(count * 9);
  order.forEach((t, i) => {
    for (let k = 0; k < 3; k++) {
      const a = position[index[t * 3] * 3 + k];
      tri[i * 9 + k] = a;
      tri[i * 9 + 3 + k] = position[index[t * 3 + 1] * 3 + k] - a;
      tri[i * 9 + 6 + k] = position[index[t * 3 + 2] * 3 + k] - a;
    }
  });
  return { box, link, tri, order, owner: Uint8Array.from(order, t => owner[t]) };
}

// L'ultimo triangolo toccato: quale, a che distanza, e dove (pesi del secondo e terzo vertice)
export const hit = { triangle: -1, distance: 0, u: 0, v: 0 };
const stack = new Int32Array(96);

// Il triangolo più vicino lungo il raggio, entro far; any: basta il primo che capita (è vero o
// falso, più in fretta) · own, skin: più vicini di skin non contano i triangoli di own (i petali sono
// gusci sottili, e un vertice può finire appena sotto la loro faccia opposta: non deve fargli ombra)
export function cast({ box, link, tri, order, owner }, ox, oy, oz, dx, dy, dz, far = Infinity, any = false, own = -1, skin = 0) {
  // (niente [a, b] = [c, d] qui dentro: creerebbe un array a ogni passo, ed è il ciclo più caldo)
  const ix = 1 / dx;
  const iy = 1 / dy;
  const iz = 1 / dz;
  let near = far;
  let found = -1;
  let top = 0;
  stack[top++] = 0;
  while (top > 0) {
    const node = stack[--top];
    const b = node * 6;
    const x0 = (box[b] - ox) * ix;
    const x1 = (box[b + 3] - ox) * ix;
    const y0 = (box[b + 1] - oy) * iy;
    const y1 = (box[b + 4] - oy) * iy;
    const z0 = (box[b + 2] - oz) * iz;
    const z1 = (box[b + 5] - oz) * iz;
    let enter = x0 < x1 ? x0 : x1;
    let leave = x0 < x1 ? x1 : x0;
    if ((y0 < y1 ? y0 : y1) > enter) enter = y0 < y1 ? y0 : y1;
    if ((y0 < y1 ? y1 : y0) < leave) leave = y0 < y1 ? y1 : y0;
    if ((z0 < z1 ? z0 : z1) > enter) enter = z0 < z1 ? z0 : z1;
    if ((z0 < z1 ? z1 : z0) < leave) leave = z0 < z1 ? z1 : z0;
    if (leave < 0 || enter > leave || enter > near) continue;
    const n = link[node * 2 + 1];
    if (n === 0) {
      stack[top++] = link[node * 2];
      stack[top++] = node + 1;
      continue;
    }
    const end = link[node * 2] + n;
    for (let i = end - n; i < end; i++) {
      const t = i * 9;
      const e1x = tri[t + 3];
      const e1y = tri[t + 4];
      const e1z = tri[t + 5];
      const e2x = tri[t + 6];
      const e2y = tri[t + 7];
      const e2z = tri[t + 8];
      const px = dy * e2z - dz * e2y;
      const py = dz * e2x - dx * e2z;
      const pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-14 && det < 1e-14) continue;
      const inv = 1 / det;
      const sx = ox - tri[t];
      const sy = oy - tri[t + 1];
      const sz = oz - tri[t + 2];
      const u = (sx * px + sy * py + sz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y;
      const qy = sz * e1x - sx * e1z;
      const qz = sx * e1y - sy * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < 0 || u + v > 1) continue;
      const distance = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (distance <= 0 || distance >= near || (distance < skin && owner[i] === own)) continue;
      if (any) return true;
      near = distance;
      found = i;
      hit.u = u;
      hit.v = v;
    }
  }
  hit.triangle = found < 0 ? -1 : order[found];
  hit.distance = near;
  return found >= 0;
}
