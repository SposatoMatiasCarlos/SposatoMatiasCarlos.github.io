import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Text, useCursor } from '@react-three/drei';
import { MathUtils, Mesh } from 'three';
import { folderBack, pill, roundedRect } from './shapes.js';

// Versione 3D di "Folder Float" (reactbits.dev/micro/folder-float):
// una cartella che si apre al passaggio del mouse (o al tap) e da cui
// le note escono a molla, restando a fluttuare sopra di essa.
// Da usare dentro <Scene>.

// Misure in unità three.js: cartella piccola stile macOS, note a grandezza piena
const W = 0.7;
const H = 0.51;
const R = 0.05;
const TAB = 0.07;
const PILL_H = 0.3;
const FONT = 0.13;
const GAP = 0.1;
const ROW = 0.44;
const LIFT = 0.16;
const BACK_ANGLE = MathUtils.degToRad(-8);
const REST_ANGLE = MathUtils.degToRad(16);
const OPEN_ANGLE = MathUtils.degToRad(34);
const LABEL_Y = -0.12;
const LABEL_SIZE = 0.11;
const CENTER_Y = (H + TAB + LABEL_Y - LABEL_SIZE) / 2; // centro verticale di cartella + etichetta
const STAGGER = 0.045;
const CLOSE_DELAY = 300; // ms prima di chiudere quando il mouse esce

// Azzurro delle cartelle di macOS (materiali senza tone mapping, che lo spegnerebbe)
const COLORS = {
  back: '#2b93e0',
  front: '#6ccbff',
  paper: '#f5f5f5',
  item: '#f5f5f5',
  itemHover: '#0a84ff',
  ink: '#111111',
  inkHover: '#ffffff',
  label: '#f5f5f5',
};

// Per le note ancora dentro la cartella: invisibili, non devono nemmeno intercettare il mouse
const noRaycast = () => null;

// Larghezza stimata della pillola in base al testo
const pillWidth = title => 0.32 + title.length * FONT * 0.56;

// Divide le note nel minor numero di righe che stanno nello spazio (max), con larghezze
// il più possibile uguali: va a capo quando la riga è più vicina alla media senza la nota dopo
function splitRows(widths, max) {
  const total = widths.reduce((sum, w) => sum + w + GAP, -GAP);
  for (let count = Math.max(1, Math.ceil(total / max)); ; count++) {
    const target = total / count;
    const rows = [[]];
    let width = 0;
    widths.forEach((w, i) => {
      const next = width + (width ? GAP : 0) + w;
      if (width && (next > max || next - target > target - width)) {
        rows.push([]);
        width = 0;
      }
      rows[rows.length - 1].push(i);
      width += (width ? GAP : 0) + w;
    });
    if (rows.length <= count) return rows;
  }
}

// Dispone le note su righe ordinate sopra la cartella (dal basso verso l'alto): righe
// bilanciate e centrate, note dritte e alla stessa distanza
function layout(items, spread) {
  const widths = items.map(item => pillWidth(item.title));
  const rows = splitRows(widths, spread * 2);
  const pos = [];
  rows.forEach((row, ri) => {
    let x = -row.reduce((sum, i) => sum + widths[i] + GAP, -GAP) / 2;
    row.forEach(i => {
      pos[i] = { w: widths[i], x: x + widths[i] / 2, y: H + TAB + LIFT + PILL_H / 2 + ri * ROW };
      x += widths[i] + GAP;
    });
  });
  return { pos, rows: rows.length };
}

// Molla smorzata: con poco smorzamento supera il bersaglio e rimbalza
function stepSpring(s, target, delta, damping) {
  const k = 180;
  const dt = Math.min(delta, 1 / 30) / 2;
  for (let n = 0; n < 2; n++) {
    s.v += (k * (target - s.x) - damping * s.v) * dt;
    s.x += s.v * dt;
  }
}

