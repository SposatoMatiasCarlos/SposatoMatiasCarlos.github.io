import { useEffect, useMemo, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { loadFlower } from './flowerData.js';
import { DEPTH_FRAG, DEPTH_VERT, FLOWER_FRAG, FLOWER_VERT, SKY_VERT } from './shaders.js';
import { createNebula } from './nebula.js';
import { makeSky } from './sky.js';

// Il fiore di particelle nello spazio, dentro la scena 3D della Home (stessa telecamera e
// stessa profondità della cartella: i petali la nascondono e lei nasconde i petali dietro).
// Arrivati i dati, tutto in un unico movimento senza pause: una galassia gira, le sue stelle
// vanno a spirale a comporre il bocciolo (form), che si apre (bloom) mentre le ultime arrivano;
// intanto la telecamera scorre dalla galassia al bocciolo al fiore aperto. La cartella sta nel
// cuore del fiore (place) e ne esce mentre i petali si aprono; i progetti girano su un'orbita
// attorno al fiore (place.ring). A fiore aperto (onOpen) il fiore sta fermo e i suoi punti
// respirano appena, ognuno per conto suo, e trascinando la telecamera gli gira attorno.
// Ricaricando la pagina l'arrivo si rivede; tornando alla Home da un progetto no (played).

// Tempi dell'arrivo, in secondi
// (la galassia si avvolge nel bocciolo mentre il bocciolo comincia già ad aprirsi: niente pause)
const T = { reveal: 0.8, form: [0.4, 3.2], bloom: [2.4, 5.6], camera: 5.8, settle: 0.9 };
const GALAXY = { far: 1.75, size: 3.0 }; // telecamera della galassia rispetto al bocciolo, raggio della galassia
const PULSE_LIFE = 1.2; // secondi di un'onda di luce
const TINT_SPEED = 1.3; // raggi del fiore al secondo del colore nuovo dei petali (come l'onda)
const TINT = 0.6; // quanto i petali prendono il colore della cartella aperta
const COMPOSE = 0.07; // quanto il fiore sta più in basso del centro dello schermo (in altezze)
const ZONES = 16;
const LIGHT = new THREE.Vector3(-0.5, 0.75, 0.45).normalize(); // dall'alto a sinistra, rispetto alla telecamera
// Telecamera trascinata attorno al fiore: radianti per altezza dello schermo, altezze possibili
// (radianti sopra l'orizzonte), quanto continua a girare lasciata (smorzamento al secondo)
const ORBIT = { speed: 3.2, el: [0.2, 1.35], coast: 3.5 };
// La cartella che si compone durante l'apertura (in parti della sua durata, T.bloom): quando
// salgono i punti, quando diventa solida (dal basso, dietro di loro) e quando compare la scritta
const FOLDER = { gather: [0.18, 0.8], solid: [0.58, 0.95], reveal: [0.9, 1] };
const ramp = ([a, b], x) => Math.min(1, Math.max(0, (x - a) / (b - a)));

let played = false; // l'arrivo si è già visto da quando è stata caricata la pagina

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randoms(count, seed) {
  const rnd = seeded(seed);
  const data = new Float32Array(count * 4);
  for (let i = 0; i < data.length; i++) data[i] = rnd();
  return data;
}

// Catmull-Rom su un numero: passa per b a t=0 e per c a t=1, senza fermarsi (a e d sono i
// punti prima e dopo)
const spline = (a, b, c, d, t) =>
  0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);

