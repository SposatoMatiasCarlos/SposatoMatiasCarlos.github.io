// Shader di <StippleSpace>: una galassia a spirale di puntini attorno alla cartella, su fondo nero.
// Due passate:
// - GALAXY: le stelle della galassia, che girano attorno al nucleo, sommate in una texture
//   grande quanto la griglia dei puntini (un texel per cella): quanta luce c'è in ogni cella.
// - SKY: tutto lo schermo diviso in celle. Per ogni cella la luce della galassia e del nucleo
//   (attorno alla cartella) si confronta con una soglia a rumore blu: se la supera, la cella ha
//   un puntino, più grande dove c'è più luce. Così anche la galassia è fatta di puntini sulla
//   griglia, come il resto. Ci sono poi stelle di sfondo, stelle a quattro punte, comete,
//   satelliti e stelle cadenti (dove e quando, lo decide events.js).
// Coordinate: px reali con y verso il basso. Il disco della galassia è schiacciato
// (inclinazione) e ruotato sullo schermo (angolo), con la cartella al centro.

import { FLARES } from './events.js';

export const SPARKLES = 4;
// Zone sgombre per le scritte: quella sotto la cartella e quelle delle cartelle delle categorie
export const LABELS = 6;
// Onde di luce che possono attraversare la galassia insieme (una per canale libero della texture
// della galassia, il verde e il blu), e quanti secondi dura ognuna
export const PULSES = 2;
export const PULSE_LIFE = 0.9;
// Velocità del fronte dell'onda, in raggi della galassia al secondo: con lui arriva anche il
// nuovo colore dei bordi della galassia
export const PULSE_SPEED = 1.6;

export const SKY_VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

export const SKY_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 uRes;
uniform float uCell;
uniform float uTime;
uniform float uReveal;
uniform vec3 uBg;
uniform vec3 uDot;
uniform vec3 uEdgeFrom;   // colore dei puntini ai bordi della galassia prima dell'ultimo cambio
uniform vec3 uEdgeTo;     // e dopo (quello della cartella aperta), che arriva dal nucleo
uniform float uEdgeFront; // fin dove è arrivato il colore nuovo, in raggi della galassia
uniform sampler2D uGalaxy; // luce della galassia per cella (passata GALAXY)
uniform vec2 uGrid;       // colonne e righe della griglia
uniform vec2 uCenter;     // nucleo della galassia (il centro della cartella)
uniform vec4 uLabels[${LABELS}]; // centro e semiassi delle scritte: lì la galassia si dirada (semiasse 0 = nessuna)
uniform vec3 uDisk;       // coseno dell'inclinazione, angolo sullo schermo, raggio della galassia
uniform float uGlow;      // luce del nucleo: cresce quando la cartella si apre
uniform vec3 uPulseColors[${PULSES}]; // colori delle onde di luce (vedi GALAXY_VERT)
uniform vec4 uSparkles[${SPARKLES}]; // x, y, lunghezza dei raggi, fase
uniform vec4 uMeteor;     // stella cadente: testa x, y, angolo della direzione, intensità (0 = nessuna)
uniform float uMeteorLen; // lunghezza della scia
uniform vec4 uComet;      // cometa: testa x, y, angolo della direzione, intensità (0 = nessuna)
uniform float uCometLen;  // lunghezza della coda
uniform vec3 uSatellite;  // satellite: x, y, luce (0 = nessuno)
uniform vec4 uFlares[${FLARES}];     // stelle che si accendono: x, y, lunghezza dei raggi, (non usato)

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Interleaved gradient noise: soglie distribuite in modo uniforme, senza grumi
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

// Cometa: una testa luminosa e una coda che si allarga e si spegne dietro di lei
float comet(vec2 c) {
  if (uComet.w <= 0.0) return 0.0;
  vec2 dir = vec2(cos(uComet.z), sin(uComet.z));
  vec2 v = c - uComet.xy;
  float behind = -dot(v, dir);
  float across = v.x * dir.y - v.y * dir.x;
  float head = exp(-dot(v, v) / (uCell * uCell * 7.0));
  float k = behind / uCometLen;
  float width = uCell * (1.6 + 6.0 * k);
  float tail = behind > 0.0 && k < 1.0 ? (1.0 - k) * exp(-across * across / (width * width)) : 0.0;
  return (head + tail * 0.85) * uComet.w;
}

// Un puntino tondo di raggio r centrato in c, sfumato sul bordo
float disc(vec2 p, vec2 c, float r) {
  return 1.0 - smoothstep(r - 0.8, r + 0.8, length(p - c));
}

