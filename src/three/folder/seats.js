import { Euler, MathUtils, Vector3 } from 'three';

// Dove stanno i progetti usciti dalla cartella, e la strada per arrivarci. Se c'è spazio di lato
// girano in tondo attorno al fiore (inOrbit). Sui telefoni l'orbita non ci sta: salgono in colonna
// sopra la cartella, appena a ventaglio come le pile del Dock, e lasciano il fiore in vista (inFan).
//
// Scrivono in seat, per il progetto index di count uscito di p (0: nella cartella, 1: al suo posto):
// position, nel mondo · tilt, di quanto è girato rispetto a chi guarda · size e light, quanto è grande
// e quanta luce prende.

const { clamp, degToRad, lerp } = MathUtils;
const DOCK = 0.35; // quanto è piccolo dentro la cartella

export const createSeat = () => ({ position: new Vector3(), tilt: new Euler(), size: 1, light: 1 });

// L'orbita. size: grandezza sugli schermi larghi e su quelli stretti · swirl: di quanto girano mentre
// escono (radianti) · lift: quanto passano più in alto · perspective: quanto della prospettiva si vede
// (1: tutta; con meno quelli in fondo sono solo un po' più piccoli) · dim: quanto sono più scuri quelli
// in fondo · turn: di quanto guardano verso fuori, come su una giostra (radianti)
const ORBIT = { size: [1.15, 0.85], swirl: 1.5, lift: 0.42, perspective: 0.55, dim: 0.65, turn: 0.2 };
const side = new Vector3();

// angle: di quanto ha girato l'orbita. Equidistanti; il primo parte davanti
export function inOrbit(seat, place, index, count, p, angle, camera) {
  const { center } = place.ring;
  const a = angle - Math.PI / 2 + (index / count) * Math.PI * 2;
  const left = 1 - Math.min(p, 1);
  // Dalla bocca della cartella, su e in fuori, girando
  orbitPoint(place.ring, a - ORBIT.swirl * left * left, seat.position).sub(center).multiplyScalar(p);
  seat.position.add(side.copy(place.position).sub(center).multiplyScalar(left * left)).add(center);
  seat.position.y += ORBIT.lift * Math.sin(Math.PI * clamp(p, 0, 1) ** 0.7);
  // Rivolto verso di noi, un po' girato verso fuori; in volo si piega nella curva
  seat.tilt.set(0, ORBIT.turn * Math.cos(a) * Math.min(p, 1), 0.5 * left * left);
  const near = (camera.position.distanceTo(seat.position) / camera.position.distanceTo(center)) ** (1 - ORBIT.perspective);
  seat.size = lerp(...ORBIT.size, place.narrow) * near * lerp(DOCK, 1, Math.min(p, 1.1));
  seat.light = lerp(ORBIT.dim, 1, (1 - Math.sin(a)) / 2);
}

// Il punto dell'orbita (place.ring) all'angolo a, nel mondo: -π/2 è quello davanti, più vicino a noi;
// poi l'angolo cresce verso destra, il fondo e la sinistra
function orbitPoint({ center, right, depth, radius }, a, out) {
  return out.copy(center).addScaledVector(right, Math.cos(a) * radius).addScaledVector(depth, Math.sin(a) * radius);
}

// Il ventaglio, in unità della cartella: un arco che parte dritto. top: la cima della cartella (e
// un filo d'aria) · step: da un progetto all'altro · half: mezza altezza del progetto · lean: di quanto
// piega a ogni passo (radianti)
const FAN = { size: 0.94, top: 0.47, step: 0.38, half: 0.142, lean: degToRad(1.7) };
const HEADER = [84, 98]; // px: in alto ci sono il nome e i contatti, più alti oltre i 480 px (vedi Profile.css)
const TOWARD = new Vector3(0, 0, 1);
const at = new Vector3();

// Quanto può essere grande il ventaglio per stare tra la cartella e l'intestazione (fino a 1) ·
// width, height: dello schermo, in px
export function fanSize(place, count, camera, { width, height }) {
  at.copy(place.position).project(camera);
  const above = ((1 - at.y) / 2) * height - HEADER[width > 480 ? 1 : 0];
  const distance = -at.copy(place.position).applyMatrix4(camera.matrixWorldInverse).z;
  const unit = (place.scale * height) / (2 * Math.tan(degToRad(camera.fov / 2)) * distance);
  return clamp((above / unit - FAN.top) / (FAN.step * (count - 1) + 2 * FAN.half), 0.55, 1);
}

// size: da fanSize · sway: di quanto è piegato adesso tutto il ventaglio (radianti)
export function inFan(seat, place, index, p, size, sway, camera) {
  const angle = FAN.lean * index;
  const radius = (FAN.step * size) / FAN.lean;
  seat.position.set(radius * (1 - Math.cos(angle)), FAN.top + FAN.half * size + radius * Math.sin(angle), 0.03);
  seat.position.applyAxisAngle(TOWARD, -sway).multiplyScalar(place.scale * p);
  seat.position.applyQuaternion(camera.quaternion).add(place.position);
  seat.tilt.set(0, 0, -(angle + sway) * p);
  seat.size = FAN.size * size * lerp(DOCK, 1, Math.min(p, 1.1));
  seat.light = 1;
}
