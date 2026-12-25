import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import { Color, Euler, MathUtils, Mesh, Quaternion, Vector3 } from 'three';
import { orbitPoint } from '../flower/place.js';
import { TEXT } from './font.js';
import { spring, springBack } from './motion.js';
import { pill } from './shapes.js';

// Un progetto: una targhetta che esce dalla cartella, sale girando come la galassia all'arrivo e va
// al suo posto sull'orbita attorno al fiore. Presa segue il puntatore (drag), e lasciata ci torna a
// molla.

const HEIGHT = 0.3;
const FONT = 0.13;
const COLORS = { plate: '#dddddd', ink: '#0a0a0a', hover: '#7c4dff', hoverInk: '#ffffff' };

export const DRAG_FROM = 5; // px: da qui una pressione diventa un trascinamento
const FLY = {
  stagger: 0.09, // secondi tra una e l'altra (rientrano al contrario e più in fretta)
  out: [44, 10.5], // molla per uscire e per rientrare (vedi motion.js)
  back: [70, 16],
  swirl: 1.5, // di quanto gira mentre sale (radianti)
  lift: 0.42, // quanto passa più in alto
};
// size: grandezza sugli schermi larghi e su quelli stretti · perspective: quanto della prospettiva si
// vede (1: tutta; con meno quelle in fondo sono solo un po' più piccole) · dim: quanto sono più scure
// quelle in fondo · turn: di quanto guardano verso fuori, come su una giostra (radianti)
const SEAT = { size: [1.15, 0.85], perspective: 0.55, dim: 0.65, turn: 0.2, held: 1.12, hover: 1.07 };
const RETURN = [110, 9]; // la molla con cui torna al suo posto

const noRaycast = () => null;
const { lerp, damp } = MathUtils;
const seat = new Vector3();
const path = new Vector3();
const target = new Vector3();
const tilt = new Quaternion();
const euler = new Euler();
const plateColor = new Color(COLORS.plate);
const hoverColor = new Color(COLORS.hover);

