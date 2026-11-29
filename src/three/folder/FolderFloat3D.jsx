import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Text, useCursor } from '@react-three/drei';
import { AlwaysDepth, LessEqualDepth, MathUtils, Mesh, Vector3 } from 'three';
import { FOLDER_FONT } from './font.js';
import { folderBack, pill, roundedRect } from './shapes.js';

// Versione 3D di "Folder Float" (reactbits.dev/micro/folder-float):
// una cartella che si apre e si chiude con un clic (o un tap) e da cui
// le note escono a molla, restando a fluttuare sopra di essa.
// Con le categorie (categories) ne escono prima delle cartelle più piccole, una per categoria e
// ognuna del suo colore: quella scelta si posa sulla cartella grande, che ne prende il colore, e
// da lì escono le sue note, mentre la scritta sotto diventa il percorso (projects / systems).
// Un clic in un punto vuoto o sulla cartella grande torna indietro di un livello.
// Se nessuno la apre, dopo qualche secondo accenna ad aprirsi, una volta sola (vedi HINT).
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

// Cartelle delle categorie: grandezza rispetto alla cartella grande, distanza e grandezza della
// scritta sotto, spazio tra l'una e l'altra e tra le righe, quanto si socchiudono sotto il puntatore
const SUB = 0.6;
const SUB_LABEL_GAP = 0.05;
const SUB_FONT = 0.1;
const SUB_SPACING = 0.16;
const SUB_ROW = 0.68;
const PEEK = MathUtils.degToRad(12);

// Passaggi tra i livelli, in secondi. Scelta una categoria, la sua cartella parte appena dopo che
// le altre hanno cominciato a rientrare e in MERGE secondi si posa sulla cartella grande; quando
// è arrivata escono le note. Tornando indietro rientrano le note, poi riescono le cartelle
const MERGE = 0.45;
const MERGE_DELAY = 0.06;
const NOTES_DELAY = MERGE_DELAY + MERGE;
const FOLDERS_DELAY = 0.14;

// Accenno ad aprirsi, perché si capisca che la cartella si apre (sul telefono non c'è il cursore
// che cambia): se resta chiusa per `at` secondi, contati solo mentre si vede, sale di `lift`,
// socchiude il fronte di `angle` e alza un po' il foglio, con una piccola molla; dopo `up`
// secondi torna giù. Una volta per visita: `hinted` vale anche tornando alla Home.
const HINT = { at: 4, up: 0.4, length: 1.6, lift: 0.06, angle: MathUtils.degToRad(10), paper: H * 0.08 };
let hinted = false;

// Colori delle cartelle (retro e fronte), delle loro note sotto il puntatore (pillola e scritta)
// e dei bordi della galassia mentre la cartella è aperta (edge, pallido: da chiusa i bordi hanno
// l'azzurro di partenza, dotOuter in src/data/background.js).
// La cartella grande è blue, le categorie scelgono il loro in src/data/projects.js. I materiali
// delle cartelle sono senza tone mapping, che spegnerebbe i colori
const PALETTES = {
  blue: { back: '#2b93e0', front: '#6ccbff', hover: '#0a84ff', ink: '#ffffff', edge: '#afd9f4' },
  violet: { back: '#8b5cf6', front: '#b99aff', hover: '#7c4dff', ink: '#ffffff', edge: '#cbaff4' },
  green: { back: '#1f9e5a', front: '#6ee7a0', hover: '#12924a', ink: '#ffffff', edge: '#aff4cc' },
  amber: { back: '#f08c1a', front: '#ffb84d', hover: '#f59e0b', ink: '#111111', edge: '#f4d6af' },
  pink: { back: '#e0488d', front: '#ff9fcb', hover: '#e5397f', ink: '#ffffff', edge: '#f4afd1' },
};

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

// Larghezza di una cartella di categoria: la cartella o la sua scritta, se è più larga
const folderWidth = label => Math.max(W * SUB, label.length * SUB_FONT * 0.5);

