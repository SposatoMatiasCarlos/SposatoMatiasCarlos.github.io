// Sfondo della Home, disegnato da <StippleSpace> (src/components/StippleSpace):
// una galassia a spirale di puntini che gira attorno alla cartella dei progetti, su fondo nero.
// Le sue stelle vengono disegnate sulla stessa griglia di puntini del resto del cielo.
// Gli oggetti stanno qui, fuori dal componente, così non ricreano la scena a ogni render.

// Dove sta la cartella 3D sullo schermo, con gli stessi numeri di HomeScene e FolderFloat3D:
// camera a 6.5 unità con fov 40, cartella larga 0.7 unità e rimpicciolita sugli schermi stretti,
// il corpo un po' sopra il centro e la scritta "projects" sotto. Se cambiano là, vanno cambiati
// anche qui. label: centro e semiassi della zona della scritta, che lo sfondo lascia sgombra.
// Il centro è quello delle lettere come appaiono sullo schermo (misurato), 0.4 sotto il centro:
// così la scritta sta in mezzo al vuoto e non sul suo bordo basso. rx è per "projects": quando
// la scritta diventa un percorso (projects / systems) lo sfondo lo allarga in proporzione.
// FOLDER_SIZE: quanto è grande la cartella rispetto alla sua misura di partenza (la usa anche
// FolderFloat3D)
export const FOLDER_SIZE = 0.65;

const folder = (width, height) => {
  const units = 2 * 6.5 * Math.tan((20 * Math.PI) / 180); // altezza visibile in unità three.js
  const unit = (height / units) * Math.min(1, (units * width) / height / 3.2) * FOLDER_SIZE; // px per unità
  return {
    x: width / 2,
    y: height / 2 - 0.125 * unit,
    size: 0.7 * unit,
    label: { x: width / 2, y: height / 2 + 0.4 * unit, rx: 0.4 * unit, ry: 0.105 * unit },
  };
};

export const background = {
  bg: '#000000', // fondo
  dot: '#f2f1ec', // puntini
  dotOuter: '#c8d4f0', // puntini ai bordi della galassia, appena più freddi
  cell: 2.8, // distanza tra i puntini in px
  folder,
  // Galassia: il nucleo è la cartella. stars: stelle su uno schermo grande (meno su quelli piccoli),
  // twist: quanto si avvolgono i bracci (radianti dal centro al bordo), period: secondi per un giro.
  // radius: raggio in frazione della larghezza dello schermo, tilt: inclinazione del disco
  // (0 = visto di fronte, 90 = di taglio), roll: angolo sullo schermo; in gradi
  galaxy: {
    stars: 16000,
    arms: 2,
    twist: 5.5,
    period: 480,
    landscape: { radius: 0.4, tilt: 56, roll: -14 },
    portrait: { radius: 0.8, tilt: 52, roll: -62 },
  },
};