// Distanza dal nucleo nel piano del disco, in raggi della galassia
float diskRadius(vec2 c) {
  vec2 d = c - uCenter;
  float cr = cos(uDisk.y);
  float sr = sin(uDisk.y);
  d = vec2(d.x * cr + d.y * sr, (-d.x * sr + d.y * cr) / uDisk.x);
  return length(d) / uDisk.z;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 cell = floor(p / uCell);
  vec2 cc = (cell + 0.5) * uCell;
  vec2 center = cc + (vec2(hash(cell), hash(cell + 31.7)) - 0.5) * uCell * 0.2;

  // Nucleo: un bagliore stretto attorno alla cartella, schiacciato come il disco, più forte
  // quando la cartella è aperta (il resto del nucleo lo fanno le stelle della galassia)
  float r = diskRadius(center);
  float tone = exp(-r * r * 140.0) * (0.55 + 0.4 * uGlow) * uReveal;
  // Galassia: la luce delle sue stelle in questa cella, con una saturazione morbida. Nel verde e
  // nel blu c'è la parte di quella luce che viene dalle due onde di luce (vedi GALAXY_VERT): i
  // puntini dove è buona parte della luce prendono il colore dell'onda, gli altri restano bianchi
  vec4 stars = texture2D(uGalaxy, (cell + 0.5) / uGrid);
  float galaxy = stars.r;
  tone = max(tone, 1.0 - exp(-galaxy * 2.6));
  vec2 tint = galaxy > 0.0 ? smoothstep(0.15, 0.45, stars.gb / galaxy) : vec2(0.0);
  // Cometa
  tone = max(tone, comet(center));
  // Dietro le scritte ("projects" e i nomi delle categorie) pochi puntini, così si leggono
  for (int i = 0; i < ${LABELS}; i++) {
    vec4 label = uLabels[i];
    if (label.z > 0.0) tone *= smoothstep(0.75, 1.35, length((center - label.xy) / label.zw));
  }

  float ink = 0.0;
  if (tone > ign(cell)) {
    float radius = uCell * mix(0.22, 0.46, tone);
    ink = 1.0 - smoothstep(radius - 0.8, radius + 0.8, length(p - center));
  }

  // Stelle a quattro punte: due file di puntini sulla riga e sulla colonna del centro,
  // che si rimpiccioliscono verso le punte; la lunghezza dei raggi pulsa piano
  for (int i = 0; i < ${SPARKLES}; i++) {
    vec4 s = uSparkles[i];
    vec2 d = abs(cc - s.xy);
    float len = s.z * (0.75 + 0.25 * sin(uTime * 1.1 + s.w * 6.2832)) * uReveal;
    float along = d.y < uCell * 0.5 ? d.x : d.x < uCell * 0.5 ? d.y : 1e5;
    float f = 1.0 - along / max(len, 1.0);
    if (f > 0.0) {
      float rr = uCell * mix(0.1, 0.48, f * f);
      ink = max(ink, 1.0 - smoothstep(rr - 0.8, rr + 0.8, length(p - cc)));
    }
  }

  // Stelle che si accendono per un attimo: una piccola croce di puntini, come quelle fisse
  for (int i = 0; i < ${FLARES}; i++) {
    vec4 s = uFlares[i];
    if (s.z <= 0.0) continue;
    vec2 sc = (floor(s.xy / uCell) + 0.5) * uCell;
    vec2 d = abs(cc - sc);
    float along = d.y < uCell * 0.5 ? d.x : d.x < uCell * 0.5 ? d.y : 1e5;
    float f = 1.0 - along / max(s.z, 1.0);
    if (f > 0.0) ink = max(ink, disc(p, cc, uCell * mix(0.1, 0.48, f * f)));
  }

  // Satellite: un solo puntino che avanza di cella in cella e lampeggia
  if (uSatellite.z > 0.0) {
    ink = max(ink, disc(p, (floor(uSatellite.xy / uCell) + 0.5) * uCell, uCell * 0.42 * uSatellite.z));
  }

  // Stella cadente: una scia di puntini che si rimpiccioliscono dietro la testa
  if (uMeteor.w > 0.0) {
    vec2 dir = vec2(cos(uMeteor.z), sin(uMeteor.z));
    vec2 v = cc - uMeteor.xy;
    float behind = -dot(v, dir);
    float across = abs(v.x * dir.y - v.y * dir.x);
    if (behind > 0.0 && behind < uMeteorLen && across < uCell * 0.5) {
      float f = 1.0 - behind / uMeteorLen;
      float rr = uCell * mix(0.08, 0.46, f * f) * uMeteor.w;
      ink = max(ink, 1.0 - smoothstep(rr - 0.8, rr + 0.8, length(p - cc)));
    }
  }

  // Stelle di sfondo: un puntino isolato qua e là, al centro di una cella
  vec2 sg = floor(p / (uCell * 24.0));
  float pick = hash(sg + 3.7);
  if (pick > 0.75) {
    vec2 star = (floor((sg + vec2(hash(sg), hash(sg + 9.1))) * 24.0) + 0.5) * uCell;
    float twinkle = 0.6 + 0.4 * sin(uTime * (0.7 + pick) + pick * 50.0);
    ink = max(ink, disc(p, star, uCell * (0.22 + 0.2 * hash(sg + 5.3)) * twinkle) * uReveal);
  }
  // E un secondo strato di stelline più piccole e fitte, che pulsano più piano
  vec2 tg = floor(p / (uCell * 10.0));
  float tiny = hash(tg + 41.3);
  if (tiny > 0.84 && tone < 0.05) {
    vec2 star = (floor((tg + vec2(hash(tg + 2.2), hash(tg + 7.7))) * 10.0) + 0.5) * uCell;
    float twinkle = 0.5 + 0.5 * sin(uTime * (0.4 + tiny) + tiny * 90.0);
    ink = max(ink, disc(p, star, uCell * 0.2 * twinkle) * uReveal);
  }

  // Verso il bordo i puntini prendono il colore dei bordi: dietro il fronte quello nuovo
  vec3 edge = mix(uEdgeTo, uEdgeFrom, smoothstep(uEdgeFront - 0.15, uEdgeFront, r));
  vec3 color = mix(uDot, edge, smoothstep(0.3, 1.0, r));
  color = mix(color, uPulseColors[0], tint.x);
  color = mix(color, uPulseColors[1], tint.y);
  gl_FragColor = vec4(mix(uBg, color, ink), 1.0);
}
`;

// Stelle della galassia: aStar = raggio (in raggi della galassia), angolo, spessore, grandezza in px
export const GALAXY_VERT = `
attribute vec4 aStar;
uniform vec2 uGrid;     // colonne e righe della griglia (la texture in cui si disegna)
uniform float uCell;    // px reali per cella
uniform float uSplat;   // grandezza della luce diffusa di una stella nella griglia, in celle
uniform vec2 uCenter;
uniform float uScale;   // px reali per raggio della galassia
uniform float uSpin;    // quanto ha girato la galassia
uniform float uCosI;    // inclinazione del disco
uniform float uSinI;
uniform float uRoll;    // angolo del disco sullo schermo
uniform float uTime;
uniform float uReveal;
uniform float uGlow;    // luce del nucleo: con la cartella aperta le stelle vicine si accendono
uniform float uPulses[${PULSES}]; // secondi da quando sono partite le onde di luce (negativo: nessuna)
varying float vLight;
varying vec2 vPulse;    // la luce delle due onde su questa stella