// item: il progetto · index, count: quale, di quanti · place: ref (vedi place.js) · stage: ref che
// scrive la cartella a ogni fotogramma, { open, since (secondi da quando si è aperta o chiusa),
// angle (dell'orbita), held (la nota presa: { id, point, moved }) } · hovered: è sotto il puntatore
// (lo dice lei stessa alla cartella, con onHover)
function Note({ item, index, count, place, stage, still, hovered, onHover, onGrab, onSelect }) {
  const group = useRef();
  const plate = useRef();
  const material = useRef();
  const motion = useRef({ x: 0, v: 0, out: false, size: 1, tint: 0 });
  const away = useRef({ x: new Vector3(), v: new Vector3() }); // spostamento dal suo posto, nel mondo
  // Larga quanto il testo, a occhio
  const geometry = useMemo(() => pill(0.32 + item.title.length * FONT * 0.56, HEIGHT), [item.title]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock, camera }, delta) => {
    const g = group.current;
    const m = motion.current;
    const pl = place.current;
    const { open, since, angle, held } = stage.current;

    // Tocca a lei: escono in ordine, rientrano in ordine inverso
    if (since > (open ? index : (count - 1 - index) * 0.4) * FLY.stagger) m.out = open;
    const p = still ? (m.x = Number(m.out)) : spring(m, m.out ? 1 : 0, delta, ...(m.out ? FLY.out : FLY.back));
    g.visible = (p > 0.02 || m.out) && pl.shown;
    // Fino a metà strada non risponde al puntatore, e dentro la cartella non lo deve fermare
    plate.current.raycast = p > 0.5 ? Mesh.prototype.raycast : noRaycast;
    if (!g.visible) return;

    // Il suo posto sull'orbita (equidistanti; la prima parte davanti) e la strada per arrivarci:
    // dalla bocca della cartella, su e in fuori, girando
    const a = angle - Math.PI / 2 + (index / count) * Math.PI * 2;
    const left = 1 - Math.min(p, 1);
    orbitPoint(pl, a - FLY.swirl * left * left, path).sub(pl.ring.center).multiplyScalar(p);
    seat.copy(pl.position).sub(pl.ring.center).multiplyScalar(left * left);
    path.add(seat).add(pl.ring.center);
    path.y += FLY.lift * Math.sin(Math.PI * Math.min(1, Math.max(0, p)) ** 0.7);

    const mine = held?.id === item.id && held.moved;
    const s = away.current;
    if (mine) {
      s.x.lerp(target.copy(held.point).sub(path), 1 - Math.exp(-delta * 30));
      s.v.set(0, 0, 0);
    } else if (still) {
      s.x.set(0, 0, 0);
    } else if (s.x.lengthSq() > 1e-8 || s.v.lengthSq() > 1e-8) {
      springBack(s, delta, ...RETURN);
    }
    // Fluttua appena, ognuna col suo ritmo
    const float = still ? 0 : p * 0.014 * Math.sin(clock.elapsedTime * 1.1 + index * 1.7);
    g.position.copy(path).add(s.x);
    g.position.y += float;

    // Rivolta verso di noi, un po' girata verso fuori; in volo si piega nella curva
    euler.set(0, SEAT.turn * Math.cos(a) * Math.min(p, 1) * (mine ? 0.3 : 1), 0.5 * left * left);
    g.quaternion.copy(camera.quaternion).multiply(tilt.setFromEuler(euler));
    const near = (camera.position.distanceTo(g.position) / camera.position.distanceTo(pl.ring.center)) ** (1 - SEAT.perspective);
    m.size = damp(m.size, mine ? SEAT.held : hovered ? SEAT.hover : 1, 12, delta);
    g.scale.setScalar(pl.scale * lerp(SEAT.size[0], SEAT.size[1], pl.narrow) * near * m.size * lerp(0.35, 1, Math.min(p, 1.1)));

    m.tint = damp(m.tint, hovered || mine ? 1 : 0, 14, delta);
    material.current.color.lerpColors(plateColor, hoverColor, m.tint).multiplyScalar(lerp(lerp(SEAT.dim, 1, (1 - Math.sin(a)) / 2), 1, m.tint));
  });

  // Se due si sovrappongono risponde solo quella davanti, quella della prima intersezione (la
  // targhetta o la sua scritta, segnate entrambe con userData.note)
  const isFront = e => e.intersections[0]?.object.userData.note === item.id;

  return (
    <group ref={group} visible={false}>
      {/* Niente stopPropagation: in R3F fa uscire il mouse dalla cartella dietro */}
      <mesh
        ref={plate}
        geometry={geometry}
        userData={{ note: item.id }}
        onPointerMove={e => onHover(item.id, isFront(e))}
        onPointerOut={() => onHover(item.id, false)}
        onPointerDown={e => {
          if (isFront(e) && stage.current.open) onGrab(item.id, e);
        }}
        onClick={e => {
          // Un trascinamento non è un clic
          if (e.delta <= DRAG_FROM && isFront(e) && stage.current.open) onSelect(item);
        }}
      >
        <meshStandardMaterial ref={material} color={COLORS.plate} roughness={0.45} />
      </mesh>
      <Suspense fallback={null}>
        <Text
          {...TEXT}
          position={[0, 0, 0.03]}
          userData={{ note: item.id }}
          fontSize={FONT}
          color={hovered ? COLORS.hoverInk : COLORS.ink}
          // Il nero sul chiaro, sfumato nella luce vera, si assottiglia: un filo di contorno lo compensa
          outlineWidth={hovered ? 0 : '2.2%'}
          outlineColor={COLORS.ink}
          anchorX="center"
          anchorY="middle"
        >
          {item.title}
        </Text>
      </Suspense>
    </group>
  );
}

export default Note;
