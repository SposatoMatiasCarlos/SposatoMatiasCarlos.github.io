import * as THREE from 'three';

// Il cielo dietro il fiore, su una sfera lontana (vedi SKY_VERT): stelle di luce e colore
// diversi, la Via Lattea di traverso e qualche galassia lontana, piccola e lontana dal fiore
// (le nebulose sono in nebula.js). Tutto fermo: niente stelle che tremolano. È sempre lo
// stesso (numeri a caso con seme).

export const SKY_RADIUS = 45;
const STARS = 14000;
const MILKY = 46000;
// Galassie lontane: quante, e il riquadro attorno al fiore (radianti dal centro della vista, a
// destra e in alto) dove non ce ne sono, così non sembrano un timbro vicino al fiore
const GALAXIES = 8;
const CLEAR = [0.5, 0.36];

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;

// Rumore liscio a più scale, per nubi e filamenti
function makeNoise(seed) {
  const rnd = seeded(seed);
  const table = Float32Array.from({ length: 512 }, () => rnd());
  const at = (x, y) => table[(((x * 73856093) ^ (y * 19349663)) >>> 0) % 512];
  const value = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), sx), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), sx), sy);
  };
  return (x, y) => value(x, y) * 0.5 + value(x * 2.1, y * 2.1) * 0.27 + value(x * 4.3, y * 4.3) * 0.15 + value(x * 8.7, y * 8.7) * 0.08;
}