// Dove sta ogni punto nella galassia, prima di comporre il fiore (aGal, vedi shaders.js): il
// raggio, in raggi della galassia (fino a 1.3), e 1 se è una stella del nucleo. Il raggio cresce
// con la distanza del punto dal centro del fiore, con un po' di caso: le stelle del nucleo vanno
// nel cuore del bocciolo e quelle vicine restano vicine. E i raggi si distribuiscono come la luce
// di una galassia vera: un nucleo piccolo e fitto e un disco che sfuma piano verso fuori
function galaxyPlaces(skin, count) {
  const rnd = seeded(77);
  const R = 1.3;
  const N = 1024;
  const bulge = r => 5 * Math.exp(-r / 0.06);
  const disk = r => Math.exp(-r / 0.32) * (1 - 0.75 * Math.exp(-r / 0.07));
  // Quante stelle entro ogni raggio
  const cdf = new Float64Array(N + 1);
  for (let k = 1; k <= N; k++) {
    const r = ((k - 0.5) / N) * R;
    cdf[k] = cdf[k - 1] + r * (bulge(r) + disk(r));
  }
  // In ordine di distanza dal centro del fiore, a secchi (veloce, e il caso c'è già)
  const B = 4096;
  const slot = new Uint16Array(count);
  const start = new Uint32Array(B + 1);
  for (let i = 0; i < count; i++) {
    const d = skin[i * 4 + 3] / 255 + (rnd() - 0.5) * 0.1;
    slot[i] = Math.min(B - 1, Math.max(0, Math.floor(d * B)));
    start[slot[i] + 1]++;
  }
  for (let k = 1; k <= B; k++) start[k] += start[k - 1];
  const out = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const q = ((start[slot[i]]++ + 0.5) / count) * cdf[N];
    let lo = 0;
    let hi = N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] <= q) lo = mid;
      else hi = mid;
    }
    const r = ((lo + (q - cdf[lo]) / (cdf[hi] - cdf[lo])) / N) * R;
    out[i * 2] = r;
    out[i * 2 + 1] = rnd() < bulge(r) / (bulge(r) + disk(r)) ? 1 : 0;
  }
  return out;
}

// Centro e grandezza del bocciolo della rosa: la stessa chiusura dello shader (warp, con
// apertura 0), fatta qui su un campione dei petali
function warpedBud(d, { axis: [ax, az], base, radius, lift, twist, taper }) {
  const { header, position, normal, bones } = d;
  const [lo, size] = [header.posMin, header.posSize];
  const points = [];
  for (let i = 0; i < header.count; i += 31) {
    if (normal[i * 4 + 3] !== 0) continue; // solo i petali
    const q = [0, 1, 2].map(k => lo[k] + (size[k] * position[i * 3 + k]) / 65535);
    const [x, y, z] = [0, 4, 8].map(o => bones[o] * q[0] + bones[o + 1] * q[1] + bones[o + 2] * q[2] + bones[o + 3]);
    const r = Math.hypot(x - ax, z - az);
    const g = radius * Math.tanh(r / radius);
    const s = smoothstep(base - 0.45, base - 0.05, y);
    const dd = r - g;
    const th = Math.atan2(z - az, x - ax) + s * twist * dd;
    const wy = y + s * lift * dd;
    const rr = (r - s * dd) * (1 - taper * s * smoothstep(0, 1, wy));
    points.push(new THREE.Vector3(ax + Math.cos(th) * rr, wy, az + Math.sin(th) * rr));
  }
  const center = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
  const dist = points.map(p => p.distanceTo(center)).sort((a, b) => a - b);
  return { center: center.toArray(), radius: dist[Math.floor(dist.length * 0.95)] };
}