// Divide gli oggetti nel minor numero di righe che stanno nello spazio (max), con larghezze
// il più possibile uguali: va a capo quando la riga è più vicina alla media senza l'oggetto dopo
function splitRows(widths, max, gap) {
  const total = widths.reduce((sum, w) => sum + w + gap, -gap);
  for (let count = Math.max(1, Math.ceil(total / max)); ; count++) {
    const target = total / count;
    const rows = [[]];
    let width = 0;
    widths.forEach((w, i) => {
      const next = width + (width ? gap : 0) + w;
      if (width && (next > max || next - target > target - width)) {
        rows.push([]);
        width = 0;
      }
      rows[rows.length - 1].push(i);
      width += (width ? gap : 0) + w;
    });
    if (rows.length <= count) return rows;
  }
}

// Dispone gli oggetti su righe ordinate sopra la cartella (dal basso verso l'alto): righe
// bilanciate e centrate, oggetti dritti e alla stessa distanza. y: altezza della prima riga
function arrange(widths, spread, gap, y, row) {
  const pos = [];
  splitRows(widths, spread * 2, gap).forEach((line, ri) => {
    let x = -line.reduce((sum, i) => sum + widths[i] + gap, -gap) / 2;
    line.forEach(i => {
      pos[i] = { w: widths[i], x: x + widths[i] / 2, y: y + ri * row };
      x += widths[i] + gap;
    });
  });
  return pos;
}

// Delle note conta il centro della pillola, delle cartelle la base, con la scritta sotto.
// Le cartelle stanno in caselle larghe uguali (quanto la scritta più lunga), come le icone del
// Finder: così sono equidistanti e, se sono dispari, quella di mezzo sta sopra la cartella grande
const notesLayout = (notes, spread) =>
  arrange(notes.map(note => pillWidth(note.title)), spread, GAP, H + TAB + LIFT + PILL_H / 2, ROW);
const foldersLayout = (categories, spread) => {
  const width = Math.max(...categories.map(c => folderWidth(c.label)));
  return arrange(categories.map(() => width), spread, SUB_SPACING, H + TAB + LIFT + SUB_LABEL_GAP + SUB_FONT, SUB_ROW);
};

// Molla smorzata: con poco smorzamento supera il bersaglio e rimbalza
function stepSpring(s, target, delta, damping) {
  const k = 180;
  const dt = Math.min(delta, 1 / 30) / 2;
  for (let n = 0; n < 2; n++) {
    s.v += (k * (target - s.x) - damping * s.v) * dt;
    s.x += s.v * dt;
  }
}

