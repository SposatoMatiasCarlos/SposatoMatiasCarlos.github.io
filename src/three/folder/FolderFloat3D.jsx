import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Text, useCursor } from '@react-three/drei';
import { MathUtils, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { TEXT } from './font.js';
import { spring } from './motion.js';
import Note, { DRAG_FROM } from './Note.jsx';
import { ANGLE, CENTER, COLORS, createFolder, GAP, LABEL, PAPER } from './parts.js';
import { fanSize } from './seats.js';

// La cartella dei progetti nel cuore del fiore (versione 3D di "Folder Float",
// reactbits.dev/micro/folder-float). Si apre e si chiude con un clic o un tap: aperta ne escono i
// progetti (Note.jsx), che girano in tondo attorno al fiore, o sui telefoni salgono in colonna sopra
// di lei (seats.js). Sotto il puntatore l'orbita rallenta fino a fermarsi; un progetto si può prendere
// e trascinare nello spazio, e un clic senza trascinare apre la sua scheda. Un clic nel vuoto o sulla
// cartella la richiude.
// Mentre il fiore si apre la cartella si compone da un vortice di punti che sale dal suo cuore
// (gather.js). Se nessuno la apre, dopo qualche secondo accenna ad aprirsi, una volta (HINT).
// Dove sta e quanto si è composta lo decide il fiore (place, vedi place.js).

const PERIOD = 60; // secondi per un giro dell'orbita dei progetti
const SWAY = [0.013, 0.8]; // il ventaglio ondeggia appena, tutto insieme: quanto (radianti), quanto in fretta

// Le luci della cartella e dei progetti. Girano con la telecamera: loro sono sempre rivolti verso di
// noi, e così restano illuminati allo stesso modo da qualunque lato si guardi il fiore
const LIGHTS = [
  { from: [2, 3, 5], power: 2.2 },
  { from: [-3, 0.5, 2], power: 0.5 },
];
const AMBIENT = 0.7;

// Accenno ad aprirsi, perché si capisca che la cartella si apre (sul telefono non c'è il cursore che
// cambia): se resta chiusa per `at` secondi in vista si socchiude per `length`. Una volta per visita:
// `hinted` vale anche tornando alla Home
const HINT = { at: 3.5, length: 0.55 };
let hinted = false;

const { damp } = MathUtils;

// items: i progetti · place: ref col posto della cartella nel fiore · onSelect(item): clic su un progetto
function FolderFloat3D({ items, label = 'projects', place, onSelect }) {
  const { gl, camera } = useThree();
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const parts = useMemo(() => createFolder(gl), [gl]);
  useEffect(() => () => parts.dispose(), [parts]);

  const outer = useRef();
  const root = useRef();
  const body = useRef();
  const front = useRef();
  const paper = useRef();
  const labelText = useRef();
  const lights = useRef([]);
  // Quello che leggono i progetti (vedi Note.jsx)
  const stage = useRef({ open: false, since: 0, angle: 0, fan: 0, sway: 0, held: null });
  const motion = useRef({ flap: { x: ANGLE.rest, v: 0 }, paper: { x: PAPER.rest, v: 0 }, over: { x: 0, v: 0 }, speed: 0, seen: 0, time: 0 });

  // Le scritte pronte, la sua e quelle dei progetti: il fiore le aspetta per partire (vedi place.js)
  const written = useRef(new Set());
  const onWritten = text => {
    written.current.add(text);
    if (written.current.size > items.length) place.current.written();
  };

  // Il cursore: sopra la cartella o un progetto
  const [overFolder, setOverFolder] = useState(false);
  const [overNote, setOverNote] = useState(null);
  const [dragged, setDragged] = useState(null); // il progetto che si sta trascinando (col dito il puntatore può perderlo)
  const onHover = (id, on) => setOverNote(now => (on ? id : now === id ? null : now));
  useCursor(overFolder || overNote !== null);

  const setOpen = open => {
    const s = stage.current;
    if (s.open === open) return;
    s.open = open;
    s.since = 0;
    place.current.tell({ open: open ? COLORS.front : null });
  };

  // Presa di un progetto: lo si trascina su un piano rivolto verso la telecamera, alla sua distanza,
  // tenendolo per il punto dove lo si è preso. Il movimento lo segue window, così continua anche
  // fuori dallo schermo
  const release = useRef(null);
  useEffect(() => () => release.current?.(), []);
  const grab = (id, e) => {
    release.current?.();
    const at = e.eventObject.getWorldPosition(new Vector3());
    const plane = new Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new Vector3()), at);
    const hit = e.ray.intersectPlane(plane, new Vector3()) ?? at.clone();
    const offset = at.clone().sub(hit);
    const { clientX, clientY } = e.nativeEvent;
    const pointer = e.pointerId;
    const held = { id, point: at.clone(), moved: false };
    stage.current.held = held;
    place.current.tell({ grabbing: true });
    const ray = new Raycaster();
    const ndc = new Vector2();
    const move = ev => {
      if (ev.pointerId !== pointer) return;
      if (!held.moved && Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < DRAG_FROM) return;
      held.moved = true;
      setDragged(id);
      document.body.classList.add('grabbing');
      const rect = gl.domElement.getBoundingClientRect();
      ndc.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((ev.clientY - rect.top) / rect.height) * 2);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) held.point.copy(hit).add(offset);
    };
    const up = ev => {
      if (ev.pointerId === pointer) release.current?.();
    };
    release.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.body.classList.remove('grabbing');
      if (held.moved) setOverNote(null); // torna al suo posto, e il puntatore resta qui
      setDragged(null);
      if (stage.current.held === held) stage.current.held = null;
      place.current.tell({ grabbing: false });
      release.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  useFrame(({ pointer, size }, delta) => {
    const dt = Math.min(delta, 0.05);
    const m = motion.current;
    const s = stage.current;
    const pl = place.current;
    s.since += dt;
    m.time += still ? 0 : dt;

    // L'orbita gira piano, e si ferma sotto il puntatore e mentre si trascina un progetto
    const turning = s.open && !still && overNote === null && !s.held;
    m.speed = damp(m.speed, turning ? (Math.PI * 2) / PERIOD : 0, 2.5, dt);
    s.angle += m.speed * dt;
    s.fan = pl.fan ? fanSize(pl, items.length, camera, size) : 0;
    s.sway = SWAY[0] * Math.sin(m.time * SWAY[1]);

    // L'accenno: solo se nessuno l'ha ancora trovata
    let hint = false;
    if (!hinted && pl.interactive) {
      m.seen += dt;
      if (still || s.open || m.seen > HINT.at + HINT.length || (overFolder && m.seen < HINT.at)) hinted = true;
      else hint = m.seen > HINT.at;
    }

    // Il fronte si piega in avanti e il foglio sale; sotto il puntatore si socchiude e si alza
    const over = pl.interactive && !s.open && (overFolder || hint);
    const pose = s.open ? 'open' : over ? 'hover' : 'rest';
    const move = (v, to, k, c) => (still ? (v.x = to) : spring(v, to, dt, k, c));
    front.current.rotation.x = move(m.flap, ANGLE[pose], 120, 13);
    paper.current.position.y = move(m.paper, PAPER[pose], 90, 12);
    const lift = move(m.over, over ? 1 : 0, 150, 15);

    // Sta sospesa: respira appena, e si gira un poco verso il puntatore
    const r = root.current;
    r.position.y = lift * 0.03 + 0.008 * Math.sin(m.time * 1.05);
    r.rotation.z = 0.01 * Math.sin(m.time * 0.7 + 1);
    if (!still) {
      r.rotation.y = damp(r.rotation.y, pointer.x * 0.16, 4, dt);
      r.rotation.x = damp(r.rotation.x, -pointer.y * 0.08, 4, dt);
    }
    r.scale.setScalar(1 + lift * 0.035);
    outer.current.position.copy(pl.position);
    outer.current.quaternion.copy(pl.quaternion);
    outer.current.scale.setScalar(pl.scale);
    outer.current.visible = pl.shown && pl.gather > 0;

    LIGHTS.forEach((light, k) => lights.current[k].position.fromArray(light.from).applyQuaternion(camera.quaternion));

    // La scritta compare quando la cartella c'è (la si cerca ogni volta: dentro il Suspense React può
    // ricrearla)
    const t = labelText.current;
    if (t) {
      t.visible = pl.reveal > 0;
      if (t.fillOpacity !== pl.reveal) {
        t.fillOpacity = pl.reveal;
        t.outlineOpacity = pl.reveal * 0.75;
      }
    }

    parts.update(body.current, pl);
  });

  const lastClick = useRef(null);
  const onClick = e => {
    // Solo a fiore aperto, e non alla fine di un trascinamento
    if (!place.current.interactive || e.delta > DRAG_FROM) return;
    // R3F chiama il gestore una volta per ogni pezzo sotto il puntatore (fronte, fogli, retro): conta
    // solo la prima. E il clic su un progetto che sta davanti è suo
    if (lastClick.current === e.nativeEvent) return;
    lastClick.current = e.nativeEvent;
    if (!e.intersections[0]?.object.userData.note) setOpen(!stage.current.open);
  };

  const { geometry, material, points } = parts;
  // Un clic nel vuoto la richiude (non un trascinamento per girare la telecamera). La cartella e i
  // progetti stanno nello stesso gruppo: così per R3F un clic su un progetto non è nel vuoto
  const onMissed = e => {
    if (e.type === 'click') setOpen(false);
  };

  return (
    <group onPointerMissed={onMissed}>
      <ambientLight intensity={AMBIENT} />
      {LIGHTS.map((light, k) => (
        <directionalLight key={k} ref={l => (lights.current[k] = l)} intensity={light.power} />
      ))}

      <group ref={outer} visible={false}>
        <group ref={root}>
          <group ref={body} position-y={-CENTER} onClick={onClick} onPointerOver={() => setOverFolder(true)} onPointerOut={() => setOverFolder(false)}>
            <mesh geometry={geometry.back} material={material.back} rotation-x={ANGLE.back} />
            <mesh ref={paper} geometry={geometry.paper} material={material.paper} position={[0, PAPER.rest, PAPER.z]} rotation-x={ANGLE.back} />
            <mesh ref={front} geometry={geometry.front} material={material.front} position-z={GAP} rotation-x={ANGLE.rest} />
            <primitive object={points} />
            <Suspense fallback={null}>
              <Text
                {...TEXT}
                ref={labelText}
                onSync={onWritten}
                position={[0, LABEL.y, LABEL.z]}
                fontSize={LABEL.size}
                color={COLORS.label}
                fillOpacity={0}
                outlineColor="#140b2e"
                outlineBlur={0.045}
                outlineOpacity={0}
                anchorX="center"
                anchorY="top"
              >
                {label}
              </Text>
            </Suspense>
          </group>
        </group>
      </group>

      {items.map((item, i) => (
        <Note
          key={item.id}
          item={item}
          index={i}
          count={items.length}
          place={place}
          stage={stage}
          still={still}
          hovered={overNote === item.id || dragged === item.id}
          onWritten={onWritten}
          onHover={onHover}
          onGrab={grab}
          onSelect={onSelect}
        />
      ))}
    </group>
  );
}

export default FolderFloat3D;