// Da dove guarda la telecamera sul fiore aperto: la direzione del cielo che si vede dietro
function lookDirection({ az, el }) {
  return new THREE.Vector3(-Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}

function createWorld(data, flower) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const params = new URLSearchParams(window.location.search);
  // Solo in sviluppo: ?at=6 ferma l'arrivo al sesto secondo, ?lite disegna pochi punti (per le
  // prove in un browser senza scheda grafica)
  const debugAt = import.meta.env.DEV ? Number(params.get('at') ?? NaN) : NaN;
  const debug = !Number.isNaN(debugAt);
  const lite = import.meta.env.DEV && params.has('lite');
  const skipIntro = !debug && (reduce || played);
  const mobile = window.innerWidth < 700;
  const { header } = data;
  const count = header.count;
  const drawn = lite ? 12000 : mobile ? Math.round(count * flower.mobileShare) : count;

  const bones = new THREE.DataTexture(data.bones, header.bones * 3, header.frames, THREE.RGBAFormat, THREE.FloatType);
  bones.needsUpdate = true;
  const bud = flower.warp ? warpedBud(data, flower.warp) : { center: header.budCenter, radius: header.budRadius };

  const uniforms = {
    uBones: { value: bones },
    uFrame: { value: 0 },
    uFrames: { value: header.frames },
    uPosMin: { value: new THREE.Vector3().fromArray(header.posMin) },
    uPosSize: { value: new THREE.Vector3().fromArray(header.posSize) },
    uForm: { value: 0 },
    uReveal: { value: 0 },
    uSkyReveal: { value: 0 },
    uTime: { value: 0 },
    uScale: { value: 1 },
    uPixel: { value: 1 },
    uFocus: { value: 5 },
    uAperture: { value: 2.2 },
    uLight: { value: new THREE.Vector3() },
    uEye: { value: new THREE.Vector3() },
    // Luce di ogni punto: con meno punti (telefoni) ognuno brilla di più
    uGain: { value: 1.15 * Math.min(1.6, Math.sqrt(180000 / drawn)) },
    uBias: { value: 0.04 },
    uGalaxyCenter: { value: new THREE.Vector3().fromArray(bud.center) },
    uGalaxyBasis: { value: new THREE.Matrix3() },
    uGalaxySize: { value: bud.radius * GALAXY.size },
    uPartGain: { value: Array.from({ length: 8 }, (_, i) => flower.partGain[i] ?? 1) },
    uFadeY: { value: new THREE.Vector2(-3.6, -2.2) },
    uPollen: { value: 0 },
    uWarp: { value: flower.warp ? 1 : 0 },
    uWarpA: { value: new THREE.Vector4(...(flower.warp ? [...flower.warp.axis, flower.warp.base, flower.warp.radius] : [0, 0, 0, 1])) },
    uWarpB: { value: new THREE.Vector4(...(flower.warp ? [flower.warp.lift, flower.warp.twist, flower.warp.taper, 0] : [0, 0, 0, 1])) },
    uGrain: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uZones: { value: Array.from({ length: ZONES }, () => new THREE.Vector4()) },
    uZoneDepth: { value: new Array(ZONES).fill(0) },
    uPulseTime: { value: [-1, -1, -1] },
    uPulseColor: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    uTintFrom: { value: new THREE.Vector4(1, 1, 1, 0) },
    uTintTo: { value: new THREE.Vector4(1, 1, 1, 0) },
    uTintFront: { value: 10 },
    uPetals: { value: flower.petals },
    uGlow: { value: 0 },
  };
  // Solo in sviluppo, per controllare dal browser: window.__flower.at sposta l'arrivo a quel secondo
  if (debug) window.__flower = { uniforms, at: debugAt };

  const disposables = [bones];
  const keep = x => (disposables.push(x), x);
  const noRaycast = () => null; // niente clic sui punti: sono tanti, e i clic sono della cartella
  const pointsOf = (geometry, material, order = 0) => {
    const p = new THREE.Points(geometry, material);
    p.frustumCulled = false;
    p.renderOrder = order;
    p.raycast = noRaycast;
    return p;
  };
  const additive = vertexShader =>
    keep(new THREE.ShaderMaterial({ vertexShader, fragmentShader: FLOWER_FRAG, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  const group = new THREE.Group();

  // Cielo: le nebulose (dietro tutto) e le stelle
  const nebula = keep(createNebula(lookDirection(flower.open), uniforms, mobile));
  group.add(nebula.mesh);
  group.add(pointsOf(keep(makeSky(lookDirection(flower.open))), additive(SKY_VERT)));

  // Fiore: i punti e, prima, la loro passata di profondità
  const geometry = keep(new THREE.BufferGeometry());
  geometry.setAttribute('position', new THREE.BufferAttribute(data.position, 3, true));
  geometry.setAttribute('aNormal', new THREE.BufferAttribute(data.normal, 4, true));
  geometry.setAttribute('aSkin', new THREE.BufferAttribute(data.skin, 4, false));
  geometry.setAttribute('aRnd', new THREE.BufferAttribute(randoms(count, 20261201), 4));
  geometry.setAttribute('aGal', new THREE.BufferAttribute(galaxyPlaces(data.skin, count), 2));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
  geometry.setDrawRange(0, drawn);
  group.add(pointsOf(geometry, additive(FLOWER_VERT), 1));
  // (la passata di profondità va prima di tutto, anche della cartella: così i petali la coprono)
  group.add(pointsOf(geometry, keep(new THREE.ShaderMaterial({ vertexShader: DEPTH_VERT, fragmentShader: DEPTH_FRAG, uniforms, colorWrite: false })), -1));

  // Polline (l'ibisco): copie di punti a caso delle antere, che il loro shader fa salire
  if (flower.pollen && header.pollenPart >= 0) {
    const all = [];
    for (let i = 0; i < drawn; i++) if (data.normal[i * 4 + 3] === header.pollenPart) all.push(i);
    const k = Math.min(all.length * 3, mobile ? 2500 : 6000);
    const pick = seeded(3);
    const pos = new Uint16Array(k * 3);
    const nrm = new Int8Array(k * 4);
    const skin = new Uint8Array(k * 4);
    for (let j = 0; j < k; j++) {
      const i = all[Math.floor(pick() * all.length)];
      pos.set(data.position.subarray(i * 3, i * 3 + 3), j * 3);
      nrm.set(data.normal.subarray(i * 4, i * 4 + 4), j * 4);
      skin.set(data.skin.subarray(i * 4, i * 4 + 4), j * 4);
    }
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3, true));
    g.setAttribute('aNormal', new THREE.BufferAttribute(nrm, 4, true));
    g.setAttribute('aSkin', new THREE.BufferAttribute(skin, 4, false));
    g.setAttribute('aRnd', new THREE.BufferAttribute(randoms(k, 5), 4));
    group.add(pointsOf(g, keep(new THREE.ShaderMaterial({ vertexShader: FLOWER_VERT, fragmentShader: FLOWER_FRAG, uniforms, defines: { POLLEN: '' }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), 2));
  }

  // Telecamera: target, lato (az), altezza (el) e distanza, per la galassia, il bocciolo e il
  // fiore aperto. Sugli schermi stretti si allontana, così il fiore aperto ci sta in largo
  const views = [
    { ...flower.bud, dist: flower.bud.dist * GALAXY.far, target: bud.center },
    { ...flower.bud, target: bud.center },
    { ...flower.open, target: flower.open.target },
  ];
  const keys = ['az', 'el', 'dist'];
  const view = { target: new THREE.Vector3(), az: 0, el: 0, dist: 1 };
  let farther = 1;
  // c: 0 galassia, 0.5 bocciolo, 1 fiore aperto, su una curva che non si ferma nel mezzo
  function viewAt(c) {
    const seg = c < 0.5 ? 0 : 1;
    const t = Math.min(1, (c - seg * 0.5) * 2);
    const a = views[Math.max(0, seg - 1)];
    const b = views[seg];
    const cc = views[seg + 1];
    const d = views[Math.min(2, seg + 2)];
    for (const k of keys) view[k] = spline(a[k], b[k], cc[k], d[k], t);
    view.target.set(...[0, 1, 2].map(i => spline(a.target[i], b.target[i], cc.target[i], d.target[i], t)));
    view.dist *= farther;
  }
  function placeCamera(camera, sway) {
    const az = view.az + sway + orbit.az;
    const el = view.el + orbit.el;
    const { dist, target } = view;
    camera.position.set(target.x + Math.sin(az) * Math.cos(el) * dist, target.y + Math.sin(el) * dist, target.z + Math.cos(az) * Math.cos(el) * dist);
    camera.lookAt(target);
  }

  // La galassia sta su un piano inclinato verso la telecamera, e un po' ruotato, così i bracci
  // non sono dritti
  {
    const v = views[0];
    const c = new THREE.Vector3(...v.target);
    const toCam = new THREE.Vector3(Math.sin(v.az) * Math.cos(v.el), Math.sin(v.el), Math.cos(v.az) * Math.cos(v.el));
    const up = new THREE.Vector3(0, 1, 0);
    const upPerp = up.clone().sub(toCam.clone().multiplyScalar(up.dot(toCam))).normalize();
    const normal = toCam.clone().multiplyScalar(Math.cos(0.95)).add(upPerp.multiplyScalar(Math.sin(0.95))).normalize();
    const x = new THREE.Vector3().crossVectors(normal, toCam).normalize().applyAxisAngle(normal, 0.6);
    const z = new THREE.Vector3().crossVectors(x, normal).normalize();
    uniforms.uGalaxyBasis.value.set(x.x, normal.x, z.x, x.y, normal.y, z.y, x.z, normal.z, z.z);
    uniforms.uGalaxyCenter.value.copy(c);
  }

  let clock = 0;
  let time = 0;
  let opened = false;
  let openedAt = 0;
  let light = 0;
  let tintAt = -Infinity;
  const waves = [null, null, null];
  let lastPulse;
  let lastEdge;
  let width = 0;
  let height = 0;

  // La telecamera girata dal puntatore attorno al fiore (az, el: di quanto; to: dove va; v:
  // velocità con cui continua a girare dopo averla lasciata). Solo a fiore aperto, e non quando
  // si trascina un progetto (grabbing: ref)
  const orbit = { az: 0, el: 0, toAz: 0, toEl: 0, v: 0, down: null, moving: false };
  function listen(dom, grabbing) {
    const down = e => {
      if (!opened || (e.pointerType === 'mouse' && e.button !== 0)) return;
      orbit.down = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now() };
      orbit.v = 0;
    };
    const move = e => {
      const d = orbit.down;
      if (!d || e.pointerId !== d.id) return;
      if (grabbing?.current) {
        orbit.down = null;
        return;
      }
      if (!orbit.moving && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
      if (!orbit.moving) {
        orbit.moving = true;
        document.body.style.cursor = 'grabbing';
      }
      const k = ORBIT.speed / Math.max(height, 1);
      const now = performance.now();
      const daz = -(e.clientX - d.x) * k;
      orbit.toAz += daz;
      orbit.toEl = THREE.MathUtils.clamp(orbit.toEl + (e.clientY - d.y) * k, ORBIT.el[0] - flower.open.el, ORBIT.el[1] - flower.open.el);
      orbit.v = lerp(orbit.v, daz / Math.max(0.008, (now - d.t) / 1000), 0.5);
      Object.assign(d, { x: e.clientX, y: e.clientY, t: now });
    };
    const up = e => {
      const d = orbit.down;
      if (!d || e.pointerId !== d.id) return;
      // Lasciata ferma, resta ferma; lasciata in corsa, continua un po'
      if (performance.now() - d.t > 80) orbit.v = 0;
      orbit.down = null;
      if (orbit.moving) document.body.style.cursor = '';
      orbit.moving = false;
    };
    dom.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      dom.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }

  // L'orbita attorno al fiore, dove girano i progetti: ferma nel mondo, orizzontale rispetto
  // alla telecamera sul fiore aperto ma inclinata di ring.tilt
  // (gradi: col retro più in basso sembra più piatto e ci sta meglio sullo schermo), e in
  // profondità lungo ring.depth volte il raggio, così quello davanti non diventa troppo grande.
  // Sugli schermi stretti (i telefoni in verticale) è più stretta, ma profonda quasi il doppio
  // e inclinata verso di noi, così sullo schermo si allunga in verticale: c'è poco spazio di
  // lato e tanto in alto e in basso
  function placeRing(ring, visibleHalf) {
    const narrow = smoothstep(1.1, 0.6, width / height);
    const az = flower.open.az;
    const tilt = THREE.MathUtils.degToRad(lerp(flower.ring.tilt ?? 0, 30, narrow));
    const deep = lerp(flower.ring.depth ?? 1, 1.9, narrow);
    ring.center.fromArray(flower.ring.center);
    ring.right.set(Math.cos(az), 0, -Math.sin(az));
    ring.depth.set(-Math.sin(az) * Math.cos(tilt), Math.sin(tilt), -Math.cos(az) * Math.cos(tilt)).multiplyScalar(deep);
    ring.radius = Math.min(flower.ring.radius, visibleHalf * lerp(0.82, 0.6, narrow));
    return narrow;
  }

  function resize(camera, w, h) {
    width = w;
    height = h;
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    farther = Math.max(1, 1.15 / (half * (w / h) * flower.open.dist));
    camera.setViewOffset(w, h, 0, -h * COMPOSE, w, h);
    camera.updateProjectionMatrix();
  }

  function update({ camera, size, gl }, delta, { place, glow, zones, pulse, edge, onOpen }) {
    const dt = Math.min(delta, 0.05);
    if (camera.fov !== 34) {
      camera.fov = 34;
      camera.near = 0.05;
      camera.far = 120;
    }
    if (size.width !== width || size.height !== height) resize(camera, size.width, size.height);
    nebula.bake(gl);
    const dpr = gl.getPixelRatio();
    uniforms.uScale.value = (height * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    uniforms.uPixel.value = dpr;
    uniforms.uRes.value.set(width, height);

    time += reduce ? 0 : dt;
    clock = debug ? window.__flower.at : clock + dt;
    const at = skipIntro ? 99 : clock;
    const reveal = skipIntro ? (reduce ? 1 : smoothstep(0, T.settle, clock)) : smoothstep(0, T.reveal, clock);
    const form = smoothstep(T.form[0], T.form[1], at);
    // L'apertura parte già in movimento (non da ferma) e si posa piano alla fine
    const x = Math.min(1, Math.max(0, (at - T.bloom[0]) / (T.bloom[1] - T.bloom[0])));
    const bloom = 1 - (1 - x) ** 2.2;
    if (at >= T.bloom[1] && !opened) {
      opened = true;
      openedAt = time;
      if (!debug) played = true;
      onOpen?.();
    }
    uniforms.uReveal.value = reveal;
    uniforms.uSkyReveal.value = skipIntro ? reveal : smoothstep(0, T.reveal * 1.5, clock);
    uniforms.uForm.value = form;
    uniforms.uTime.value = time;
    uniforms.uFrame.value = bloom * (header.frames - 1);
    uniforms.uWarpB.value.w = bloom;
    uniforms.uPollen.value = smoothstep(0.7, 1, bloom);
    uniforms.uGrain.value = opened && !reduce ? (flower.grain ?? 0) * smoothstep(0, 3, time - openedAt) : 0;

    // Telecamera: dalla galassia al bocciolo al fiore aperto in un'unica curva; poi la gira il
    // puntatore (e lasciata in corsa continua un po', rallentando)
    viewAt(smoothstep(0, T.camera, at));
    if (!orbit.down && orbit.v !== 0) {
      orbit.toAz += orbit.v * dt;
      orbit.v *= Math.exp(-ORBIT.coast * dt);
      if (Math.abs(orbit.v) < 0.002) orbit.v = 0;
    }
    orbit.az = reduce ? orbit.toAz : THREE.MathUtils.damp(orbit.az, orbit.toAz, 14, dt);
    orbit.el = reduce ? orbit.toEl : THREE.MathUtils.damp(orbit.el, orbit.toEl, 14, dt);
    placeCamera(camera, reduce ? 0 : 0.015 * Math.sin(time * 0.15) * bloom);
    const focus = camera.position.distanceTo(view.target);
    uniforms.uFocus.value = focus;
    // La galassia è nitida come in una foto del cielo; il fiore ha la sua profondità di campo
    uniforms.uAperture.value = lerp(0.6, 2.2, form);
    uniforms.uEye.value.copy(camera.position);
    uniforms.uLight.value.copy(LIGHT).applyQuaternion(camera.quaternion);

    // La cartella: sopra il cuore del fiore, rivolta verso di noi. Mentre il fiore si apre si
    // compone, col tempo e non con i petali (che si aprono quasi tutti subito): dal fondo del
    // bocciolo sale un vortice di punti che vanno sulla sua faccia (gather) e dietro di loro,
    // dal basso, lei diventa solida (solid); quando il fiore si posa compare la scritta (reveal).
    // L'orbita attorno al fiore si stringe sugli schermi stretti
    const p = place.current;
    const { from, to, size: folderSize } = flower.folder;
    p.position.set(...to);
    p.heart.set(...from);
    p.quaternion.copy(camera.quaternion);
    p.scale = (folderSize / 0.7) * (mobile ? 1.4 : 1);
    p.shown = bloom > 0 && form > 0.97;
    p.gather = ramp(FOLDER.gather, x);
    p.solid = ramp(FOLDER.solid, x);
    p.reveal = smoothstep(...FOLDER.reveal, x);
    p.interactive = opened;
    const visibleHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * focus * (width / height);
    p.narrow = placeRing(p.ring, visibleHalf);

    // Luce del cuore quando la cartella è aperta
    const target = glow?.current ?? 0;
    light += reduce ? target - light : (target - light) * Math.min(1, dt * 3);
    uniforms.uGlow.value = light;
    // Onde: una nuova quando la cartella la chiede, nel posto libero o in quello della più vecchia
    if (lastPulse === undefined) lastPulse = pulse?.current ?? null;
    if (pulse?.current && pulse.current !== lastPulse) {
      lastPulse = pulse.current;
      if (!reduce) {
        let s = waves.indexOf(null);
        if (s < 0) s = waves.reduce((oldest, w, i) => (w.at < waves[oldest].at ? i : oldest), 0);
        waves[s] = { at: time, color: new THREE.Color(lastPulse.color) };
      }
    }
    waves.forEach((w, i) => {
      if (w && time - w.at > PULSE_LIFE) waves[i] = null;
      uniforms.uPulseTime.value[i] = waves[i] ? time - waves[i].at : -1;
      if (waves[i]) uniforms.uPulseColor.value[i].copy(waves[i].color);
    });
    // Colore dei petali: quello della cartella aperta, che arriva dal centro con l'onda
    if (lastEdge === undefined) lastEdge = edge?.current ?? null;
    if ((edge?.current ?? null) !== lastEdge) {
      lastEdge = edge.current;
      uniforms.uTintFrom.value.copy(uniforms.uTintTo.value);
      if (lastEdge?.color) {
        const c = new THREE.Color(lastEdge.color);
        uniforms.uTintTo.value.set(c.r, c.g, c.b, TINT);
      } else {
        uniforms.uTintTo.value.w = 0;
      }
      tintAt = reduce ? -Infinity : time;
    }
    uniforms.uTintFront.value = Math.min((time - tintAt) * TINT_SPEED, 10);

    // Zone attorno alle cartelle e alle loro scritte (le manda la cartella, in px CSS dall'alto)
    const zs = uniforms.uZones.value;
    zs.forEach(z => z.set(0, 0, 0, 0));
    (zones?.current ?? []).slice(0, ZONES).forEach((z, i) => {
      if (!z) return;
      zs[i].set(z[0], height - z[1], z[2], z[3]);
      uniforms.uZoneDepth.value[i] = z[4] ?? 0;
    });
  }

  return {
    group,
    update,
    listen,
    dispose: () => disposables.forEach(x => x.dispose()),
  };
}

// flower: la configurazione (src/data/flowers.js) · place: ref con createPlace() (place.js), che la
// cartella legge · glow, zones, pulse, edge, grabbing: ref scritti dalla cartella (luce quando è
// aperta, zone sgombre, onde di luce, colore dei petali, se si sta trascinando un progetto)
// · onOpen: a fiore aperto
function FlowerWorld({ flower, place, glow, zones, pulse, edge, grabbing, onOpen }) {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    loadFlower(flower.file).then(
      d => alive && setData(d),
      error => console.error(error),
    );
    return () => {
      alive = false;
    };
  }, [flower.file]);
  const world = useMemo(() => (data ? createWorld(data, flower) : null), [data, flower]);
  useEffect(() => () => world?.dispose(), [world]);
  const dom = useThree(s => s.gl.domElement);
  useEffect(() => world?.listen(dom, grabbing), [world, dom, grabbing]);
  useFrame((state, delta) => world?.update(state, delta, { place, glow, zones, pulse, edge, onOpen }));
  return world ? <primitive object={world.group} /> : null;
}

export default FlowerWorld;
