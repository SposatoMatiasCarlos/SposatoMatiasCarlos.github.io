import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import { Color, MathUtils, Mesh, Quaternion, Vector3 } from 'three';
import { TEXT } from './font.js';
import { spring, springBack } from './motion.js';
import { createSeat, inFan, inOrbit } from './seats.js';
import { pill } from './shapes.js';

// Un progetto: una targhetta che esce dalla cartella e va al suo posto (seats.js): sull'orbita attorno
// al fiore, o sui telefoni in colonna sopra la cartella. Presa segue il puntatore (drag), e lasciata
// ci torna a molla.

const HEIGHT = 0.3;
const FONT = 0.13;
const COLORS = { plate: '#dddddd', ink: '#0a0a0a', hover: '#7c4dff', hoverInk: '#ffffff' };

export const DRAG_FROM = 5; // px: da qui una pressione diventa un trascinamento
const FLY = {
  stagger: 0.09, // secondi tra una e l'altra (rientrano al contrario e più in fretta)
  out: [44, 10.5], // molla per uscire e per rientrare (vedi motion.js)
  back: [70, 16],
};
const GROW = { held: 1.12, hover: 1.07 };
const RETURN = [110, 9]; // la molla con cui torna al suo posto

const noRaycast = () => null;
const { lerp, damp } = MathUtils;
const seat = createSeat();
const target = new Vector3();
const tilt = new Quaternion();
const plateColor = new Color(COLORS.plate);
const hoverColor = new Color(COLORS.hover);

// item: il progetto · index, count: quale, di quanti · place: ref (vedi place.js) · stage: ref che
// scrive la cartella a ogni fotogramma, { open, since (secondi da quando si è aperta o chiusa),
// angle (dell'orbita), fan e sway (del ventaglio; fan 0: girano nell'orbita), held (la nota presa:
// { id, point, moved }) } · hovered: è sotto il puntatore (lo dice lei stessa alla cartella, con
// onHover) · onWritten: la sua scritta è pronta
function Note({ item, index, count, place, stage, still, hovered, onWritten, onHover, onGrab, onSelect }) {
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
    const { open, since, angle, fan, sway, held } = stage.current;

    // Tocca a lei: escono in ordine e rientrano in ordine inverso, più in fretta. Nel ventaglio esce
    // per prima quella che va più in alto, così non si scavalcano
    const turn = open === (fan > 0) ? count - 1 - index : index;
    if (since > turn * (open ? 1 : 0.4) * FLY.stagger) m.out = open;
    const p = still ? (m.x = Number(m.out)) : spring(m, m.out ? 1 : 0, delta, ...(m.out ? FLY.out : FLY.back));
    g.visible = (p > 0.02 || m.out) && pl.shown;
    // Fino a metà strada non risponde al puntatore, e dentro la cartella non lo deve fermare
    plate.current.raycast = p > 0.5 ? Mesh.prototype.raycast : noRaycast;
    if (!g.visible) return;

    if (fan) inFan(seat, pl, index, p, fan, sway, camera);
    else inOrbit(seat, pl, index, count, p, angle, camera);

    const mine = held?.id === item.id && held.moved;
    const s = away.current;
    if (mine) {
      s.x.lerp(target.copy(held.point).sub(seat.position), 1 - Math.exp(-delta * 30));
      s.v.set(0, 0, 0);
    } else if (still) {
      s.x.set(0, 0, 0);
    } else if (s.x.lengthSq() > 1e-8 || s.v.lengthSq() > 1e-8) {
      springBack(s, delta, ...RETURN);
    }
    g.position.copy(seat.position).add(s.x);
    // Fuori dal suo posto passa davanti alle altre: un po' più vicina a chi guarda, senza spostarsi sullo schermo
    const lift = Math.min(s.x.length() * 0.5, 0.1);
    if (lift > 0) g.position.add(target.copy(camera.position).sub(g.position).setLength(lift));
    // Sull'orbita fluttua appena, ognuna col suo ritmo (il ventaglio si muove tutto insieme, con sway)
    if (!fan && !still) g.position.y += p * 0.014 * Math.sin(clock.elapsedTime * 1.1 + index * 1.7);
    if (mine) seat.tilt.y *= 0.3;
    g.quaternion.copy(camera.quaternion).multiply(tilt.setFromEuler(seat.tilt));
    m.size = damp(m.size, mine ? GROW.held : hovered ? GROW.hover : 1, 12, delta);
    g.scale.setScalar(pl.scale * seat.size * m.size);

    m.tint = damp(m.tint, hovered || mine ? 1 : 0, 14, delta);
    material.current.color.lerpColors(plateColor, hoverColor, m.tint).multiplyScalar(lerp(seat.light, 1, m.tint));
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
          onSync={onWritten}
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
