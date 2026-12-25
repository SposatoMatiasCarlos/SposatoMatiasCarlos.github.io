import { useEffect, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { density, keepPace, pace } from '../pace.js';
import { warmUp } from '../warmUp.js';
import { blooming, CORE, FORMING, spin } from './arrival.js';
import { GRAINS, loadFlower, loadGalaxy, loadSky } from './flowerData.js';
import { createDisc, createGrains, createPetals, createPose, flowerUniforms, WAVES } from './flowerParts.js';
import { createSkyLight, LIGHTS } from './light.js';
import { createSky } from './sky.js';
import { createView, direction, FOV } from './view.js';

// Il fiore nello spazio, dentro la scena 3D della Home (stessa telecamera e stessa profondità
// della cartella: i petali davanti la coprono, e lei copre quelli dietro).
// Arrivati i dati, tutto in un unico movimento senza pause: una galassia gira e si avvolge in un
// bocciolo, che si apre; intanto la telecamera scorre dalla galassia al bocciolo al fiore aperto, e
// dal cuore del fiore esce la cartella. Poi il fiore sta fermo: respirano appena i suoi grani di luce,
// e la luce gli gira piano attorno.
// Ricaricando la pagina l'arrivo si rivede; tornando alla Home da un progetto no (played).

// Tempi dell'arrivo, in secondi. Si accavallano: niente pause. form, bloom e GALAXY.turn sono
// dell'ibisco: la rosa ha i suoi, in arrival.js
const T = {
  font: 1.5, // al massimo così si aspettano, per partire, le scritte della cartella
  reveal: 0.9, // la galassia compare
  form: [0.5, 3.2], // le stelle compongono il fiore
  bloom: 2.5, // i petali cominciano ad aprirsi, dai più esterni (vedi OPENING in flowerParts.js)
  nebula: [2.2, 5.6], // e dietro si accende la nebulosa, che davanti alla galassia disturberebbe
  gather: [3.0, 4.9], // dal cuore salgono i punti della cartella
  solid: [4.2, 5.3], // e dietro di loro lei diventa solida
  open: 5.4, // da qui si può aprire la cartella e girare attorno al fiore
  label: [5.2, 5.8], // la scritta della cartella
  camera: 6,
  // Senza arrivo, tornando alla Home da un progetto: in quanto compare la scena, e in quanto si
  // compone la cartella
  settle: 0.9,
  back: 1.3,
};
const GALAXY = { size: 3, turn: 0.1 }; // raggio, in raggi del bocciolo; quanto gira (radianti al secondo)
// Se la scheda grafica non ce la fa si disegnano meno pixel (vedi pace.js) e, un po' alla volta, meno grani
// (grains: che parte di loro). Lo si guarda fino al secondo watch: poi il fiore è fermo, e si vedrebbe
const PACE = { watch: 8, grains: 0.6 };
const LOWER = 0.07; // sui telefoni, di quanto si abbassa il fiore quando sopra la cartella salgono i progetti (altezze)
const TINT = { amount: 0.62, speed: 1.25 }; // quanto i petali prendono il colore della cartella, e quanto in fretta (raggi del fiore al secondo)
const WAVE_LIFE = 1.2; // secondi di un'onda di luce
// La cartella sui petali attorno: la sua luce viola, e la sua ombra (quanto è scura)
const GLOW = { closed: 0.06, open: 0.11 };
const SHADE = 0.8;
// Come si muove la luce: quanto segue la telecamera girata attorno al fiore, quanto il puntatore, e
// quanto va e viene da sola (radianti)
const LIGHT = { orbit: 0.55, pointer: 0.3, drift: 0.16 };

let played = false; // l'arrivo si è già visto, da quando è stata caricata la pagina

const { clamp, damp, lerp } = THREE.MathUtils;
const ramp = ([a, b], x) => clamp((x - a) / (b - a), 0, 1);
const smooth = (range, x) => {
  const t = ramp(range, x);
  return t * t * (3 - 2 * t);
};

// Centro e raggio del bocciolo, dai suoi petali
function budOf({ header, rest, part, bone, matrices }, petals) {
  const { min, size } = header.boxes.rest;
  const at = i => {
    const p = [0, 1, 2].map(k => min[k] + (size[k] * rest[i * 4 + k]) / 65535);
    if (header.rig === 'petals') return new THREE.Vector3(...p);
    // Mosso da ossa (l'ibisco): il bocciolo è il loro primo fotogramma, tre righe di 4 per osso
    const moved = (b, r) => p.reduce((sum, x, k) => sum + x * matrices[(b * 3 + r) * 4 + k], matrices[(b * 3 + r) * 4 + 3]);
    return new THREE.Vector3(...[0, 1, 2].map(r => lerp(moved(bone[i * 4 + 1], r), moved(bone[i * 4], r), bone[i * 4 + 2] / 255)));
  };
  const points = [];
  for (let i = 0; i < header.vertices; i += 7) if (part[i] < petals) points.push(at(i));
  const center = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
  const reach = points.map(p => p.distanceTo(center)).sort((a, b) => a - b);
  return { center: center.toArray(), radius: reach[Math.floor(reach.length * 0.95)] };
}

function createWorld(data, dust, pictures, flower, gl) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hover = window.matchMedia('(hover: hover)').matches;
  // Solo in sviluppo, per le prove dal browser: ?at=3 ferma l'arrivo al terzo secondo, e
  // window.__flower.at lo sposta
  const at = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('at') : null;
  const debug = import.meta.env.DEV ? (window.__flower = { at: at === null ? null : Number(at) }) : null;
  const frozen = at !== null;
  const skip = !frozen && (still || played);

  const bud = budOf(data, flower.petals);
  if (debug) debug.bud = bud;
  // La rosa ha petali con una cerniera, tutte alla stessa altezza circa: attorno a lì, sull'asse, la
  // galassia gira e si chiude (vedi arrival.js)
  const { hinges } = data.header;
  const pivot = hinges ? [0, hinges.reduce((sum, h) => sum + h[1], 0) / hinges.length, 0] : bud.center;
  const { galaxy, bud: closed, open } = flower.views;
  const view = createView([{ target: pivot, ...galaxy }, { target: bud.center, ...closed }, open], still);
  const light = createSkyLight(data.header.lightScale);
  const lights = Object.values(LIGHTS).map(l => ({ ...l, direction: new THREE.Vector3() }));

  const u = {
    ...flowerUniforms(data, flower.petals),
    uClock: { value: 0 },
    uForm: { value: 0 },
    uBloom: { value: -1 },
    uCore: { value: new THREE.Vector3() },
    uReveal: { value: 0 },
    uTime: { value: 0 },
    uSkyOpen: { value: light.open },
    uSkyBud: { value: light.bud },
    uHeart: { value: new THREE.Vector3() },
    uShade: { value: new THREE.Vector4() },
    uAway: { value: new THREE.Vector3() },
    uSheen: { value: new THREE.Color(0.34, 0.27, 0.62) },
    uVeins: { value: flower.veins },
    uEye: { value: new THREE.Vector4(...(flower.eye ?? [1, 1, 1, 0])) },
    uTintFrom: { value: new THREE.Vector4(1, 1, 1, 0) },
    uTintTo: { value: new THREE.Vector4(1, 1, 1, 0) },
    uTintFront: { value: 10 },
    uWave: { value: Array.from({ length: WAVES }, () => new THREE.Vector4(0, 0, 0, -1)) },
    uFadeY: { value: new THREE.Vector2(-3.4, -1.9) },
    uScale: { value: 1 },
    uPixel: { value: 1 },
    uFocus: { value: 5 },
    uAperture: { value: 0 },
    uGain: { value: 1 },
    uGrain: { value: 0 },
    uGalaxyCenter: { value: new THREE.Vector3(...pivot) },
    uGalaxySize: { value: bud.radius * GALAXY.size },
    uGalaxyTurn: { value: 0 },
    uBreathFrom: { value: new THREE.Vector3() },
    uBreathTo: { value: new THREE.Vector3(0, 0, -1) },
    uBreath: { value: 0 },
  };
  if (debug) debug.uniforms = u;

  const sky = createSky(direction(open.az, open.el).negate(), pictures.sky);
  const pose = createPose(data, u, gl);
  const petals = createPetals(data, u);
  const grains = createGrains(data, dust, u);
  const disc = skip ? null : createDisc(data, dust, u, pictures.galaxy); // la luce della galassia
  const group = new THREE.Group();
  group.add(sky.group, petals.object, grains.object);
  if (disc) group.add(disc.object);

  let warm = false; // la scheda grafica è pronta: la scena può comparire
  group.visible = false;
  const prepare = async (scene, camera, written) => {
    const enough = new Promise(resolve => setTimeout(resolve, T.font * 1000));
    await warmUp(gl, scene, camera, pose, Promise.race([written, enough]));
    warm = group.visible = true;
  };
  let preparing = null;

  let clock = 0; // secondi dall'inizio dell'arrivo
  let time = 0; // secondi, per quello che si muove sempre
  let openedAt = Infinity;
  let width = 0;
  let height = 0;
  let glow = 0;
  let lower = 0;
  let folderOpen = null;
  let tintAt = -Infinity;
  let waves = [];
  let breath = 0;
  let crowd = null; // che parte dei grani si disegna
  const lean = new THREE.Vector2();
  const last = new THREE.Vector2();
  const color = new THREE.Color();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const basis = new THREE.Matrix4();

  // Le luci: attorno al fiore, un po' con la telecamera, un po' col puntatore, un po' da sole
  function placeLights(pointer, dt) {
    const free = pointer && !still ? 1 : 0;
    lean.x = damp(lean.x, (pointer?.x ?? 0) * free, 1.8, dt);
    lean.y = damp(lean.y, (pointer?.y ?? 0) * free, 1.8, dt);
    const az = open.az + view.orbit.az * LIGHT.orbit + lean.x * LIGHT.pointer + LIGHT.drift * Math.sin(time * 0.23);
    const el = open.el + lean.y * LIGHT.pointer * 0.6 + LIGHT.drift * 0.5 * Math.sin(time * 0.17 + 1);
    direction(az, el, toward);
    right.set(Math.cos(az), 0, -Math.sin(az));
    up.crossVectors(toward, right);
    basis.makeBasis(right, up, toward);
    for (const l of lights) l.direction.copy(l.from).applyMatrix4(basis);
    light.set(lights, hinges ? spin(u.uClock.value - 0.15) : 0);
  }

  // L'orbita dove girano i progetti. Se c'è spazio di lato gira attorno al fiore: ferma nel mondo,
  // orizzontale ma col retro più in basso di ring.tilt (gradi: così sembra più piatta e ci sta meglio
  // sullo schermo). Sugli schermi stretti finirebbe dentro i petali: allora sta in piedi davanti al
  // fiore, rivolta verso di noi, stretta e alta come lo schermo. O, se sopra la cartella c'è solo
  // cielo (folder.fan), i progetti salgono lì a ventaglio
  function placeRing(place, camera) {
    const { ring } = place;
    place.narrow = width / height < 1.15 ? 1 : 0;
    place.fan = place.narrow === 1 && Boolean(flower.folder.fan);
    if (place.narrow) {
      camera.matrixWorld.extractBasis(right, up, toward);
      ring.center.copy(view.target).addScaledVector(toward, 1.25).addScaledVector(up, 0.12);
      const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * camera.position.distanceTo(ring.center);
      ring.radius = Math.min(1.2, (half * width) / height - 0.36);
      ring.right.copy(right);
      ring.depth.copy(up).multiplyScalar(Math.min(1.5, half * 0.66) / ring.radius).addScaledVector(toward, -0.4);
    } else {
      const tilt = THREE.MathUtils.degToRad(flower.ring.tilt);
      ring.center.fromArray(flower.ring.center);
      ring.radius = flower.ring.radius;
      ring.right.set(Math.cos(open.az), 0, -Math.sin(open.az));
      direction(open.az, 0, ring.depth).multiplyScalar(-Math.cos(tilt)).setY(Math.sin(tilt));
    }
  }

  // Colore dei petali e onda di luce, quando la cartella si apre e si chiude
  function followFolder(place, dt) {
    glow = still ? Number(Boolean(place.open)) : damp(glow, place.open ? 1 : 0, 3, dt);
    color.set(place.open ?? folderOpen ?? '#7c4dff').multiplyScalar(lerp(GLOW.closed, GLOW.open, glow) * smooth([0, 1], place.solid) * data.header.heartScale);
    u.uHeart.value.set(color.r, color.g, color.b);
    // L'ombra sta sotto di lei, attorno alla sua scritta
    const { x, y, z } = place.position;
    u.uShade.value.set(x, y - 0.42 * place.scale, z, SHADE * smooth([0, 1], place.solid));
    if (place.open !== folderOpen) {
      u.uTintFrom.value.copy(u.uTintTo.value);
      if (place.open) {
        color.set(place.open);
        u.uTintTo.value.set(color.r, color.g, color.b, TINT.amount);
        if (!still) waves = [{ at: time, color: color.clone() }, ...waves].slice(0, WAVES);
      } else {
        u.uTintTo.value.w = 0;
      }
      tintAt = still ? -Infinity : time;
      folderOpen = place.open;
    }
    u.uTintFront.value = Math.min((time - tintAt) * TINT.speed, 10);
    u.uWave.value.forEach((v, i) => {
      const w = waves[i];
      if (w && time - w.at < WAVE_LIFE) v.set(w.color.r, w.color.g, w.color.b, time - w.at);
      else v.w = -1;
    });
  }

  function update({ camera, size, scene, pointer: mouse }, delta, place) {
    preparing ??= prepare(scene, camera, place.ready).catch(error => console.error(error));
    if (!warm) return;
    if (!frozen && clock < PACE.watch) keepPace(delta);
    const dt = Math.min(delta, 0.05);
    if (size.width !== width || size.height !== height) {
      ({ width, height } = size);
      view.resize(camera, width, height);
    }
    const pointer = hover ? mouse : null;
    const pixel = density(gl);
    u.uScale.value = (height * pixel) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)));
    u.uPixel.value = pixel;
    const share = pace.share < 1 ? PACE.grains : 1;
    crowd = damp(crowd ?? share, share, 3, dt);
    grains.show(crowd);
    u.uGain.value = Math.min(1.5, Math.sqrt(GRAINS.wide / (dust.count * crowd))); // meno sono, più brillano

    time += still ? 0 : dt;
    clock = frozen ? debug.at : clock + dt;
    const t = skip ? 99 : clock;
    // La stessa ora, per la cartella
    const folder = skip && !still ? lerp(T.gather[0], T.label[1], clock / T.back) : t - (flower.folder.late ?? 0);
    const opened = folder >= T.open;
    if (opened && openedAt === Infinity) {
      openedAt = time;
      played ||= !frozen;
    }
    const reveal = skip ? (still ? 1 : smooth([0, T.settle], clock)) : smooth([0, T.reveal], clock);
    const form = ramp(T.form, t);
    u.uReveal.value = reveal;
    u.uClock.value = t;
    u.uForm.value = 1.1 * form * (0.25 + 0.75 * smooth([0, 0.5], form));
    u.uBloom.value = hinges ? blooming(t) : t - T.bloom;
    const core = CORE.light * smooth(CORE.on, t) * (1 - smooth(CORE.off, t));
    u.uCore.value.set(core, core * 0.95, core * 0.9);
    u.uTime.value = time;
    u.uGalaxyTurn.value = GALAXY.turn * Math.min(clock, 8);
    u.uGrain.value = still ? 0 : smooth([0, 3], time - openedAt);

    const down = place.fan && place.open ? LOWER : 0;
    lower = still ? down : damp(lower, down, 5, dt);
    view.lower(camera, lower);
    view.update(camera, smooth([0, T.camera], t), opened ? pointer : null, dt);
    const focus = camera.position.distanceTo(view.target);
    u.uFocus.value = focus;
    // La galassia è nitida come in una foto del cielo; il fiore ha la sua profondità di campo
    u.uAperture.value = lerp(0.5, 1.6, form);
    placeLights(pointer, dt);

    // Il puntatore: dove passa, i grani si sollevano
    if (pointer) {
      const speed = last.distanceTo(pointer) / Math.max(dt, 0.004);
      last.copy(pointer);
      breath = damp(breath, opened && !still && !view.orbit.moving ? Math.min(1, speed * 0.9) : 0, speed > 0.2 ? 7 : 1.6, dt);
      u.uBreath.value = breath;
      u.uBreathFrom.value.copy(camera.position);
      u.uBreathTo.value.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
    }

    // La cartella, sopra il cuore del fiore e rivolta verso di noi
    // (sugli schermi stretti è più grande, e sta un po' più in alto)
    place.position.set(...flower.folder.to);
    place.position.y += 0.06 * place.narrow;
    place.heart.set(...flower.folder.from);
    place.quaternion.copy(camera.quaternion);
    place.shown = folder > T.gather[0];
    place.gather = ramp(T.gather, folder);
    place.solid = ramp(T.solid, folder);
    place.reveal = smooth(T.label, folder);
    place.interactive = opened;
    camera.getWorldDirection(u.uAway.value);
    placeRing(place, camera);
    place.scale = (flower.folder.size / 0.7) * lerp(1, 1.4, place.narrow);
    followFolder(place, dt);

    if (debug) Object.assign(debug, { place, camera });
    if (disc) disc.object.visible = form < 1;
    grains.object.visible = reveal > 0;
    if (hinges) {
      grains.forming(t < FORMING[1]);
      petals.forming(t < FORMING[1]);
      petals.object.visible = t > FORMING[0];
    }
    pose.render();
    sky.update(reveal, reveal * lerp(0.12, 1, smooth(T.nebula, t)), pixel);
  }

  return {
    group,
    update,
    listen: (dom, place) => view.listen(dom, () => openedAt < Infinity, () => place.grabbing),
    dispose() {
      [sky, pose, petals, grains, disc].forEach(x => x?.dispose());
    },
  };
}

// flower: la configurazione (src/data/flowers.js) · place: ref con createPlace(), quello che il
// fiore e la cartella si dicono (place.js)
function FlowerWorld({ flower, place }) {
  const gl = useThree(s => s.gl);
  const [world, setWorld] = useState(null);
  useEffect(() => {
    let made = null;
    let alive = true;
    // (senza una delle immagini la scena si vede lo stesso)
    Promise.all([loadFlower(flower), loadSky().catch(() => null), loadGalaxy().catch(() => null)]).then(
      ([{ data, dust }, sky, galaxy]) => {
        if (!alive) return;
        made = createWorld(data, dust, { sky, galaxy }, flower, gl);
        setWorld(made);
      },
      error => console.error(error),
    );
    return () => {
      alive = false;
      setWorld(null);
      made?.dispose();
    };
  }, [flower, gl]);
  useEffect(() => world?.listen(gl.domElement, place.current), [world, gl, place]);
  useFrame((state, delta) => world?.update(state, delta, place.current));
  return world && <primitive object={world.group} />;
}

export default FlowerWorld;