// lookDir: dove guarda la telecamera sul fiore aperto. Via Lattea, nebulose e galassie stanno
// nella parte di cielo che si vede da lì
export function makeSky(lookDir) {
  const rnd = seeded(31);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  const noise = makeNoise(17);
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(lookDir, up).normalize();
  const camUp = new THREE.Vector3().crossVectors(right, lookDir).normalize();
  const dir = new THREE.Vector3();
  // Un punto del cielo a (x, y) radianti dal centro della vista, nel piano dello schermo
  const view = (x, y) => dir.copy(lookDir).addScaledVector(right, Math.tan(x)).addScaledVector(camUp, Math.tan(y)).normalize();
  const along = right.clone().multiplyScalar(Math.cos(0.62)).add(camUp.clone().multiplyScalar(Math.sin(0.62))).normalize();
  const normal = new THREE.Vector3().crossVectors(lookDir, along).normalize();
  const band = (phi, lat) =>
    dir.copy(lookDir).multiplyScalar(Math.cos(phi)).addScaledVector(along, Math.sin(phi)).multiplyScalar(Math.cos(lat)).addScaledVector(normal, Math.sin(lat)).normalize();
  // Colore di una stella: azzurrina, bianca o arancio, mai troppo satura
  const starColor = k =>
    k < 0.5 ? [lerp(0.72, 1, k * 2), lerp(0.82, 0.98, k * 2), 1] : [1, lerp(0.98, 0.8, (k - 0.5) * 2), lerp(0.95, 0.62, (k - 0.5) * 2)];

  const total = STARS + MILKY + GALAXIES * 520;
  const pos = new Float32Array(total * 3);
  const color = new Float32Array(total * 3);
  const star = new Float32Array(total * 2);
  let i = 0;
  const put = (c, light, size) => {
    pos.set([dir.x * SKY_RADIUS, dir.y * SKY_RADIUS, dir.z * SKY_RADIUS], i * 3);
    color.set(c, i * 3);
    star.set([light, size], i * 2);
    i++;
  };

  // Stelle: dappertutto, un po' più fitte lungo la Via Lattea; poche luminose, tante deboli
  for (let s = 0; s < STARS; s++) {
    if (rnd() < 0.3) {
      band(rnd() * Math.PI * 2, gauss() * 0.22);
    } else {
      const z = rnd() * 2 - 1;
      const a = rnd() * Math.PI * 2;
      dir.set(Math.sqrt(1 - z * z) * Math.cos(a), z, Math.sqrt(1 - z * z) * Math.sin(a));
    }
    const b = rnd() ** 6;
    put(starColor(Math.min(1, Math.max(0, 0.5 + gauss() * 0.24))), 0.1 + 1.1 * b, 1 + 2.6 * b ** 0.7);
  }

  // Via Lattea: una fascia di polvere di stelle a nubi, con una fenditura scura a chiazze nel
  // mezzo e il centro più caldo e luminoso poco a sinistra del fiore
  for (let tries = 0, made = 0; made < MILKY && tries < MILKY * 12; tries++) {
    const phi = (rnd() - 0.5) * 1.9;
    const lat = gauss() * 0.085 * (1 + 0.5 * noise(phi * 2 + 7, 3));
    const cloud = noise(phi * 3.2 + 11, lat * 26 + 5);
    const core = Math.exp(-((phi + 0.35) ** 2) / 0.18);
    let keep = 0.15 + 1.25 * (cloud - 0.35) + 0.5 * core;
    const riftWidth = 0.008 + 0.03 * noise(phi * 5 + 3, 9);
    const dark = Math.exp(-(((lat - 0.015 * Math.sin(phi * 2.3)) / riftWidth) ** 2));
    keep *= 1 - 0.9 * dark * noise(phi * 9 + 1, lat * 40);
    if (rnd() > keep) continue;
    band(phi, lat);
    const warm = core * 0.8;
    put([lerp(0.8, 1, warm), lerp(0.85, 0.9, warm), lerp(1, 0.78, warm)], (0.05 + 0.08 * rnd()) * (0.7 + 0.9 * core), 1.8 + 2.6 * rnd());
    made++;
  }

  // Galassie lontane: piccole spirali ed ellittiche, inclinate a caso, col nucleo caldo
  for (let g = 0; g < GALAXIES; g++) {
    let cx;
    let cy;
    do {
      cx = (rnd() - 0.5) * 2.4;
      cy = (rnd() - 0.5) * 1.4;
    } while (Math.abs(cx) < CLEAR[0] && Math.abs(cy) < CLEAR[1]);
    const size = (0.25 + 0.8 * rnd() ** 2) * (Math.PI / 180);
    const tilt = 0.15 + 0.85 * rnd();
    const turn = rnd() * Math.PI;
    const spiral = rnd() < 0.65;
    const tint = rnd() < 0.3 ? [0.85, 0.9, 1] : rnd() < 0.5 ? [1, 0.88, 0.8] : [0.95, 0.92, 1];
    const n = 220 + Math.floor(300 * rnd());
    for (let s = 0; s < n; s++) {
      let x;
      let y;
      const core = rnd() < 0.3;
      if (spiral && !core) {
        const rr = rnd() ** 0.8;
        const a = (rnd() < 0.5 ? 0 : Math.PI) + rr * 5 + gauss() * 0.25;
        x = Math.cos(a) * rr;
        y = Math.sin(a) * rr;
      } else {
        const rr = Math.abs(gauss()) * (core ? 0.18 : 0.45);
        const a = rnd() * Math.PI * 2;
        x = Math.cos(a) * rr;
        y = Math.sin(a) * rr;
      }
      y *= tilt;
      const px = (x * Math.cos(turn) - y * Math.sin(turn)) * size;
      const py = (x * Math.sin(turn) + y * Math.cos(turn)) * size;
      view(cx + px, cy + py);
      const warm = core ? 1 : 0.3;
      put([lerp(tint[0], 1, warm * 0.3), lerp(tint[1], 0.9, warm * 0.4), lerp(tint[2], 0.75, warm * 0.5)], core ? 0.08 + 0.08 * rnd() : 0.035 + 0.045 * rnd(), core ? 1.5 : 1.2 + 0.8 * rnd());
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, i * 3), 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(color.subarray(0, i * 3), 3));
  geometry.setAttribute('aStar', new THREE.BufferAttribute(star.subarray(0, i * 2), 2));
  return geometry;
}