function Note({ item, index, count, target, state, reduce, onSelect, setHovering }) {
  const group = useRef();
  const mesh = useRef();
  const spring = useRef({ x: 0, v: 0 });
  const [hovered, setHovered] = useState(false);
  const geometry = useMemo(() => pill(target.w, PILL_H), [target.w]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }, delta) => {
    const g = group.current;
    const { open, changedAt } = state.current;
    const elapsed = clock.elapsedTime - changedAt;
    // Apertura in ordine, chiusura in ordine inverso e più rapida
    const delay = open ? index * STAGGER : (count - 1 - index) * STAGGER * 0.5;
    const started = elapsed > delay;
    const goal = open === started ? 1 : 0;
    const s = spring.current;
    if (reduce) {
      s.x = goal;
      s.v = 0;
    } else {
      stepSpring(s, goal, delta, open ? 19 : 27);
    }
    const p = s.x;

    // Nascosta quando è dentro la cartella, e fino a metà strada non risponde al mouse
    g.visible = p > 0.01 || goal > 0;
    mesh.current.raycast = p > 0.5 ? Mesh.prototype.raycast : noRaycast;

    // Parte da dentro la cartella (dietro il fronte) e sale nella posizione finale;
    // poi fluttuano tutte insieme, piano, così il gruppo resta ordinato
    const drift = reduce ? 0 : Math.sin(clock.elapsedTime * 1.4) * 0.02 * p;
    g.position.set(
      MathUtils.lerp(target.x * 0.15, target.x, p),
      MathUtils.lerp(H * 0.45, target.y, p) + drift,
      MathUtils.lerp(0.06, 0.35, p),
    );
    const hoverScale = MathUtils.damp(g.userData.hover ?? 1, hovered ? 1.06 : 1, 12, delta);
    g.userData.hover = hoverScale;
    g.scale.setScalar(MathUtils.lerp(0.6, 1, Math.min(Math.max(p, 0), 1.2)) * hoverScale);
  });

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
          setHovered(e.intersections[0]?.object.userData.note === item.id);
          setHovering(true);
        }}
        onPointerOut={() => {
          setHovered(false);
          setHovering(false);
        }}
        onClick={e => {
          if (e.intersections[0]?.object.userData.note === item.id && state.current.open) onSelect(item);
        }}
      >
        <meshStandardMaterial color={hovered ? COLORS.itemHover : COLORS.item} roughness={0.45} />
      </mesh>
      <Text
        position={[0, 0, 0.03]}
        userData={{ note: item.id }}
        fontSize={FONT}
        color={hovered ? COLORS.inkHover : COLORS.ink}
        anchorX="center"
        anchorY="middle"
      >
        {item.title}
      </Text>
    </group>
  );
}

