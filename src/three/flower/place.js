import { Quaternion, Vector3 } from 'three';

// Quello che il fiore e la cartella si dicono a ogni fotogramma. Il fiore (FlowerWorld) scrive
// dove sta la cartella e quanto si è composta; la cartella (FolderFloat3D) dice con tell se è
// aperta e se si sta trascinando un progetto.
export function createPlace() {
  let written;
  const ready = new Promise(resolve => (written = resolve));
  return {
    // Dal fiore. Mentre si apre, la cartella si compone da un vortice di punti che sale dal suo
    // cuore (gather), e dietro di loro diventa solida, dal basso (solid)
    position: new Vector3(), // centro della cartella nel mondo
    quaternion: new Quaternion(), // rivolta verso la telecamera
    scale: 1, // unità del mondo per unità della cartella
    shown: false, // c'è (da quando il fiore comincia ad aprirsi)
    heart: new Vector3(), // il cuore del fiore, nel mondo: da lì partono i punti
    gather: 0, // quanto sono andati avanti i punti, dal cuore alla faccia della cartella (0-1)
    solid: 0, // quanto della cartella c'è già (0-1: si riempie a grani, dal basso)
    reveal: 0, // quanto si vede la sua scritta (0-1): compare quando la cartella c'è
    interactive: false, // si può aprire (a fiore aperto)
    // L'orbita attorno al fiore dove girano i progetti (vedi src/three/folder/seats.js): centro, verso
    // destra (lungo 1), verso il fondo, raggio
    ring: { center: new Vector3(), right: new Vector3(1, 0, 0), depth: new Vector3(0, 0, -1), radius: 0 },
    narrow: 0, // 1 sugli schermi stretti (i telefoni in verticale), 0 su quelli larghi
    fan: false, // invece di girare nell'orbita salgono a ventaglio sopra la cartella

    // Dalla cartella
    ready, // promessa: le sue scritte sono pronte (lo dice chiamando written), e il fiore può partire
    written,
    open: null, // aperta: il colore che prendono i petali. Chiusa: null
    grabbing: false, // si sta trascinando un progetto (intanto la telecamera sta ferma)
    tell(news) {
      Object.assign(this, news);
    },
  };
}
