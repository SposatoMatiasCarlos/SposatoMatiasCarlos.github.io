// Il passo: se la scheda grafica non riesce a stare dietro allo schermo la scena si disegna con meno
// pixel, e poi si ingrandisce (vedi Effects.jsx). Si guarda quanto durano i fotogrammi, a gruppi: uno
// lungo ogni tanto non conta. Se con meno pixel non va più svelta non dipende da quelli (un telefono in
// risparmio energetico si ferma da solo a 30 fotogrammi al secondo): si torna come prima, e dopo due
// prove andate a vuoto si smette.
const GROUP = { frames: 16, seconds: 0.6 }; // un gruppo: tanti fotogrammi, o quelli che stanno in questo tempo
const SLOW = 1 / 50; // secondi: più lenti di così, per due gruppi di fila, sono troppo lenti
const GOOD = 1 / 75; // quanto dovrebbero durare, con un po' di margine sui 60 al secondo
const LEAST = 0.55;
const WORTH = 0.9; // con meno pixel devono durare al massimo così, rispetto a prima, se no non è servito

// share: quanta parte dei pixel si disegna, in larghezza e in altezza. Resta da una pagina all'altra
export const pace = { share: 1 };
let group = [];
let slow = 0; // gruppi lenti di fila
let trial = null; // com'era prima di togliere pixel: { share, usual }
let trials = 2;

const total = list => list.reduce((sum, x) => sum + x, 0);

// Quanti pixel si disegnano per ogni px CSS
export const density = gl => gl.getPixelRatio() * pace.share;

// A ogni fotogramma, mentre le cose si muovono: a scena ferma un cambio si vedrebbe. delta: quanto è
// durato (secondi)
export function keepPace(delta) {
  if (trials === 0 || delta > 1) return;
  group.push(delta);
  if (group.length < GROUP.frames && total(group) < GROUP.seconds) return;
  // La media, senza i più lunghi (due su sedici)
  const most = group.sort((a, b) => a - b).slice(0, Math.ceil(group.length * 0.87));
  const usual = total(most) / most.length;
  group = [];
  if (trial && usual > trial.usual * WORTH) {
    pace.share = trial.share;
    trials--;
    slow = 0;
    trial = null;
    return;
  }
  trial = null;
  slow = usual > SLOW ? slow + 1 : 0;
  if (slow < 2 || pace.share === LEAST) return;
  slow = 0;
  trial = { share: pace.share, usual };
  pace.share = Math.max(LEAST, pace.share * Math.sqrt(GOOD / usual));
}
