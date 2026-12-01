import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Text, useCursor } from '@react-three/drei';
import { Color, MathUtils, Matrix4, Mesh, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { orbitPoint } from '../flower/place.js';
import { FOLDER_FONT } from './font.js';
import { createGather, grainOf, grainShader } from './gather.js';
import { folderBack, pill, roundedRect } from './shapes.js';

// La cartella dei progetti nel cuore del fiore (versione 3D di "Folder Float",
// reactbits.dev/micro/folder-float): si apre e si chiude con un clic (o un tap), e aperta ne
// escono i progetti, che vanno a girare in tondo attorno al fiore, in un'orbita con la sua
// profondità (quelli in fondo sono più piccoli e un po' più scuri). Sotto il puntatore l'orbita
// rallenta fino a fermarsi. Un progetto si può prendere e trascinare nello spazio: lasciato,
// torna al suo posto con una piccola molla; un clic senza trascinare apre la sua scheda.
// Un clic in un punto vuoto o sulla cartella la richiude.
// Mentre il fiore si apre la cartella si compone da un vortice di punti che sale dal suo cuore
// (vedi gather.js e place.gather).
// Se nessuno la apre, dopo qualche secondo accenna ad aprirsi, una volta sola (vedi HINT).
// Da usare dentro <Scene>, con FlowerWorld (place).

// Misure in unità three.js: cartella piccola stile macOS, note a grandezza piena
const W = 0.7;
const H = 0.51;
const R = 0.05;
const TAB = 0.07;
const PILL_H = 0.3;
const FONT = 0.13;
const BACK_ANGLE = MathUtils.degToRad(-8);
const REST_ANGLE = MathUtils.degToRad(16);
const OPEN_ANGLE = MathUtils.degToRad(34);
const LABEL_Y = -0.12;
const LABEL_SIZE = 0.13;
const CENTER_Y = (H + TAB + LABEL_Y - LABEL_SIZE) / 2; // centro verticale di cartella + etichetta
const STAGGER = 0.07;
// Il vortice di punti da cui si compone: quanti punti (schermi larghi, stretti) e quanto è largo
// il cuore del fiore da cui partono (nel mondo)
const GATHER = { count: [2600, 1500], spread: 0.08 };

// L'orbita dei progetti: secondi per un giro, grandezza delle note sugli schermi larghi e su
// quelli stretti (rispetto a quella di partenza), quanto della prospettiva si vede (1: tutta; con meno quelle
// in fondo sono solo un po' più piccole), quanto sono più scure quelle in fondo, quanto si
// ingrandiscono prese, e la molla con cui tornano al loro posto
const ORBIT = { period: 56, size: [1.15, 0.85], perspective: 0.55, dim: 0.6, held: 1.12, spring: 110, damping: 9 };
const DRAG_FROM = 5; // px: da qui una pressione su una nota diventa un trascinamento

// Accenno ad aprirsi, perché si capisca che la cartella si apre (sul telefono non c'è il cursore
// che cambia): se resta chiusa per `at` secondi, contati solo mentre si vede, sale di `lift`,
// socchiude il fronte di `angle` e alza un po' il foglio, con una piccola molla; dopo `up`
// secondi torna giù. Una volta per visita: `hinted` vale anche tornando alla Home.
const HINT = { at: 4, up: 0.4, length: 1.6, lift: 0.06, angle: MathUtils.degToRad(10), paper: H * 0.08 };
let hinted = false;

// Colori della cartella (retro e fronte, che è anche il colore che prendono i petali del fiore
// mentre è aperta) e delle note sotto il puntatore (pillola e scritta). I materiali della
// cartella sono senza tone mapping, che spegnerebbe i colori
const PALETTE = { back: '#7c4dff', front: '#b39dff', hover: '#7c4dff', ink: '#ffffff' };
// Come si vedono retro e fronte, illuminati: il colore dei punti che compongono la cartella
const LIT = { back: '#7d56f5', front: '#9c89de' };

const COLORS = {
  paper: '#f5f5f5',
  item: '#f5f5f5',
  ink: '#111111',
  label: '#f5f5f5',
};

// Font delle scritte (vedi font.js), con i caratteri da preparare tutti insieme. Senza un font
// troika ne cercava uno su una CDN, con tre richieste in fila, e la cartella restava invisibile
// finché non arrivava. Ogni scritta sta anche in un suo Suspense: se il font tarda, la cartella
// si vede lo stesso
const TEXT = {
  font: FOLDER_FONT,
  characters: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 &/-.,',
};

// Per le note ancora dentro la cartella: invisibili, non devono nemmeno intercettare il mouse
const noRaycast = () => null;

// Larghezza stimata della pillola in base al testo
const pillWidth = title => 0.32 + title.length * FONT * 0.56;

// Molla smorzata: con poco smorzamento supera il bersaglio e rimbalza
function stepSpring(s, target, delta, damping) {
  const k = 180;
  const dt = Math.min(delta, 1 / 30) / 2;
  for (let n = 0; n < 2; n++) {
    s.v += (k * (target - s.x) - damping * s.v) * dt;
    s.x += s.v * dt;
  }
}

// Molla di una nota: va a 1 quando è il suo turno di uscire (out), a 0 quando è quello di
// rientrare. Esce in ordine, rientra in ordine inverso e più rapida; finché non è il suo turno
// continua a fare quello che faceva
function stepOut(s, out, index, count, st, now, delta, reduce) {
  const start = st.changedAt + (out ? index * STAGGER : (count - 1 - index) * STAGGER * 0.5);
  if (now > start) s.goal = out ? 1 : 0;
  const goal = s.goal ?? 0;
  if (reduce) {
    s.x = goal;
    s.v = 0;
  } else {
    stepSpring(s, goal, delta, goal ? 19 : 27);
  }
  return goal;
}

// Tempo della cartella, in secondi: quello dell'orologio di R3F, che però riparte da zero quando
// la scena si ferma e riprende (dietro una scheda aperta, vedi HomeScene). Qui invece riprende da
// dove era, così le note e gli altri tempi restano com'erano. clock.elapsedTime non cambia
// durante un fotogramma: tutte le parti della cartella vedono lo stesso tempo
function folderTime(clock, time) {
  const raw = clock.elapsedTime;
  if (raw < time.raw) time.offset += time.raw - raw;
  time.raw = raw;
  return raw + time.offset;
}

// La zona attorno a un'ellisse del gruppo, centrata in (0, y) con semiassi hw e hh, in px CSS
// dall'alto, e la sua distanza dalla telecamera: il fiore la tiene sgombra (vedi outsideZones in
// src/three/flower/shaders.js). amount (0-1) la fa crescere insieme a quello che contiene
const probe = new Vector3();
function screenZone(group, y, hw, hh, z, amount, camera, size) {
  const toScreen = (lx, ly) => {
    probe.set(lx, ly, z);
    group.localToWorld(probe).project(camera);
    return [((probe.x + 1) / 2) * size.width, ((1 - probe.y) / 2) * size.height];
  };
  group.updateWorldMatrix(true, false);
  const [cx, cy] = toScreen(0, y);
  const [ex] = toScreen(hw, y);
  const [, ey] = toScreen(0, y + hh);
  probe.set(0, y, z);
  const depth = -group.localToWorld(probe).applyMatrix4(camera.matrixWorldInverse).z;
  return [cx, cy, Math.abs(ex - cx) * amount, Math.abs(cy - ey) * amount, depth];
}

const slot = new Vector3();
const spot = new Vector3();
const folderInverse = new Matrix4();
const pull = new Vector3();
const itemColor = new Color(COLORS.item);
const hoverColor = new Color(PALETTE.hover);

// Un progetto: esce dalla cartella e va al suo posto sull'orbita, che gira; preso, segue il
// puntatore (drag) e lasciato ci torna a molla. Dietro il fiore si vede attraverso i suoi punti
// (zone: vedi screenZone)
function Note({ item, index, count, place, orbit, drag, zone, onZone, state, time, reduce, onSelect, onGrab, onHover, setHovering }) {
  const group = useRef();
  const mesh = useRef();
  const material = useRef();
  const spring = useRef({ x: 0, v: 0 });
  const away = useRef({ x: new Vector3(), v: new Vector3() }); // spostamento dal suo posto, nel mondo
  const zoned = useRef(false);
  const [hovered, setHovered] = useState(false);
  const width = pillWidth(item.title);
  const geometry = useMemo(() => pill(width, PILL_H), [width]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => zoned.current && onZone?.(zone, null), [onZone, zone]);

  useFrame(({ clock, camera, size }, delta) => {
    const g = group.current;
    const st = state.current;
    const pl = place.current;
    const now = folderTime(clock, time.current);
    const goal = stepOut(spring.current, st.open, index, count, st, now, delta, reduce);
    const p = spring.current.x;

    // Nascosta quando è dentro la cartella, e fino a metà strada non risponde al mouse
    g.visible = (p > 0.01 || goal > 0) && pl.shown;
    mesh.current.raycast = p > 0.5 ? Mesh.prototype.raycast : noRaycast;

    // Il suo posto sull'orbita (equidistanti; la prima parte davanti) e quanto è davanti (1) o
    // in fondo (0)
    const a = orbit.current.angle - Math.PI / 2 + (index / count) * Math.PI * 2;
    orbitPoint(pl, a, slot);
    const front = (1 - Math.sin(a)) / 2;

    // Presa segue il puntatore; lasciata torna al suo posto a molla
    const d = drag.current;
    const held = d?.id === item.id && d.moved;
    const s = away.current;
    if (held) {
      s.x.lerp(pull.copy(d.point).sub(slot), 1 - Math.exp(-delta * 30));
      s.v.set(0, 0, 0);
    } else if (s.x.lengthSq() > 1e-8 || s.v.lengthSq() > 1e-8) {
      const dt = Math.min(delta, 1 / 30) / 2;
      for (let n = 0; n < 2; n++) {
        s.v.addScaledVector(s.x, -ORBIT.spring * dt).multiplyScalar(1 - ORBIT.damping * dt);
        s.x.addScaledVector(s.v, dt);
      }
      if (reduce) s.x.set(0, 0, 0);
    }

    // Parte da dentro la cartella (dietro il fronte) e va al suo posto; lì fluttua appena, ognuna
    // col suo ritmo
    const { lerp } = MathUtils;
    g.parent.worldToLocal(spot.copy(slot).add(s.x));
    const drift = reduce ? 0 : Math.sin(now * 1.3 + index * 1.7) * 0.025 * p;
    g.position.set(lerp(0, spot.x, p), lerp(H * 0.45, spot.y, p) + drift, lerp(0.06, spot.z, p));
    const up = MathUtils.damp(g.userData.up ?? 1, held ? ORBIT.held : hovered ? 1.06 : 1, 12, delta);
    g.userData.up = up;
    const near = (camera.position.distanceTo(spot.copy(slot).add(s.x)) / camera.position.distanceTo(pl.ring.center)) ** (1 - ORBIT.perspective);
    const grow = lerp(ORBIT.size[0], ORBIT.size[1], pl.narrow) * near;
    g.scale.setScalar(lerp(0.5, 1, Math.min(Math.max(p, 0), 1.2)) * up * grow);
    // In fondo un po' più scura, come più lontana dalla luce
    material.current.color.copy(hovered || held ? hoverColor : itemColor).multiplyScalar(held ? 1 : lerp(ORBIT.dim, 1, front));

    // Attorno alla pillola i punti del fiore davanti a lei non la nascondono: dietro il fiore,
    // si vede attraverso di loro (distanza negativa). Quando sparisce la zona si toglie, una volta
    if (onZone && zone !== undefined) {
      if (g.visible && p > 0.3) {
        const z = screenZone(g, 0, (width / 2) * 1.1, (PILL_H / 2) * 1.5, 0.03, Math.min(1, p), camera, size);
        z[4] = -z[4];
        onZone(zone, z);
        zoned.current = true;
      } else if (zoned.current) {
        onZone(zone, null);
        zoned.current = false;
      }
    }
  });

  const isMine = e => e.intersections[0]?.object.userData.note === item.id && state.current.open;

  return (
    <group ref={group} visible={false}>
      {/* Niente stopPropagation qui: in R3F fa uscire il mouse dalla cartella, che poi si chiude.
          Se due note si sovrappongono risponde solo quella davanti, cioè quella della prima
          intersezione (la pillola o la sua scritta, segnate entrambe con userData.note). */}
      <mesh
        ref={mesh}
        geometry={geometry}
        userData={{ note: item.id }}
        onPointerMove={e => {
          const mine = e.intersections[0]?.object.userData.note === item.id;
          setHovered(mine);
          onHover(item.id, mine);
          setHovering(true);
        }}
        onPointerOut={() => {
          setHovered(false);
          onHover(item.id, false);
          setHovering(false);
        }}
        onPointerDown={e => {
          if (isMine(e)) onGrab(item.id, e);
        }}
        onClick={e => {
          // Un trascinamento non è un clic
          if (e.delta <= DRAG_FROM && isMine(e)) onSelect(item);
        }}
      >
        <meshStandardMaterial ref={material} color={COLORS.item} roughness={0.45} />
      </mesh>
      <Suspense fallback={null}>
        <Text
          {...TEXT}
          position={[0, 0, 0.03]}
          userData={{ note: item.id }}
          fontSize={FONT}
          color={hovered ? PALETTE.ink : COLORS.ink}
          anchorX="center"
          anchorY="middle"
        >
          {item.title}
        </Text>
      </Suspense>
    </group>
  );
}

// items: i progetti. place: ref col posto della cartella nel fiore (vedi
// src/three/flower/place.js): dove sta, come è girata, quanto è grande, se si vede, quanto è
// uscita, se si può aprire e l'orbita dei progetti.
// onGrabChange(grabbing): quando si prende e si lascia un progetto (intanto la telecamera non gira)
// onOpenChange(open): avvisa quando si apre o si chiude (il fiore ci accende la sua luce).
// onLabelZone(index, zone): a ogni fotogramma, le zone che il fiore tiene sgombre: 0 la scritta
// della cartella, poi quelle attorno ai progetti e infine quella attorno alla cartella; null
// quando non servono (vedi screenZone).
// onPulse(color): quando la cartella si apre, col suo colore (il fiore fa partire un'onda di luce)
// onEdge(color): il colore dei petali per la cartella aperta (null: nessuno, da chiusa)
function FolderFloat3D({ items, label = 'projects', place, onSelect, onOpenChange, onGrabChange, onLabelZone, onPulse, onEdge }) {
  const [hovering, setHovering] = useState(false);
  const state = useRef({ open: false, changedAt: 0 });
  const lastClick = useRef(null);
  const root = useRef();
  const front = useRef();
  const paper = useRef();
  const outer = useRef();
  const folder = useRef();
  const labelText = useRef();
  const keyLight = useRef();
  const fillLight = useRef();
  const labelWidth = useRef(0); // larghezza della scritta, misurata
  const edgeShown = useRef(null); // il colore chiesto per i petali (vedi onEdge)
  const hint = useRef({ shown: 0, x: 0, v: 0 }); // secondi in vista e molla dell'accenno
  // L'orbita: angolo e velocità (rallenta fino a fermarsi sotto il puntatore e mentre si trascina)
  const orbit = useRef({ angle: 0, speed: 0 });
  const hover = useRef(null); // la nota sotto il puntatore
  const onHover = (id, on) => {
    if (on) hover.current = id;
    else if (hover.current === id) hover.current = null;
  };
  const drag = useRef(null); // la nota presa: { id, point (dove la porta il puntatore), moved }
  const release = useRef(null);
  const clock = useThree(s => s.clock);
  const camera = useThree(s => s.camera);
  const gl = useThree(s => s.gl);
  const time = useRef({ raw: 0, offset: 0 }); // vedi folderTime
  useCursor(hovering);

  const reduce = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  const backGeo = useMemo(() => folderBack(W, H, R, TAB), []);
  const frontGeo = useMemo(() => roundedRect(W, H * 0.76, R), []);
  useEffect(
    () => () => {
      backGeo.dispose();
      frontGeo.dispose();
    },
    [backGeo, frontGeo],
  );
  // I punti da cui si compone: sul fronte e sulla parte del retro che si vede sopra il fronte
  // (la striscia in alto e la linguetta), messi come lo sono a cartella chiusa
  const gather = useMemo(() => {
    const narrow = Math.min(window.innerWidth, window.innerHeight) < 600;
    const frontTop = H * 0.76 * Math.cos(REST_ANGLE);
    return createGather(
      [
        { geometry: backGeo, matrix: new Matrix4().makeRotationX(BACK_ANGLE), color: LIT.back, share: 0.3, keep: p => p.y > frontTop - 0.01 },
        { geometry: frontGeo, matrix: new Matrix4().makeTranslation(0, 0, 0.07).multiply(new Matrix4().makeRotationX(REST_ANGLE)), color: LIT.front },
      ],
      GATHER.count[narrow ? 1 : 0],
      H + TAB,
    );
  }, [backGeo, frontGeo]);
  useEffect(() => () => gather.dispose(), [gather]);
  const sparks = useRef(); // i punti
  const materials = useRef([]); // della cartella: mostrano solo i grani già pieni (place.solid)
  useEffect(() => () => release.current?.(), []);

  const setOpen = open => {
    const st = state.current;
    if (st.open === open) return;
    state.current = { open, changedAt: folderTime(clock, time.current) };
    onOpenChange?.(open);
    if (open) onPulse?.(PALETTE.front);
  };

  // Presa di una nota: la si trascina su un piano rivolto verso la telecamera, alla sua
  // distanza, tenendola per il punto dove la si è presa. Il movimento lo seguono window e i
  // suoi eventi, così continua anche fuori dalla nota e fuori dallo schermo
  const grab = (id, e) => {
    release.current?.();
    const at = e.eventObject.getWorldPosition(new Vector3());
    const plane = new Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new Vector3()), at);
    const hit = e.ray.intersectPlane(plane, new Vector3()) ?? at.clone();
    const d = { id, point: at.clone(), offset: at.clone().sub(hit), moved: false, x: e.nativeEvent.clientX, y: e.nativeEvent.clientY, pointer: e.pointerId };
    drag.current = d;
    onGrabChange?.(true);
    const ray = new Raycaster();
    const ndc = new Vector2();
    const move = ev => {
      if (ev.pointerId !== d.pointer) return;
      if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < DRAG_FROM) return;
      if (!d.moved) document.body.style.cursor = 'grabbing';
      d.moved = true;
      const rect = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) d.point.copy(hit).add(d.offset);
    };
    const up = ev => {
      if (ev.pointerId === d.pointer) release.current?.();
    };
    release.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (d.moved) document.body.style.cursor = '';
      if (drag.current === d) drag.current = null;
      onGrabChange?.(false);
      release.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  // La zona attorno alla scritta della cartella: semiassi 0.82 volte la larghezza e il corpo,
  // centro delle lettere 0.86 corpi sotto il loro bordo alto. Distanza 0: è una scritta, lì i
  // punti del fiore si spengono
  const labelZoneOf = (group, width, amount, size) => {
    const zone = screenZone(group, LABEL_Y - 0.86 * LABEL_SIZE, 0.82 * width, 0.82 * LABEL_SIZE, 0.1, amount, camera, size);
    zone[4] = 0;
    return zone;
  };

  useFrame(({ pointer, size }, delta) => {
    const st = state.current;
    const isOpen = st.open;
    const pl = place.current;
    const k = reduce ? 1000 : 9;

    // Accenno (vedi HINT). Niente se la cartella è già stata aperta, se il puntatore ci è sopra
    // prima del momento (l'ha già trovata) o se il sistema chiede meno movimento
    let peek = 0;
    if (!hinted && pl.interactive) {
      const h = hint.current;
      // Lo stesso passo della molla: il tempo con la scheda del browser in secondo piano non conta
      h.shown += Math.min(delta, 1 / 30);
      const t = h.shown - HINT.at;
      if (reduce || isOpen || (hovering && t < 0) || t > HINT.length) {
        hinted = true;
      } else if (t > 0) {
        stepSpring(h, t < HINT.up ? 1 : 0, delta, 14);
        peek = h.x;
      }
    }

    // L'orbita gira piano, e si ferma sotto il puntatore e mentre si trascina una nota
    const o = orbit.current;
    const still = reduce || hover.current !== null || drag.current !== null;
    o.speed = MathUtils.damp(o.speed, isOpen && !still ? (Math.PI * 2) / ORBIT.period : 0, 2.5, delta);
    o.angle += o.speed * Math.min(delta, 0.1);

    // Petali del fiore: il colore della cartella aperta, che arriva con l'onda; da chiusa
    // tornano bianchi
    const edge = isOpen ? PALETTE.front : null;
    if (edge !== edgeShown.current) {
      edgeShown.current = edge;
      onEdge?.(edge);
    }

    // Il fronte si piega in avanti, il foglio sale
    front.current.rotation.x = MathUtils.damp(front.current.rotation.x, isOpen ? OPEN_ANGLE : REST_ANGLE + peek * HINT.angle, k, delta);
    paper.current.position.y = MathUtils.damp(paper.current.position.y, isOpen ? H * 0.65 : H * 0.45 + peek * HINT.paper, k, delta);
    root.current.position.y = MathUtils.damp(root.current.position.y, peek * HINT.lift, 20, delta);
    // Le luci girano con la telecamera: cartella e note, sempre rivolte verso di lei, restano
    // illuminate allo stesso modo da qualunque lato si guardi il fiore
    keyLight.current.position.set(2, 3, 5).applyQuaternion(camera.quaternion);
    fillLight.current.position.set(-3, 0.5, 2).applyQuaternion(camera.quaternion);
    // Dove dice il fiore, rivolta verso la telecamera
    outer.current.position.copy(pl.position);
    outer.current.quaternion.copy(pl.quaternion);
    outer.current.scale.setScalar(pl.scale);
    outer.current.visible = pl.shown && pl.gather > 0;
    // La scritta compare quando la cartella è uscita dal fiore, e il fiore le tiene attorno una
    // zona sgombra che cresce con lei. La si cerca tra i figli (dentro il Suspense React può
    // ricrearla)
    const t = labelText.current;
    if (t && t.fillOpacity !== pl.reveal) t.fillOpacity = pl.reveal;
    // (prima nascosta: anche trasparente coprirebbe i punti del fiore dietro di lei)
    if (t) t.visible = pl.reveal > 0;
    if (onLabelZone && folder.current) {
      const shown = pl.shown && pl.reveal > 0 && labelWidth.current;
      onLabelZone(0, shown ? labelZoneOf(folder.current, labelWidth.current, pl.reveal, size) : null);
      // E quando la cartella c'è, i petali davanti a lei non la nascondono (distanza negativa: vedi
      // screenZone). Prima no: i punti che salgono dal cuore del fiore restano dietro i petali
      const body = pl.shown && pl.solid > 0 ? screenZone(folder.current, (H + TAB) / 2, W * 0.75, (H + TAB) * 0.75, 0.05, 1, camera, size) : null;
      if (body) body[4] = -body[4];
      onLabelZone(1 + items.length, body);
    }

    // Leggera inclinazione verso il puntatore per dare profondità
    if (!reduce) {
      root.current.rotation.y = MathUtils.damp(root.current.rotation.y, pointer.x * 0.1, 4, delta);
      root.current.rotation.x = MathUtils.damp(root.current.rotation.x, -pointer.y * 0.05, 4, delta);
    }

    // Si compone (dopo aver messo a posto la cartella, per contare i grani dove sarà disegnata):
    // i punti salgono dal cuore del fiore e vanno sulla sua faccia, e dietro di loro, dal basso,
    // lei diventa solida e loro si spengono
    const f = folder.current;
    if (pl.solid < 1 || f.userData.solid !== pl.solid) {
      f.userData.solid = pl.solid;
      f.updateWorldMatrix(true, false);
      folderInverse.copy(f.matrixWorld).invert();
      for (const m of materials.current) {
        if (!m) continue;
        const g = grainOf(m);
        g.solid.value = pl.solid;
        g.inverse.value.copy(folderInverse);
        g.top.value = H + TAB;
      }
    }
    const flying = pl.shown && pl.gather > 0 && pl.solid < 1;
    sparks.current.visible = flying;
    if (flying) {
      const u = sparks.current.material.uniforms;
      f.worldToLocal(u.uHeart.value.copy(pl.heart));
      u.uSpread.value = GATHER.spread / pl.scale;
      u.uGather.value = pl.gather;
      u.uSolid.value = pl.solid;
      u.uPixel.value = gl.getPixelRatio();
    }
  });

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight ref={keyLight} position={[2, 4, 5]} intensity={2.2} />
      <directionalLight ref={fillLight} position={[-3, 1, 2]} intensity={0.5} />

      {/* Cartella + etichetta, nel cuore del fiore (place) */}
      <group ref={outer} visible={false}>
        <group position-y={-CENTER_Y}>
          <group
            ref={root}
            onPointerMissed={e => {
              // Un clic nel vuoto la richiude (non un trascinamento per girare la telecamera)
              if (e.type === 'click') setOpen(false);
            }}
          >
            <group
              ref={folder}
              onClick={e => {
                // Si apre solo a fiore aperto, e non alla fine di un trascinamento
                if (!place.current.interactive || e.delta > DRAG_FROM) return;
                // R3F chiama il gestore una volta per ogni pezzo della cartella sotto il puntatore
                // (fronte, foglio, retro): conta solo la prima, se no due pezzi la riaprono e richiudono
                if (lastClick.current === e.nativeEvent) return;
                lastClick.current = e.nativeEvent;
                // Il clic su una nota che sta davanti è suo
                if (e.intersections[0]?.object.userData.note) return;
                setOpen(!state.current.open);
              }}
              onPointerOver={() => setHovering(true)}
              onPointerOut={() => setHovering(false)}
            >
              <mesh geometry={backGeo} rotation-x={BACK_ANGLE}>
                <meshStandardMaterial ref={m => (materials.current[0] = m)} color={PALETTE.back} roughness={0.7} toneMapped={false} onBeforeCompile={grainShader} />
              </mesh>

              <mesh ref={paper} position={[0, H * 0.45, 0.03]} rotation-x={BACK_ANGLE}>
                <boxGeometry args={[W * 0.84, H * 0.5, 0.01]} />
                <meshStandardMaterial ref={m => (materials.current[1] = m)} color={COLORS.paper} roughness={0.9} onBeforeCompile={grainShader} />
              </mesh>

              <group ref={front} position-z={0.07} rotation-x={REST_ANGLE}>
                <mesh geometry={frontGeo}>
                  <meshStandardMaterial ref={m => (materials.current[2] = m)} color={PALETTE.front} roughness={0.55} toneMapped={false} onBeforeCompile={grainShader} />
                </mesh>
              </group>

              <primitive ref={sparks} object={gather.points} />

              <Suspense fallback={null}>
                <Text
                  {...TEXT}
                  ref={labelText}
                  position={[0, LABEL_Y, 0.1]}
                  fontSize={LABEL_SIZE}
                  color={COLORS.label}
                  fillOpacity={0}
                  anchorX="center"
                  anchorY="top"
                  onSync={mesh => {
                    const bounds = mesh.textRenderInfo?.blockBounds;
                    if (bounds) labelWidth.current = bounds[2] - bounds[0];
                  }}
                >
                  {label}
                </Text>
              </Suspense>
            </group>

            {items.map((item, i) => (
              <Note
                key={item.id}
                item={item}
                index={i}
                count={items.length}
                place={place}
                orbit={orbit}
                drag={drag}
                onHover={onHover}
                zone={1 + i}
                onZone={onLabelZone}
                state={state}
                time={time}
                reduce={reduce}
                onSelect={onSelect}
                onGrab={grab}
                setHovering={setHovering}
              />
            ))}
          </group>
        </group>
      </group>
    </>
  );
}

export default FolderFloat3D;