// keepOpen: finché è vero la cartella non si chiude (es. mentre è aperta la scheda di un progetto)
// onOpenChange(open): avvisa quando si apre o si chiude (lo sfondo ci accende la sua luce)
function FolderFloat3D({ items, label = 'progetti', onSelect, keepOpen = false, onOpenChange }) {
  const viewport = useThree(s => s.viewport);
  const [open, setOpenState] = useState(false);
  const [hovering, setHovering] = useState(false);
  const state = useRef({ open: false, changedAt: 0 });
  const closeTimer = useRef();
  const root = useRef();
  const front = useRef();
  const paper = useRef();
  const clock = useThree(s => s.clock);
  useCursor(hovering);

  const reduce = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  // Su schermi stretti rimpicciolisce tutto (ma non troppo) e stringe le righe di note
  const scale = Math.min(1, viewport.width / 3.2);
  const spread = Math.min(2.2, (viewport.width / scale) / 2 - 0.3);
  const { pos, rows } = useMemo(() => layout(items, spread), [items, spread]);

  const backGeo = useMemo(() => folderBack(W, H, R, TAB), []);
  const frontGeo = useMemo(() => roundedRect(W, H * 0.76, R), []);
  useEffect(
    () => () => {
      backGeo.dispose();
      frontGeo.dispose();
      clearTimeout(closeTimer.current);
    },
    [backGeo, frontGeo],
  );

  const keep = useRef(keepOpen);
  useEffect(() => {
    keep.current = keepOpen;
  }, [keepOpen]);

  const setOpen = next => {
    clearTimeout(closeTimer.current);
    if (!next && keep.current) return;
    if (state.current.open === next) return;
    state.current = { open: next, changedAt: clock.elapsedTime };
    setOpenState(next);
    onOpenChange?.(next);
  };
  const scheduleClose = () => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY);
  };

  useFrame(({ pointer }, delta) => {
    // Il fronte si piega in avanti, il foglio sale
    const isOpen = state.current.open;
    const k = reduce ? 1000 : 9;
    front.current.rotation.x = MathUtils.damp(front.current.rotation.x, isOpen ? OPEN_ANGLE : REST_ANGLE, k, delta);
    paper.current.position.y = MathUtils.damp(paper.current.position.y, isOpen ? H * 0.65 : H * 0.45, k, delta);
    // Leggera inclinazione verso il puntatore per dare profondità
    if (!reduce) {
      root.current.rotation.y = MathUtils.damp(root.current.rotation.y, pointer.x * 0.25, 4, delta);
      root.current.rotation.x = MathUtils.damp(root.current.rotation.x, -pointer.y * 0.12, 4, delta);
    }
  });

  // Solo il mouse apre col passaggio; col touch si usa il tap
  const hoverHandlers = {
    onPointerOver: e => {
      if (e.nativeEvent.pointerType !== 'mouse') return;
      setOpen(true);
    },
    onPointerOut: e => {
      if (e.nativeEvent.pointerType !== 'mouse') return;
      scheduleClose();
    },
  };

  const zoneTop = H + TAB + LIFT + rows * ROW + 0.2;

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[2, 4, 5]} intensity={2.2} />
      <directionalLight position={[-3, 1, 2]} intensity={0.5} />

      {/* Cartella + etichetta centrate sullo schermo */}
      <group position={[0, -CENTER_Y * scale, 0]} scale={scale}>
        <group ref={root} {...hoverHandlers} onPointerMissed={() => setOpen(false)}>
          {/* Zona invisibile sopra la cartella: tiene aperto mentre il mouse va verso le note */}
          {open && (
            <mesh position={[0, (H + zoneTop) / 2, 0.3]}>
              <planeGeometry args={[spread * 2 + 0.4, zoneTop - H]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          )}

          <group
            onClick={e => {
              // Il clic su una nota che sta davanti alla cartella è della nota
              if (e.intersections[0]?.object.userData.note) return;
              setOpen(!state.current.open);
            }}
            onPointerOver={() => setHovering(true)}
            onPointerOut={() => setHovering(false)}
          >
            <mesh geometry={backGeo} rotation-x={BACK_ANGLE}>
              <meshStandardMaterial color={COLORS.back} roughness={0.7} toneMapped={false} />
            </mesh>

            <mesh ref={paper} position={[0, H * 0.45, 0.03]} rotation-x={BACK_ANGLE}>
              <boxGeometry args={[W * 0.84, H * 0.5, 0.01]} />
              <meshStandardMaterial color={COLORS.paper} roughness={0.9} />
            </mesh>

            <group ref={front} position-z={0.07} rotation-x={REST_ANGLE}>
              <mesh geometry={frontGeo}>
                <meshStandardMaterial color={COLORS.front} roughness={0.55} toneMapped={false} />
              </mesh>
            </group>

            <Text position={[0, LABEL_Y, 0.1]} fontSize={LABEL_SIZE} color={COLORS.label} anchorX="center" anchorY="top">
              {label}
            </Text>
          </group>

          {items.map((item, i) => (
            <Note
              key={item.id}
              item={item}
              index={i}
              count={items.length}
              target={pos[i]}
              state={state}
              reduce={reduce}
              onSelect={onSelect}
              setHovering={setHovering}
            />
          ))}
        </group>
      </group>
    </>
  );
}

export default FolderFloat3D;