// Molla di una nota o di una cartella di categoria: va a 1 quando è il suo turno di uscire (out),
// a 0 quando è quello di rientrare. Esce in ordine, rientra in ordine inverso e più rapida;
// finché non è il suo turno continua a fare quello che faceva
function stepOut(s, out, index, count, st, now, delta, reduce) {
  const start = out ? st.enterAt + index * STAGGER : st.changedAt + (count - 1 - index) * STAGGER * 0.5;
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

const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// Tempo della cartella, in secondi: quello dell'orologio di R3F, che però riparte da zero quando
// la scena si ferma e riprende (dietro una scheda aperta, vedi HomeScene). Qui invece riprende da
// dove era, così le note, le cartelle posate e gli altri tempi restano com'erano. clock.elapsedTime
// non cambia durante un fotogramma: tutte le parti della cartella vedono lo stesso tempo
function folderTime(clock, time) {
  const raw = clock.elapsedTime;
  if (raw < time.raw) time.offset += time.raw - raw;
  time.raw = raw;
  return raw + time.offset;
}

// Quanto la cartella della categoria `id` si è posata sulla cartella grande: 0 al suo posto,
// 1 posata (allora sparisce, e la cartella grande ha preso il suo colore)
function mergeAt(st, id, now, reduce) {
  const m = st.merges[id];
  if (!m) return 0;
  const t = reduce ? Number(now >= m.at) : (now - m.at) / MERGE;
  if (t >= 1) return m.to;
  return t <= 0 ? m.from : m.from + (m.to - m.from) * easeInOut(t);
}

// Zona che lo sfondo lascia sgombra attorno alla scritta di una cartella di categoria (vedi
// StippleSpace): centro e semiassi in px CSS dall'alto, proiettati dalla cartella così la seguono
// mentre esce, fluttua e si inclina. Proporzioni come per la scritta sotto la cartella grande
// (src/data/background.js): semiassi 0.82 volte la larghezza e il corpo, centro delle lettere
// 0.86 corpi sotto il loro bordo alto. amount (0-1) la fa crescere insieme alla scritta
const probe = new Vector3();
function labelZone(group, width, amount, camera, size) {
  const y = -SUB_LABEL_GAP - 0.86 * SUB_FONT;
  const toScreen = (x, ly) => {
    probe.set(x, ly, 0.06);
    group.localToWorld(probe).project(camera);
    return [((probe.x + 1) / 2) * size.width, ((1 - probe.y) / 2) * size.height];
  };
  group.updateWorldMatrix(true, false);
  const [cx, cy] = toScreen(0, y);
  const [ex] = toScreen(0.82 * width, y);
  const [, ey] = toScreen(0, y + 0.82 * SUB_FONT);
  return [cx, cy, Math.abs(ex - cx) * amount, Math.abs(cy - ey) * amount];
}

function Note({ item, category, index, count, target, palette, state, time, reduce, onSelect, setHovering }) {
  const group = useRef();
  const mesh = useRef();
  const spring = useRef({ x: 0, v: 0 });
  const [hovered, setHovered] = useState(false);
  const geometry = useMemo(() => pill(target.w, PILL_H), [target.w]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }, delta) => {
    const g = group.current;
    const st = state.current;
    const now = folderTime(clock, time.current);
    // Fuori quando la cartella è aperta sulla sua categoria (o, senza categorie, quando è aperta)
    const goal = stepOut(spring.current, st.open && st.category === category, index, count, st, now, delta, reduce);
    const p = spring.current.x;

    // Nascosta quando è dentro la cartella, e fino a metà strada non risponde al mouse
    g.visible = p > 0.01 || goal > 0;
    mesh.current.raycast = p > 0.5 ? Mesh.prototype.raycast : noRaycast;

    // Parte da dentro la cartella (dietro il fronte) e sale nella posizione finale;
    // poi fluttuano tutte insieme, piano, così il gruppo resta ordinato
    const drift = reduce ? 0 : Math.sin(now * 1.4) * 0.02 * p;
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
          const st = state.current;
          if (e.intersections[0]?.object.userData.note === item.id && st.open && st.category === category) onSelect(item);
        }}
      >
        <meshStandardMaterial color={hovered ? palette.hover : COLORS.item} roughness={0.45} />
      </mesh>
      <Suspense fallback={null}>
        <Text
          {...TEXT}
          position={[0, 0, 0.03]}
          userData={{ note: item.id }}
          fontSize={FONT}
          color={hovered ? palette.ink : COLORS.ink}
          anchorX="center"
          anchorY="middle"
        >
          {item.title}
        </Text>
      </Suspense>
    </group>
  );
}

