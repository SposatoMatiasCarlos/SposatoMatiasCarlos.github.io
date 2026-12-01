import { Quaternion, Vector3 } from 'three';

// Il posto della cartella nel fiore: lo scrive FlowerWorld a ogni fotogramma, lo legge
// FolderFloat3D. Mentre il fiore si apre la cartella si compone da un vortice di punti che sale
// dal cuore del fiore (gather), e dietro di loro diventa solida, dal basso (solid).
// ring: l'orbita attorno al fiore dove girano i progetti (vedi orbitPoint)
export function createPlace() {
  return {
    position: new Vector3(), // centro della cartella nel mondo
    quaternion: new Quaternion(), // rivolta verso la telecamera
    scale: 1, // unità del mondo per unità della cartella
    shown: false, // c'è (da quando il fiore comincia ad aprirsi)
    heart: new Vector3(), // il cuore del fiore, nel mondo: da lì partono i punti
    gather: 0, // quanto sono andati avanti i punti, dal cuore alla faccia della cartella (0-1)
    solid: 0, // quanto della cartella c'è già (0-1: si riempie a grani, dal basso)
    reveal: 0, // quanto si vede la sua scritta (0-1): compare quando la cartella c'è
    interactive: false, // si può aprire (a fiore aperto)
    // centro, verso destra (lungo 1) e verso il fondo, raggio: nel mondo
    ring: { center: new Vector3(), right: new Vector3(1, 0, 0), depth: new Vector3(0, 0, -1), radius: 0 },
    narrow: 0, // 1 sugli schermi stretti (i telefoni in verticale), 0 su quelli larghi
  };
}

// Il punto dell'orbita all'angolo a, nel mondo: -π/2 è quello davanti, più vicino a noi; poi
// l'angolo cresce verso destra, il fondo e la sinistra
export function orbitPoint(place, a, out) {
  const { center, right, depth, radius } = place.ring;
  return out.copy(center).addScaledVector(right, Math.cos(a) * radius).addScaledVector(depth, Math.sin(a) * radius);
}