// Onda di luce partita t secondi fa, su una stella a distanza r dal nucleo: il fronte corre dal
// nucleo verso il bordo e la stella si accende e si spegne morbida mentre le passa sopra. Così
// l'onda passa per il rigonfiamento e corre lungo i bracci, solo dove ci sono le stelle, e si
// affievolisce verso il bordo
float wave(float t, float r) {
  if (t < 0.0) return 0.0;
  float d = r - t * ${PULSE_SPEED.toFixed(2)};
  return exp(-d * d / 0.02) * (1.0 - smoothstep(0.45, ${PULSE_LIFE.toFixed(2)}, t));
}

void main() {
  float a = aStar.y + uSpin;
  vec2 g = vec2(cos(a), sin(a)) * aStar.x;
  vec2 q = vec2(g.x, g.y * uCosI + aStar.z * uSinI);
  float c = cos(uRoll);
  float s = sin(uRoll);
  vec2 px = uCenter + vec2(q.x * c - q.y * s, q.x * s + q.y * c) * uScale;
  // Nella texture una cella è un texel, con la riga 0 in cima come nella passata SKY
  vec2 cell = px / uCell;
  gl_Position = vec4(cell / uGrid * 2.0 - 1.0, 0.0, 1.0);
  // Le stelle grandi restano puntini netti (una cella); le altre lasciano una macchia di luce
  // diffusa che si somma con quella delle vicine e fa da mezzatinta per il dithering
  float bright = step(2.4, aStar.w);
  gl_PointSize = mix(uSplat, 1.0, bright);

  // Le stelle grandi sono le più luminose; tutte pulsano appena, e all'inizio si accendono dal centro
  float seed = fract(aStar.y * 7.31 + aStar.x * 13.7);
  float twinkle = 0.8 + 0.2 * sin(uTime * (0.8 + seed * 1.6) + seed * 40.0);
  vLight = mix(0.3, 1.0, bright) * twinkle * smoothstep(aStar.x - 0.12, aStar.x + 0.04, uReveal * 1.15);
  vLight *= 1.0 + uGlow * 0.8 * (1.0 - smoothstep(0.05, 0.45, aStar.x));
  // Le onde di luce accendono appena una stella su tre (e le poche grandi), del loro colore
  // (lo mette la passata SKY): poca luce in più, così cambia il colore più che i puntini
  float pick = max(bright, step(0.66, fract(seed * 61.7)));
  vPulse = vec2(wave(uPulses[0], aStar.x), wave(uPulses[1], aStar.x)) * 0.4 * pick;
  vLight += vPulse.x + vPulse.y;
}
`;

// Ogni stella lascia una macchia morbida di luce, che si somma a quella delle altre: nel rosso
// tutta la luce, nel verde e nel blu quella delle due onde
export const GALAXY_FRAG = `
precision mediump float;
varying float vLight;
varying vec2 vPulse;

void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = d > 1.0 ? 0.0 : exp(-d * d * 2.5);
  gl_FragColor = vec4(vLight * a, vPulse * a, 1.0);
}
`;