// Cartella di una categoria: esce dalla cartella grande come le note e, scelta, ci si posa sopra
// diventando grande quanto lei (vedi mergeAt). Puntatore e clic li prende un rettangolo invisibile
// davanti a cartella e scritta, così rispondono anche gli spazi tra un pezzo e l'altro
function CategoryFolder({ category, index, count, target, palette, geometry, state, time, reduce, onZone, onOpen, setHovering }) {
  const group = useRef();
  const body = useRef();
  const front = useRef();
  const paper = useRef();
  const label = useRef();
  const hit = useRef();
  const spring = useRef({ x: 0, v: 0 });
  const textWidth = useRef(category.label.length * SUB_FONT * 0.5); // stimata, poi misurata da troika
  const [hovered, setHovered] = useState(false);
  const top = SUB * (H + TAB);
  const bottom = SUB_LABEL_GAP + SUB_FONT;
  useEffect(() => () => onZone?.(index, null), [onZone, index]);

  useFrame(({ clock, camera, size }, delta) => {
    const g = group.current;
    const st = state.current;
    const now = folderTime(clock, time.current);
    const out = st.open && st.category === null;
    // Quella scelta resta fuori: da lì si posa sulla cartella grande
    const goal = stepOut(spring.current, out || st.category === category.id, index, count, st, now, delta, reduce);
    const p = spring.current.x;
    const m = mergeAt(st, category.id, now, reduce);

    // Rientrando rimpicciolisce e sparisce appena è dentro, senza indugiare nella cartella aperta
    g.visible = (p > 0.05 || goal > 0) && m < 1;
    hit.current.raycast = out && p > 0.5 ? Mesh.prototype.raycast : noRaycast;

    // Mentre si posa sulla cartella grande, o ne riparte, le sta davanti anche dove il fronte
    // aperto sporge: si disegna dopo di lei senza guardare la profondità (retro, foglio e fronte,
    // in quest'ordine)
    const onTop = m > 0;
    if (onTop !== g.userData.onTop) {
      g.userData.onTop = onTop;
      body.current.traverse(o => {
        if (!o.isMesh) return;
        o.renderOrder = onTop ? 10 + o.userData.layer : 0;
        o.material.depthFunc = onTop ? AlwaysDepth : LessEqualDepth;
      });
    }

    // Sotto il puntatore si ingrandisce un po' e si socchiude
    const hover = MathUtils.damp(g.userData.hover ?? 0, hovered && out ? 1 : 0, 12, delta);
    g.userData.hover = hover;

    // Come le note: da dentro la cartella grande al suo posto, dove fluttua. Scelta, va da lì al
    // posto della cartella grande, appena davanti, e con la sua grandezza
    const { lerp } = MathUtils;
    const drift = reduce ? 0 : Math.sin(now * 1.4) * 0.02 * p;
    g.position.set(
      lerp(lerp(target.x * 0.15, target.x, p), 0, m),
      lerp(lerp(H * 0.15, target.y, p) + drift, 0, m),
      lerp(lerp(0.06, 0.35, p), 0.012, m),
    );
    g.scale.setScalar(lerp(lerp(0.3, 1, Math.min(Math.max(p, 0), 1.2)) * (1 + 0.06 * hover), 1 / SUB, m));
    front.current.rotation.x = lerp(REST_ANGLE + hover * PEEK, OPEN_ANGLE, m);
    paper.current.position.y = lerp(H * (0.45 + 0.08 * hover), H * 0.65, m);
    // La scritta compare quando la cartella è quasi fuori e svanisce mentre si posa; lo sfondo le
    // tiene attorno una zona sgombra, che cresce e cala con lei
    const shown = MathUtils.clamp((p - 0.6) / 0.3, 0, 1) * (1 - Math.min(m / 0.3, 1));
    if (label.current) label.current.fillOpacity = shown; // la scritta c'è quando c'è il font
    if (onZone) onZone(index, g.visible && shown > 0 ? labelZone(g, textWidth.current, shown, camera, size) : null);
  });

  return (
    <group ref={group} visible={false}>
      <group ref={body} scale={SUB}>
        <mesh geometry={geometry.back} rotation-x={BACK_ANGLE} raycast={noRaycast} userData={{ layer: 0 }}>
          <meshStandardMaterial color={palette.back} roughness={0.7} toneMapped={false} />
        </mesh>
        <mesh ref={paper} position={[0, H * 0.45, 0.03]} rotation-x={BACK_ANGLE} raycast={noRaycast} userData={{ layer: 1 }}>
          <boxGeometry args={[W * 0.84, H * 0.5, 0.01]} />
          <meshStandardMaterial color={COLORS.paper} roughness={0.9} />
        </mesh>
        <group ref={front} position-z={0.07} rotation-x={REST_ANGLE}>
          <mesh geometry={geometry.front} raycast={noRaycast} userData={{ layer: 2 }}>
            <meshStandardMaterial color={palette.front} roughness={0.55} toneMapped={false} />
          </mesh>
        </group>
      </group>
      <Suspense fallback={null}>
        <Text
          {...TEXT}
          ref={label}
          position={[0, -SUB_LABEL_GAP, 0.06]}
          fontSize={SUB_FONT}
          color={COLORS.label}
          fillOpacity={0}
          anchorX="center"
          anchorY="top"
          raycast={noRaycast}
          onSync={mesh => {
            const bounds = mesh.textRenderInfo?.blockBounds;
            if (bounds) textWidth.current = bounds[2] - bounds[0];
          }}
        >
          {category.label}
        </Text>
      </Suspense>
      <mesh
        ref={hit}
        position={[0, (top - bottom) / 2, 0.2]}
        userData={{ note: `category:${category.id}` }}
        onPointerMove={e => {
          setHovered(e.intersections[0]?.object === hit.current);
          setHovering(true);
        }}
        onPointerOut={() => {
          setHovered(false);
          setHovering(false);
        }}
        onClick={e => {
          if (e.intersections[0]?.object === hit.current) onOpen(category.id);
        }}
      >
        <planeGeometry args={[target.w + 0.1, top + bottom + 0.1]} />
        <meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
}

// items: le note; con categories ([{ id, label, color }]) ogni nota va nella sua (item.category).
// onOpenChange(open): avvisa quando si apre o si chiude (lo sfondo ci accende la sua luce).
// onLabelChange(ratio): larghezza della scritta sotto la cartella rispetto a quella di label,
// che cambia quando diventa un percorso (lo sfondo le tiene attorno una zona sgombra).
// onLabelZone(index, zone): a ogni fotogramma, la zona sgombra attorno alla scritta della
// cartella di categoria index (vedi labelZone), o null quando la scritta non si vede.
// onPulse(color): quando si apre una cartella, col suo colore (lo sfondo fa partire un'onda di
// luce): la cartella grande quando si apre, quella di una categoria quando ci si è posata sopra
// onEdge(color): il colore dei bordi della galassia per la cartella aperta (null: quello di partenza)
// onReady(): una volta, quando la cartella è stata disegnata con la sua scritta (o dopo un secondo,
// se il font tarda): da lì la scena si può mostrare
function FolderFloat3D({
  items,
  categories,
  label = 'projects',
  onSelect,
  onOpenChange,
  onLabelChange,
  onLabelZone,
  onPulse,
  onEdge,
  onReady,
}) {
  const viewport = useThree(s => s.viewport);
  const [hovering, setHovering] = useState(false);
  // category: la categoria aperta (null: le cartelle delle categorie, o le note se non ce ne sono).
  // enterAt: quando comincia a uscire quello che si vede al nuovo livello. merges: vedi mergeAt
  const state = useRef({ open: false, category: null, changedAt: 0, enterAt: 0, merges: {} });
  const [category, setCategory] = useState(null); // la stessa, per la scritta
  const lastClick = useRef(null);
  const root = useRef();
  const front = useRef();
  const paper = useRef();
  const backMat = useRef();
  const frontMat = useRef();
  const tint = useRef(null); // la categoria di cui la cartella grande ha il colore
  const edgeShown = useRef(null); // il colore chiesto per i bordi della galassia (vedi onEdge)
  const labelBase = useRef(0); // larghezza della scritta label, misurata
  const ready = useRef({ since: null, label: false, sent: false }); // vedi onReady
  const hint = useRef({ shown: 0, x: 0, v: 0 }); // secondi in vista e molla dell'accenno
  const clock = useThree(s => s.clock);
  const time = useRef({ raw: 0, offset: 0 }); // vedi folderTime
  useCursor(hovering);

  const reduce = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);

  // Su schermi stretti rimpicciolisce tutto (ma non troppo) e stringe le righe di note
  const scale = Math.min(1, viewport.width / 3.2);
  const spread = Math.min(2.2, (viewport.width / scale) / 2 - 0.3);

  // Le note divise per categoria, ognuna con la sua disposizione (senza categorie: tutte insieme),
  // e le cartelle delle categorie
  const grouped = Boolean(categories?.length);
  const sets = useMemo(() => {
    const keys = grouped ? categories.map(c => c.id) : [null];
    return keys.map(key => {
      const notes = key === null ? items : items.filter(item => item.category === key);
      return { key, notes, pos: notesLayout(notes, spread) };
    });
  }, [items, categories, grouped, spread]);
  const folderPos = useMemo(() => (grouped ? foldersLayout(categories, spread) : []), [categories, grouped, spread]);
  const paletteOf = id => PALETTES[categories?.find(c => c.id === id)?.color] ?? PALETTES.blue;

  useEffect(() => {
    if (!grouped || !import.meta.env.DEV) return;
    const ids = new Set(categories.map(c => c.id));
    items
      .filter(item => !ids.has(item.category))
      .forEach(item => console.warn(`FolderFloat3D: "${item.id}" non è in nessuna categoria e non si vede`));
  }, [items, categories, grouped]);

  const backGeo = useMemo(() => folderBack(W, H, R, TAB), []);
  const frontGeo = useMemo(() => roundedRect(W, H * 0.76, R), []);
  const geometry = useMemo(() => ({ back: backGeo, front: frontGeo }), [backGeo, frontGeo]);
  useEffect(
    () => () => {
      backGeo.dispose();
      frontGeo.dispose();
    },
    [backGeo, frontGeo],
  );

  // Porta la cartella a un livello: chiusa, aperta sulle categorie (next null) o su una categoria
  const setView = (open, next = null) => {
    const st = state.current;
    if (st.open === open && st.category === next) return;
    const now = folderTime(clock, time.current);
    const merges = { ...st.merges };
    // La cartella della categoria che si lascia torna al suo posto, quella scelta si posa
    if (st.category !== null && st.category !== next) {
      merges[st.category] = { from: mergeAt(st, st.category, now, reduce), to: 0, at: now + FOLDERS_DELAY };
    }
    if (next !== null) merges[next] = { from: mergeAt(st, next, now, reduce), to: 1, at: now + MERGE_DELAY };
    const enterAt = now + (!st.open ? 0 : next !== null ? NOTES_DELAY : FOLDERS_DELAY);
    state.current = { open, category: next, changedAt: now, enterAt, merges };
    setCategory(next);
    if (st.open !== open) onOpenChange?.(open);
    if (open && !st.open) onPulse?.(PALETTES.blue.front);
  };

  // Indietro di un livello: dalla categoria alle categorie, da lì si chiude
  const goUp = () => {
    if (state.current.category !== null) setView(true);
    else setView(false);
  };

  const openCategory = id => {
    const st = state.current;
    if (st.open && st.category === null) setView(true, id);
  };

  // La scritta, che dentro una categoria diventa il percorso, e la sua larghezza misurata da troika
  const current = grouped ? categories.find(c => c.id === category) : null;
  const text = current ? `${label} / ${current.label}` : label;
  const onLabelSync = mesh => {
    const bounds = mesh.textRenderInfo?.blockBounds;
    if (!bounds) return;
    const width = bounds[2] - bounds[0];
    if (mesh.text === label) labelBase.current = width;
    if (labelBase.current) onLabelChange?.(width / labelBase.current);
    ready.current.label = true;
  };

  useFrame(({ pointer }, delta) => {
    const st = state.current;
    const isOpen = st.open;
    const k = reduce ? 1000 : 9;
    const now = folderTime(clock, time.current);

    // Pronta da mostrare (vedi onReady): la cartella si disegna da questo fotogramma, la scritta
    // quando troika l'ha impaginata
    const r = ready.current;
    if (!r.sent) {
      r.since ??= now;
      if (r.label || now - r.since > 1) {
        r.sent = true;
        onReady?.();
      }
    }

    // Accenno (vedi HINT). Niente se la cartella è già stata aperta, se il puntatore ci è sopra
    // prima del momento (l'ha già trovata) o se il sistema chiede meno movimento
    let peek = 0;
    if (!hinted) {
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

    // Il colore è quello della categoria la cui cartella ci si è posata sopra, se c'è: cambia
    // mentre quella la copre, così il passaggio non si vede
    let tinted = null;
    for (const id in st.merges) if (mergeAt(st, id, now, reduce) >= 1) tinted = id;
    if (tinted !== tint.current) {
      tint.current = tinted;
      const palette = paletteOf(tinted);
      backMat.current.color.set(palette.back);
      frontMat.current.color.set(palette.front);
      // Si è appena posata la cartella di una categoria, o si è tornati dalla categoria alla
      // cartella grande (che torna blue): parte l'onda del suo colore
      if (tinted !== null || st.open) onPulse?.(palette.front);
    }

    // Bordi della galassia: il colore pallido della cartella aperta (quella grande o la
    // categoria), che arriva con l'onda; da chiusa tornano al colore di partenza
    const edge = st.open ? paletteOf(tinted).edge : null;
    if (edge !== edgeShown.current) {
      edgeShown.current = edge;
      onEdge?.(edge);
    }

    // Il fronte si piega in avanti, il foglio sale
    front.current.rotation.x = MathUtils.damp(front.current.rotation.x, isOpen ? OPEN_ANGLE : REST_ANGLE + peek * HINT.angle, k, delta);
    paper.current.position.y = MathUtils.damp(paper.current.position.y, isOpen ? H * 0.65 : H * 0.45 + peek * HINT.paper, k, delta);
    root.current.position.y = MathUtils.damp(root.current.position.y, peek * HINT.lift, 20, delta);
    // Leggera inclinazione verso il puntatore per dare profondità
    if (!reduce) {
      root.current.rotation.y = MathUtils.damp(root.current.rotation.y, pointer.x * 0.25, 4, delta);
      root.current.rotation.x = MathUtils.damp(root.current.rotation.x, -pointer.y * 0.12, 4, delta);
    }
  });

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[2, 4, 5]} intensity={2.2} />
      <directionalLight position={[-3, 1, 2]} intensity={0.5} />

      {/* Cartella + etichetta centrate sullo schermo */}
      <group position={[0, -CENTER_Y * scale, 0]} scale={scale}>
        <group ref={root} onPointerMissed={goUp}>
          <group
            onClick={e => {
              // R3F chiama il gestore una volta per ogni pezzo della cartella sotto il puntatore
              // (fronte, foglio, retro): conta solo la prima, se no due pezzi la riaprono e richiudono
              if (lastClick.current === e.nativeEvent) return;
              lastClick.current = e.nativeEvent;
              // Il clic su una nota o una cartella che sta davanti è suo
              if (e.intersections[0]?.object.userData.note) return;
              if (state.current.open) goUp();
              else setView(true);
            }}
            onPointerOver={() => setHovering(true)}
            onPointerOut={() => setHovering(false)}
          >
            <mesh geometry={backGeo} rotation-x={BACK_ANGLE}>
              <meshStandardMaterial ref={backMat} color={PALETTES.blue.back} roughness={0.7} toneMapped={false} />
            </mesh>

            <mesh ref={paper} position={[0, H * 0.45, 0.03]} rotation-x={BACK_ANGLE}>
              <boxGeometry args={[W * 0.84, H * 0.5, 0.01]} />
              <meshStandardMaterial color={COLORS.paper} roughness={0.9} />
            </mesh>

            <group ref={front} position-z={0.07} rotation-x={REST_ANGLE}>
              <mesh geometry={frontGeo}>
                <meshStandardMaterial ref={frontMat} color={PALETTES.blue.front} roughness={0.55} toneMapped={false} />
              </mesh>
            </group>

            <Suspense fallback={null}>
              <Text
                {...TEXT}
                position={[0, LABEL_Y, 0.1]}
                fontSize={LABEL_SIZE}
                color={COLORS.label}
                anchorX="center"
                anchorY="top"
                onSync={onLabelSync}
              >
                {text}
              </Text>
            </Suspense>
          </group>

          {grouped &&
            categories.map((c, i) => (
              <CategoryFolder
                key={c.id}
                category={c}
                index={i}
                count={categories.length}
                target={folderPos[i]}
                palette={paletteOf(c.id)}
                geometry={geometry}
                state={state}
                time={time}
                reduce={reduce}
                onZone={onLabelZone}
                onOpen={openCategory}
                setHovering={setHovering}
              />
            ))}

          {sets.map(set =>
            set.notes.map((item, i) => (
              <Note
                key={item.id}
                item={item}
                category={set.key}
                index={i}
                count={set.notes.length}
                target={set.pos[i]}
                palette={paletteOf(set.key)}
                state={state}
                time={time}
                reduce={reduce}
                onSelect={onSelect}
                setHovering={setHovering}
              />
            )),
          )}
        </group>
      </group>
    </>
  );
}

export default FolderFloat3D;
