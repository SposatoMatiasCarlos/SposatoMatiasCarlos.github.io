// L'arrivo della rosa, dalla galassia al bocciolo, in un gesto solo: il disco gira sempre più svelto
// e si chiude come una campanula, il centro per primo e i bordi dietro; nella sua luce si formano i
// petali, che stanno ancora girando e chiudendosi; poi la rotazione si spegne, mentre il fiore si apre.
//
// Tutto dipende dal tempo (secondi dall'inizio) e da o, dove sta un punto tra la base dei petali (0)
// e le punte (1): nella galassia è quanto sta lontano dal centro. Punti vicini si muovono insieme, e
// le stelle, la luce del disco e i petali seguono le stesse regole (CLOSING, per shaders.js).

// La rotazione attorno all'asse. idle: quella della galassia, all'inizio (parte di speed) · up: quando
// accelera, e in quanto · down: quando si spegne, e in quanto · lag: di quanti secondi le punte seguono
// la base: finché gira, i bracci si avvolgono e i petali si torcono · start: com'è girata la galassia
// all'inizio (radianti)
const SPIN = { speed: 4.4, idle: 0.07, up: [1.3, 0.24], down: [2.25, 0.5], lag: 0.36, start: -1.9 };
// Quando si chiude il disco: il centro, il bordo quanto dopo, in quanto
const CLOSE = { from: 0.5, lag: 0.45, takes: 1.8 };
// Quando escono dalla luce i petali e il gambo: la parte attorno al perno, quanto dopo a ogni unità di
// distanza, in quanto
const GROW = { petals: [1.75, 0.35, 0.8], stem: [2.2, 0.35, 0.9] };
// Da quando a quando la rosa si sta formando, ed è un po' trasparente (il gambo è lungo 4)
export const FORMING = [GROW.petals[0], GROW.stem[0] + GROW.stem[1] * 4 + GROW.stem[2] + 0.1];
// Il nucleo della galassia, che resta acceso dentro il bocciolo: quanta luce fa, quando si accende
// raccogliendosi, quando si spegne
export const CORE = { light: 1.25, on: [1.2, 2.1], off: [2.2, 3.6] };
// I petali cominciano ad aprirsi al secondo from. Fino ad allora si stanno ancora chiudendo, con la
// galassia: come aprirsi, ma al contrario, dal punto a cui arrivano in ajar secondi, in takes secondi
const BLOOM = { from: 2.8, ajar: 0.5, takes: 1.1 };

const f = x => x.toFixed(4);
const { speed, idle, up, down, lag, start } = SPIN;

// Da quanto si aprono i petali (secondi, vedi uBloom in shaders.js)
export function blooming(t) {
  if (t > BLOOM.from) return t - BLOOM.from;
  const left = Math.min(1, (BLOOM.from - t) / BLOOM.takes);
  return BLOOM.ajar * left * left * (3 - 2 * left);
}

// Di quanto la rotazione è ancora indietro al secondo t (radianti): arriva a 0 e ci resta
export function spin(t) {
  const left = ([when, takes]) => takes * Math.log1p(Math.exp((when - t) / takes));
  return speed * ((1 - idle) * left(up) - left(down));
}

export const CLOSING = /* glsl */ `
uniform float uClock; // secondi dall'inizio dell'arrivo
const float FIRST = ${f(start)};
const float LANDED = ${f(CLOSE.from + CLOSE.lag + CLOSE.takes + 0.25)}; // sono arrivate tutte le stelle
const float SWALLOWED = ${f(GROW.stem[0] - 0.1)}; // il nucleo ha preso quelle del gambo
const vec3 GROW_PETALS = vec3(${GROW.petals.map(f).join(', ')});
const vec3 GROW_STEM = vec3(${GROW.stem.map(f).join(', ')});
float spin(float t) {
  return ${f(-speed * down[1])} * log(1.0 + exp((${f(down[0])} - t) / ${f(down[1])})) + ${f(speed * (1 - idle) * up[1])} * log(1.0 + exp((${f(up[0])} - t) / ${f(up[1])}));
}
float whirl(float o) {
  return spin(uClock - ${f(lag)} * o);
}
vec3 turned(vec3 v, float angle) {
  float c = cos(angle);
  float s = sin(angle);
  return vec3(c * v.x - s * v.z, v.y, s * v.x + c * v.z);
}
// A che punto è un punto del disco (0: nella galassia, 1: sul fiore), a distanza rn dal centro. Il
// bordo non si chiude tutto insieme, ma a onde che seguono i bracci (x: l'angolo da un braccio), come
// una stoffa
float closed(float o, float rn, float x) {
  float late = smoothstep(0.1, 0.9, rn) * smoothstep(1.2, 2.1, uClock) * (0.12 * sin(2.0 * x + 0.6) + 0.05 * sin(3.0 * x - 1.1));
  return clamp((uClock - ${f(CLOSE.from)} - ${f(CLOSE.lag)} * o - late) / ${f(CLOSE.takes)}, 0.0, 1.0);
}
// Il suo viaggio visto di lato (distanza dall'asse, altezza dal perno dei petali): si avvicina al
// perno e intanto si alza, da piatto a dove deve stare, come un petalo che si chiude
vec2 fold(float from, vec2 to, float q) {
  float near = length(to);
  float k = smoothstep(0.0, 1.0, pow(q, 1.15));
  float reach = exp(mix(log(from + 0.05), log(near + 0.05), k)) - 0.05;
  float a = atan(to.y, to.x) * smoothstep(0.1, 1.0, q);
  return reach * vec2(cos(a), sin(a));
}
// Quanto c'è già un punto del fiore, a distanza d dal perno (0-1)
float grown(float d, vec3 grow) {
  return smoothstep(0.0, grow.z, uClock - grow.x - grow.y * d);
}
`;
