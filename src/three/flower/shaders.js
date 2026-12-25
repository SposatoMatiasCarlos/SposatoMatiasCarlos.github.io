// Shader del fiore (vedi FlowerWorld.jsx). Si disegna in tre passi:
// 1. POSE: a ogni fotogramma, dove sta ogni vertice della mesh, la sua normale e la luce che
//    rimanda, scritti in tre piccole texture (un texel per vertice). Qui i petali si aprono.
// 2. PETALS: la superficie dei petali, delle foglie e del gambo, che legge da lì.
// 3. GRAINS: i grani di luce sparsi sulla superficie, che leggono da lì anche loro. Prima di
//    comporre il fiore ognuno è una stella di una galassia, che ci arriva girando a spirale.
// E, finché la galassia c'è, DISC: la luce diffusa del suo disco, che si avvolge con le stelle.
// Mentre il fiore si compone la superficie esce dove i grani sono già arrivati.

import { CLOSING } from './arrival.js';
import { GALAXY_RADIUS, ORDER, SPIRAL } from './grains.js';

// La rosa (PETALS: ha petali con una cerniera) arriva come dice arrival.js. L'ibisco, mosso da ossa, ha
// un arrivo suo: un punto del fiore (order, vedi grains.js) parte a START * order, in parti di uForm, e
// ci mette JOURNEY
const ARRIVAL = /* glsl */ `
#ifdef PETALS
${CLOSING}
#else
uniform float uForm; // quanto si è composto (0-1.1)
const float START = 0.5;
const float JOURNEY = 0.44;
#endif
`;

// La galassia, uguale per le stelle e per la luce del disco. rn: raggio, in raggi della galassia
const WHIRL = /* glsl */ `
const float LANE = ${SPIRAL.lane.toFixed(3)};
// I due bracci, spirali logaritmiche: il loro angolo a ogni raggio
float spiral(float rn) {
  return -${SPIRAL.wind.toFixed(3)} * log(max(rn, 0.05) / 0.12);
}
#ifndef PETALS
// Quanto gira una stella per arrivare al fiore
float turns(float rn) {
  return 4.4 + 1.6 * (1.0 - clamp(rn, 0.0, 1.0));
}
// Il viaggio dalla galassia al fiore, t da 0 a 1: raggio (da from a to), quanta parte dei suoi giri
// ha fatto, quanto è salita. Tre tempi sfalsati: prima cade verso l'asse, girando sempre di più,
// come acqua in un vortice, poi sale al suo posto
vec3 journey(float from, float to, float t) {
  float fall = t * t * (3.0 - 2.0 * t);
  float r = exp(mix(log(from + 0.05), log(to + 0.05), fall)) - 0.05;
  r *= 1.0 - 0.28 * sin(3.14159 * smoothstep(0.35, 1.0, t));
  float whirl = min(pow(t, 1.7) * (1.0 + 0.7 * (1.0 - t)), 1.0);
  return vec3(r, whirl, smoothstep(0.3, 1.0, t));
}
#endif
`;

// ------------------------------------------------------------------------------------------------
// 1. La posa

export const POSE_VERT = /* glsl */ `
precision highp float;
precision highp int;
${ARRIVAL}
attribute vec4 aRest;       // posizione, 0-1 nel riquadro uRestMin, uRestSize
attribute vec4 aRestNormal;
// Per i petali: a (di traverso, 0-1), b (dalla base alla punta), distanza dal bordo, distanza
// dall'asse. Anche per le foglie, ma l'ultimo è 0. Per il resto contano gli ultimi due: quanto è
// scuro (gli stami sono chiari) e 1
attribute vec4 aParam;
attribute float aPart;
attribute vec4 aLight0;     // la luce, per ogni armonica (vedi sh.js)
attribute vec4 aLight1;
attribute vec4 aLight2;
attribute vec4 aLight3;
attribute vec2 aGlow;       // luce del cuore (radice), cielo che vede il vertice nel bocciolo
uniform vec3 uRestMin;
uniform vec3 uRestSize;
#ifdef PETALS
attribute vec4 aOpen;
attribute vec4 aOpenNormal;
attribute float aPiece;     // quale petalo (255: gambo e foglie, che stanno fermi)
uniform vec3 uOpenMin;
uniform vec3 uOpenSize;
uniform vec4 uHinge[PETALS]; // cerniera di ogni petalo (x, y, z) e da che lato si apre (azimut)
uniform vec3 uTurn[PETALS];  // di quanto gira aprendosi, quando comincia (secondi), quanto è pronto
#else
attribute vec4 aBone;       // osso 0, osso 1, peso del primo (0-255)
uniform highp sampler2D uBones;
uniform float uFrames;
uniform float uBloomLength;
#endif
uniform float uBloom;       // secondi da quando il fiore comincia ad aprirsi
uniform vec3 uCore;         // il nucleo della galassia, che resta acceso tra i petali finché si chiudono
uniform vec3 uGalaxyCenter;
uniform float uPetalParts;
uniform vec3 uSkyOpen[16];
uniform vec3 uSkyBud[16];
uniform vec3 uHeart;        // luce della cartella, dal cuore del fiore
uniform vec4 uShade;        // la sua ombra sui petali dietro: dove, e quanto è scura
uniform vec3 uAway;         // da che parte cade: lontano da chi guarda
uniform vec4 uTintFrom;     // colore dei petali prima e dopo l'ultimo cambio (alfa: quanto)
uniform vec4 uTintTo;
uniform float uTintFront;   // fin dove è arrivato quello nuovo, dal centro
uniform vec4 uWave[WAVES];  // onde di luce: colore e secondi da quando sono partite (negativo: nessuna)
uniform vec2 uFadeY;        // dove il gambo svanisce, in basso
uniform vec2 uGrid;         // grandezza delle texture
const float SHADE = 0.34;    // quanto è larga l'ombra
varying vec4 vPosition;
varying vec4 vNormal;
varying vec4 vLight;

// Una molla lasciata andare da ferma: parte piano, accelera, arriva con un'inerzia appena
// percettibile e si posa. t in secondi, w quanto è pronta
float spring(float t, float w) {
  if (t <= 0.0) return 0.0;
  const float z = 0.8;
  float d = w * 0.6;
  return 1.0 - exp(-z * w * t) * (cos(d * t) + z * w / d * sin(d * t));
}

// Gira v nel piano tra e (orizzontale) e la verticale
vec3 swing(vec3 v, vec3 e, float angle) {
  float x = dot(v, e);
  float c = cos(angle);
  float s = sin(angle);
  return vec3(v.x, 0.0, v.z) - e * x + e * (x * c - v.y * s) + vec3(0.0, x * s + v.y * c, 0.0);
}

// Luce del cielo su una superficie scoperta con normale n (nel bocciolo, che è quasi convesso)
vec3 openSky(vec3 n) {
  vec3 q = n * n;
  vec3 sum = uSkyBud[0] * 0.282095;
  sum += 0.488603 * (uSkyBud[1] * n.y + uSkyBud[2] * n.z + uSkyBud[3] * n.x);
  sum += 1.092548 * (uSkyBud[4] * n.x * n.y + uSkyBud[5] * n.y * n.z + uSkyBud[7] * n.x * n.z);
  sum += uSkyBud[6] * 0.315392 * (3.0 * q.z - 1.0) + uSkyBud[8] * 0.546274 * (q.x - q.y);
  return max(sum, 0.0);
}

#ifndef PETALS
void bone(float b, out vec4 r0, out vec4 r1, out vec4 r2) {
  float frame = clamp(1.0 - pow(1.0 - clamp(uBloom / uBloomLength, 0.0, 1.0), 2.2), 0.0, 1.0) * (uFrames - 1.0);
  int y0 = int(frame);
  int y1 = min(y0 + 1, int(uFrames) - 1);
  float a = frame - float(y0);
  int x = int(b + 0.5) * 3;
  r0 = mix(texelFetch(uBones, ivec2(x, y0), 0), texelFetch(uBones, ivec2(x, y1), 0), a);
  r1 = mix(texelFetch(uBones, ivec2(x + 1, y0), 0), texelFetch(uBones, ivec2(x + 1, y1), 0), a);
  r2 = mix(texelFetch(uBones, ivec2(x + 2, y0), 0), texelFetch(uBones, ivec2(x + 2, y1), 0), a);
}
#endif

void main() {
  vec3 pos = uRestMin + uRestSize * aRest.xyz;
  vec3 n = normalize(aRestNormal.xyz);
  float opened = 1.0;
  float sky = aGlow.y;
#ifdef PETALS
  int k = int(aPiece + 0.5);
  if (k < PETALS) {
    // Il petalo gira sulla sua cerniera e intanto si spiega; la punta segue la base con un po' di
    // ritardo, così si srotola. I più esterni si aprono per primi (uTurn)
    float p = spring(uBloom - uTurn[k].y - 0.32 * aParam.y * aParam.y, uTurn[k].z);
    vec3 side = vec3(cos(uHinge[k].w), 0.0, sin(uHinge[k].w));
    float angle = (p - 1.0) * uTurn[k].x;
    vec3 open = uOpenMin + uOpenSize * aOpen.xyz;
    pos = uHinge[k].xyz + swing(mix(pos, open, p) - uHinge[k].xyz, side, angle);
    n = swing(normalize(mix(n, aOpenNormal.xyz, clamp(p, 0.0, 1.0))), side, angle);
    opened = clamp(p, 0.0, 1.0);
    // Quando si aprono quelli che lo coprivano resta scoperto lui, dal lato che guarda fuori
    vec3 outward = normalize(vec3(pos.x - uHinge[0].x, 0.15, pos.z - uHinge[0].z));
    float bare = smoothstep(uTurn[k].y - 0.3, uTurn[k].y + 0.3, uBloom);
    sky = mix(sky, max(sky, 0.9 * smoothstep(-0.2, 0.6, dot(n, outward))), bare);
    // E tra i petali la luce scende dall'alto: dentro, le punte si schiariscono prima delle basi, e
    // di più man mano che il petalo si scosta
    sky = max(sky, smoothstep(0.1, 1.0, uBloom) * (0.1 + 0.45 * aParam.y * aParam.y));
    sky = max(sky, smoothstep(0.05, 0.5, spring(uBloom - uTurn[k].y, uTurn[k].z)) * (0.15 + 0.6 * aParam.y));
  }
#else
  vec4 a0, a1, a2, b0, b1, b2;
  bone(aBone.x, a0, a1, a2);
  bone(aBone.y, b0, b1, b2);
  float w = aBone.z / 255.0;
  vec4 r = vec4(pos, 1.0);
  pos = vec3(dot(a0 * w + b0 * (1.0 - w), r), dot(a1 * w + b1 * (1.0 - w), r), dot(a2 * w + b2 * (1.0 - w), r));
  n = normalize(vec3(dot(a0.xyz * w + b0.xyz * (1.0 - w), n), dot(a1.xyz * w + b1.xyz * (1.0 - w), n), dot(a2.xyz * w + b2.xyz * (1.0 - w), n)));
  opened = clamp(uBloom / uBloomLength, 0.0, 1.0);
#endif

  // La luce: a fiore aperto quella calcolata prima (ombre, rimbalzi, trasparenze); nel bocciolo
  // quella del cielo che vede, e nella rosa, aprendosi, anche un po' di quella che attraversa il petalo
  vec3 light = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    light += aLight0[i] * uSkyOpen[i] + aLight1[i] * uSkyOpen[i + 4] + aLight2[i] * uSkyOpen[i + 8] + aLight3[i] * uSkyOpen[i + 12];
  }
#ifdef PETALS
  vec3 inBud = openSky(n) * sky * 0.8 + openSky(-n) * 0.22 * smoothstep(0.0, 0.5, opened);
  light = mix(inBud, max(light, 0.0), smoothstep(0.35, 1.0, opened));
#else
  light = mix(openSky(n) * sky * 0.8, max(light, 0.0), smoothstep(0.25, 0.95, opened));
#endif
  bool petal = aPart < uPetalParts - 0.5;
  vec3 under = pos - uShade.xyz;
  float behind = dot(under, uAway);
  under += uAway * (behind * (behind > 0.0 ? 0.3 : 1.0) - behind);
  light *= 1.0 - uShade.w * exp(-dot(under, under) / (SHADE * SHADE));
  light += uHeart * aGlow.x * aGlow.x * opened;
#ifdef PETALS
  // Il nucleo illumina i petali da dentro, e un po' li attraversa
  if (petal && uCore.r > 0.0) {
    vec3 core = uGalaxyCenter + vec3(0.0, 0.35, 0.0) - pos;
    float d = length(core);
    float facing = dot(n, core) / max(d, 0.001);
    float base = smoothstep(-0.12, 0.2, pos.y - uGalaxyCenter.y); // in fondo i petali sono fitti, e lo coprono
    light += uCore * (0.12 + max(facing, 0.0) + 0.34 * max(-facing, 0.0)) * exp(-d * d / 0.24) * base;
  }
#endif
  if (petal) {
    // Il colore della cartella aperta arriva dal centro, e con lui un'onda di luce
    // (dove c'è più luce resta più chiaro, come sui petali veri)
    vec4 tint = mix(uTintTo, uTintFrom, smoothstep(uTintFront - 0.22, uTintFront, aParam.w));
    light = mix(light, light * tint.rgb, tint.a * (1.0 - 0.55 * smoothstep(0.35, 1.1, light.g)));
    for (int i = 0; i < WAVES; i++) {
      float t = uWave[i].w;
      if (t < 0.0) continue;
      float d = (aParam.w - t * 1.25) / 0.13;
      light += uWave[i].rgb * exp(-d * d) * (1.0 - smoothstep(0.55, 1.1, t)) * (0.25 + length(light));
    }
  }

  // Quanto c'è già (0-1): dopo che i suoi grani sono arrivati. In basso il gambo si dissolve
#ifdef PETALS
  // Tutto gira attorno all'asse, sempre più piano; il gambo e le foglie escono dal buio dal fiore in giù
  float depth = max(uGalaxyCenter.y - pos.y, 0.0);
  float solid = petal ? grown(pos.y - uGalaxyCenter.y, GROW_PETALS) : grown(depth, GROW_STEM);
  float turn = whirl(petal ? aParam.y : 0.5 * depth);
  pos = uGalaxyCenter + turned(pos - uGalaxyCenter, turn);
  n = turned(n, turn);
#else
  float order = petal ? ${ORDER.petal[0].toFixed(3)} + ${ORDER.petal[1].toFixed(3)} * aParam.y : ${ORDER.stem[0].toFixed(3)} + ${ORDER.stem[1].toFixed(3)} * (-0.42 - pos.y);
  order = clamp(order, 0.0, 1.0);
  float solid = smoothstep(START * order + JOURNEY * 0.82, START * order + JOURNEY + 0.12, uForm);
#endif
  float fade = petal ? 1.0 : smoothstep(uFadeY.x, uFadeY.y, pos.y);

  vPosition = vec4(pos, solid);
  vNormal = vec4(n, opened);
  vLight = vec4(light * fade, petal ? 1.0 : fade - 1.0);
  float id = float(gl_VertexID);
  gl_Position = vec4((vec2(mod(id, uGrid.x), floor(id / uGrid.x)) + 0.5) / uGrid * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
}
`;

export const POSE_FRAG = /* glsl */ `
precision highp float;
varying vec4 vPosition;
varying vec4 vNormal;
varying vec4 vLight;
layout(location = 0) out vec4 outPosition;
layout(location = 1) out vec4 outNormal;
layout(location = 2) out vec4 outLight;
void main() {
  outPosition = vPosition;
  outNormal = vNormal;
  outLight = vLight;
}
`;

const READ_POSE = /* glsl */ `
uniform highp sampler2D uPosition;
uniform highp sampler2D uNormal;
uniform highp sampler2D uLight;
uniform vec2 uGrid;
ivec2 texel(int id) {
  int w = int(uGrid.x);
  return ivec2(id % w, id / w);
}
`;

// ------------------------------------------------------------------------------------------------
// 2. La superficie

export const PETALS_VERT = /* glsl */ `
precision highp float;
precision highp int;
${READ_POSE}
attribute vec4 aParam;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vLight;
varying vec4 vParam;
varying vec2 vState; // quanto c'è; 1 se è un petalo, se no quanto è svanito nel buio (da 0 a -1)
#ifdef PETALS
invariant gl_Position; // la stessa in PETALS_FRAG e in SHAPE_FRAG
#endif

void main() {
  ivec2 at = texel(gl_VertexID);
  vec4 p = texelFetch(uPosition, at, 0);
  vec4 l = texelFetch(uLight, at, 0);
  vPos = p.xyz;
  vNormal = texelFetch(uNormal, at, 0).xyz;
  vLight = l.rgb;
  vParam = aParam;
  vState = vec2(p.w, l.a);
  gl_Position = projectionMatrix * viewMatrix * vec4(p.xyz, 1.0);
}
`;

export const PETALS_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uSheen;
uniform float uVeins;
uniform vec4 uEye;
uniform float uReveal;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vLight;
varying vec4 vParam;
varying vec2 vState;

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.103, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}
float noise(vec2 x) {
  vec2 i = floor(x);
  vec2 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(vec3(i, 1.0)), hash(vec3(i + vec2(1.0, 0.0), 1.0)), f.x), mix(hash(vec3(i + vec2(0.0, 1.0), 1.0)), hash(vec3(i + 1.0, 1.0)), f.x), f.y);
}

void main() {
#ifdef PETALS
  float solid = vState.x; // esce piano dalla luce (vedi SHAPE_FRAG)
#else
  // Dove i grani stanno ancora arrivando la superficie si riempie a grani anche lei
  if (vState.x < 0.999 && hash(floor(vPos * 170.0) + 60.0) >= vState.x) discard;
  float solid = 1.0;
#endif
  vec3 n = normalize(vNormal);
  vec3 v = normalize(cameraPosition - vPos);
  float facing = min(abs(dot(n, v)), 1.0);
  vec3 color = vLight;
  float across = (vParam.x - 0.5) * 2.0;
  if (vState.y > 0.5) {
    // Venature: righe sottili a ventaglio dalla base del petalo, più fitte verso il bordo
    float fan = across / (0.35 + 0.65 * vParam.y);
    float vein = noise(vec2(fan * 46.0, vParam.y * 5.0)) * 0.6 + noise(vec2(fan * 101.0 + 7.0, vParam.y * 9.0)) * 0.4;
    color *= 1.0 + uVeins * (vein - 0.5);
    // Il bordo è più sottile, e lascia passare più luce
    color *= 1.0 + 0.16 * smoothstep(0.35, 0.0, vParam.z);
    // L'occhio scuro al centro dell'ibisco, che si spande lungo le venature
    if (uEye.a > 0.0) {
      float ray = noise(vec2(fan * 13.0, 3.0)) * 0.6 + noise(vec2(fan * 37.0, 8.0)) * 0.4;
      color *= mix(vec3(1.0), uEye.rgb, smoothstep(uEye.a * (0.7 + 0.9 * ray), uEye.a * 0.25, vParam.w));
    }
  } else {
    bool leaf = vParam.w < 0.5;
    color *= mix(vec3(1.25, 1.18, 1.05), vec3(0.5, 0.52, 0.6), leaf ? 1.0 : vParam.z);
    // Le foglie: una nervatura in mezzo, da cui ne partono altre a spina di pesce, ognuna in un
    // solco; tra una e l'altra la foglia è un po' gonfia
    if (leaf) {
      float s = abs(across);
      float k = vParam.y * 8.0 - s * (1.5 + 1.1 * s) + step(0.0, across) * 0.5;
      float d = abs(fract(k) - 0.5) * 2.0; // 1 sulla nervatura, 0 a metà strada
      float width = fwidth(k) * 2.0;
      float rib = smoothstep(0.9 - width, 1.0, d) * smoothstep(1.05, 0.5, s);
      float middle = smoothstep(0.05 + fwidth(across) * 1.5, 0.02, s);
      color *= 0.8 + 0.42 * (1.0 - d * d) + 0.12 * (noise(vec2(across * 16.0, vParam.y * 34.0)) - 0.5);
      color *= 1.0 + 0.5 * max(rib, middle);
    }
    color *= 1.0 + vState.y;
  }
  // Velluto: di taglio la superficie raccoglie un velo della luce del cielo
  color += uSheen * pow(1.0 - facing, 3.0) * (0.2 + dot(vLight, vec3(0.6))) * min(1.0 + vState.y, 1.0);
  // Un po' più di contrasto di quello vero, come lo stampa un fotografo: le pieghe restano in ombra
  color = pow(max(color, 0.0), vec3(1.4)) * 1.12;
  gl_FragColor = vec4(color * uReveal, solid);
}
`;

// Mentre la superficie compare è trasparente: prima si segna solo quanto è lontana, così di lei si
// vede sempre e solo il petalo davanti, non quelli dietro
export const SHAPE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vState;
void main() {
  if (vState.x < 0.004) discard;
  gl_FragColor = vec4(0.0);
}
`;

// ------------------------------------------------------------------------------------------------
// 3. I grani

export const GRAINS_VERT = /* glsl */ `
precision highp float;
precision highp int;
${ARRIVAL}
${WHIRL}
${READ_POSE}
attribute vec4 aTri;   // i tre vertici del suo triangolo
attribute vec2 aBary;
attribute vec4 aRnd;   // quattro numeri a caso
attribute vec4 aStar;  // nella galassia: raggio, quando parte; poi distanza dal bordo del petalo, se è del nucleo
uniform float uTime;
uniform float uReveal;
uniform float uScale;
uniform float uPixel;
uniform float uFocus;
uniform float uAperture;
uniform float uGain;
uniform float uGrain;        // respiro dei grani a fiore aperto (0-1)
uniform vec3 uGalaxyCenter;
uniform float uGalaxySize;
uniform float uGalaxyTurn;
uniform vec3 uBreathFrom;    // il puntatore: da dove e verso dove guarda il suo raggio
uniform vec3 uBreathTo;
uniform float uBreath;       // e quanto si sta muovendo (0-1)
uniform float uBehind;       // 1: disegnati prima della superficie, per la rosa che si forma
varying vec3 vColor;

// Raccoglie gli angoli attorno ai due bracci (x = 0 e x = pi) senza mai scambiarne l'ordine: g
// cresce sempre, e g(x + pi) = g(x) + pi, quindi nessun salto. k (0-1): quanto. Il lato interno
// del braccio, dove nelle galassie vere corre la polvere scura, è più netto di quello esterno
float arms(float x, float k) {
  return x - k * (0.3 * sin(2.0 * x) + 0.075 * sin(4.0 * x) - 0.125 * cos(2.0 * x) + 0.125);
}

void main() {
  ivec2 ia = texel(int(aTri.x + 0.5));
  ivec2 ib = texel(int(aTri.y + 0.5));
  ivec2 ic = texel(int(aTri.z + 0.5));
  float wa = 1.0 - aBary.x - aBary.y;
  vec4 pa = texelFetch(uPosition, ia, 0);
  vec4 pb = texelFetch(uPosition, ib, 0);
  vec4 pc = texelFetch(uPosition, ic, 0);
  vec3 pos = pa.xyz * wa + pb.xyz * aBary.x + pc.xyz * aBary.y;
  vec3 n = normalize(texelFetch(uNormal, ia, 0).xyz * wa + texelFetch(uNormal, ib, 0).xyz * aBary.x + texelFetch(uNormal, ic, 0).xyz * aBary.y);
  vec4 light = texelFetch(uLight, ia, 0) * wa + texelFetch(uLight, ib, 0) * aBary.x + texelFetch(uLight, ic, 0) * aBary.y;

  // Sul fiore: appena sopra la superficie, qualcuno un po' più su, come polvere sospesa. Pochi
  // brillano, tanti si vedono appena; più fitti di luce sul bordo dei petali
  float edge = smoothstep(0.22, 0.0, aStar.z);
  float lift = 0.0025 + 0.05 * pow(aRnd.w, 9.0) * (0.5 + edge);
  float spark = pow(aRnd.y, mix(22.0, 8.0, edge));
  vec3 color = light.rgb * (0.12 + 2.2 * spark) * (1.0 + 0.8 * edge) * (light.a > 0.5 ? 1.0 : 0.4);
  float size = 0.7 + 0.5 * spark + 0.2 * aRnd.x;

  // Respiro: il fiore sta fermo, ogni grano si muove appena attorno al suo posto, col suo ritmo.
  // Dove passa il puntatore si sollevano, come polvere smossa da un soffio, e ricadono
  vec3 side = normalize(cross(n, vec3(0.37, 0.81, 0.45)));
  float ph = aRnd.z * 6.2832;
  float f = 0.7 + 0.9 * aRnd.w;
  lift += uGrain * (0.004 + 0.012 * aRnd.x * aRnd.x) * (0.5 + 0.5 * sin(uTime * f + ph));
  vec3 drift = side * uGrain * 0.005 * sin(uTime * f * 0.77 + ph * 1.7);
  if (uBreath > 0.001) {
    vec3 to = pos - uBreathFrom;
    vec3 away = to - uBreathTo * dot(to, uBreathTo);
    float near = exp(-dot(away, away) / 0.022) * uBreath * (0.25 + 0.75 * aRnd.w);
    lift += 0.13 * near * near + 0.02 * near;
    drift += (normalize(away + 1e-4) * 0.05 + cross(uBreathTo, normalize(away + 1e-4)) * 0.05 * sin(ph)) * near;
    color *= 1.0 + 1.3 * near;
  }
  pos += n * lift + drift;

  // Galassia: una spirale vera, bianca come il fiore. Un nucleo fitto e abbagliante; due bracci di
  // stelle giovani, con nodi di luce dove nascono; sul lato interno dei bracci la polvere, che le
  // spegne; tra i bracci stelle più rade (la luce diffusa di tutte le altre è in DISC). L'angolo di
  // ogni stella viene da quello del suo punto nel fiore, girato indietro e raccolto verso il braccio
  // più vicino: stelle vicine restano vicine anche nel fiore. Come ci arrivano lo dicono closed e fold
  // (la rosa: il disco si chiude come un calice) o journey (l'ibisco: cadono verso il centro come
  // acqua in un vortice, e lì salgono al loro posto)
#ifdef PETALS
  bool flying = uClock < LANDED;
#else
  bool flying = uForm < 1.1;
#endif
  if (flying) {
    float order = aStar.y;
    float rn = aStar.x * ${GALAXY_RADIUS.toFixed(3)};
    bool core = aStar.w > 0.5;
    bool knot = !core && aRnd.w > 0.95;
    bool young = !core && aRnd.w < 0.62;
    if (knot) rn = mix(rn, (floor(rn / 0.065) + 0.5) * 0.065, 0.75);

    vec3 v = pos - uGalaxyCenter;
    float phi = atan(v.z, v.x);
#ifdef PETALS
    float psi = spiral(rn) + FIRST;
    float turn = whirl(order);
#else
    float psi = spiral(rn);
    float turn = turns(rn);
#endif
    float x = phi - turn - psi;
    float g = arms(x, core ? 0.0 : (young || knot ? 0.8 : 0.34) * smoothstep(0.08, 0.24, rn));
    if (knot) g = arms(g, 1.0);
    // Il nucleo è un ellissoide, il disco è sottile e un po' ondulato
    float thick = (aRnd.x + aRnd.y - 1.0) * (core ? 0.5 * rn + 0.006 : 0.03 + 0.02 * rn) * uGalaxySize;

    // Dove sta (attorno all'asse: raggio, altezza, angolo) e quanto è già del fiore
#ifdef PETALS
    float t = closed(order + 0.12 * (aRnd.x - 0.5), rn, g);
    vec2 way = fold(rn * uGalaxySize, vec2(length(v.xz), v.y), t);
    float r = way.x;
    float h = way.y + thick * (1.0 - smoothstep(0.0, 1.0, t));
    float th = psi + g + turn + (x - g) * smoothstep(0.15, 1.0, t);
    float settled = smoothstep(0.2, 0.95, t);
#else
    float t = clamp((uForm - START * order - 0.05 * aRnd.x) / JOURNEY, 0.0, 1.0);
    vec3 way = journey(rn * uGalaxySize, length(v.xz), t);
    float r = way.x;
    float h = mix(thick, v.y, way.z);
    float th = psi + g + uGalaxyTurn + (turn + x - g - uGalaxyTurn) * way.y;
    float settled = t * t * t;
#endif
    // In volo la corrente li scosta un po', a ciuffi, così scorrono e non girano tutti rigidi
    float stream = sin(3.14159 * t);
    float ca = phi * 3.0 + order * 9.0;
    r += stream * 0.07 * sin(ca + 5.0 * t);
    h += stream * 0.1 * cos(ca * 0.7 + 4.0 * t + aRnd.x);
    pos = uGalaxyCenter + vec3(cos(th) * r, h, sin(th) * r);

    // Quanta luce: poche stelle luminose, tante deboli
    float across = mod(g + 1.5708, 3.14159) - 1.5708; // distanza (angolo) dal braccio più vicino
    float lane = smoothstep(0.1, 0.3, rn) * exp(-pow((across + LANE) / 0.17, 2.0));
    float b = core ? 0.22 + 0.7 * pow(aRnd.y, 9.0) : 0.13 + 2.4 * pow(aRnd.y, 13.0);
    if (knot) b = 0.7;
    b *= 1.0 - 0.8 * lane;
    b *= 1.0 - smoothstep(0.75, ${GALAXY_RADIUS.toFixed(3)}, rn);
    // Il nucleo appena caldo, i bracci appena freddi
    vec3 star = b * mix(vec3(0.84, 0.9, 1.0), vec3(1.0, 0.95, 0.89), core ? 1.0 : 0.35 * aRnd.x);
    float s = 0.9 + 0.8 * smoothstep(0.93, 1.0, aRnd.y) + (knot ? 0.5 : 0.0);
    // Cadendo si scaldano di luce, come stelle che si stringono
    color = mix(star * (1.0 + 0.9 * stream), color, settled);
    size = mix(s, size, smoothstep(0.0, 0.75, t));
#ifdef PETALS
    // Quelle che diventeranno il gambo e le foglie cadono nel nucleo e si spengono
    if (light.a < 0.5) {
      if (uClock < SWALLOWED) color *= 1.0 - smoothstep(0.2, 0.6, t);
      else pos = v + uGalaxyCenter;
    }
#endif
  }
#ifdef PETALS
  float solid = pa.w * wa + pb.w * aBary.x + pc.w * aBary.y;
  // Poi si riaccendono al loro posto, dal fiore in giù, con la loro foglia
  if (light.a < 0.5 && uClock >= SWALLOWED) color *= solid;
  // La rosa che si forma è trasparente, e i grani si disegnano due volte: prima di lei, e lei li copre
  // quanto è solida; poi dopo, ma solo quelli davanti, per la parte che ha coperto
  if (uBehind < 0.5) color *= solid;
#endif

  vec4 mv = viewMatrix * vec4(pos, 1.0);
  float depth = max(-mv.z, 0.05);
  gl_Position = projectionMatrix * mv;
  // Fuori fuoco il punto si allarga e la sua luce si spande, come in una foto. Sotto il pixel e
  // mezzo resta grande così ma più debole: non sfarfalla
  float blur = clamp(abs(depth - uFocus) - 0.7, 0.0, 6.0) * uAperture * uPixel;
  float wanted = size * uScale * 0.0052 / depth;
  float drawn = max(wanted + blur, 1.5 * uPixel);
  gl_PointSize = drawn;
  vColor = color * uGain * uReveal * (wanted * wanted) / (drawn * drawn);
}
`;

// Un punto morbido, che si somma
export const GRAINS_FRAG = /* glsl */ `
precision highp float;
varying vec3 vColor;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float a = exp(-dot(p, p) * 14.0) - 0.03;
  if (a <= 0.0) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;

// ------------------------------------------------------------------------------------------------
// La luce diffusa della galassia: tutte le stelle troppo piccole per vederle una a una

// La sua immagine (uDisc) la prepara scripts/sky/bake_galaxy.mjs: tiene la radice della luce.
// Il disco è una rete di anelli: ognuno parte con le sue stelle (arrival) e fa il loro stesso
// viaggio, avvolgendosi nel vortice; stringendosi si spegne, perché la luce ormai è nei grani
export const DISC_VERT = /* glsl */ `
precision highp float;
${ARRIVAL}
${WHIRL}
attribute vec3 aRing; // raggio, angolo, quando parte
uniform vec3 uGalaxyCenter;
uniform float uGalaxySize;
uniform float uGalaxyTurn;
uniform float uBloom;
varying vec2 vUv;
varying float vRadius;
varying float vLeft;
varying float vFold;
varying vec3 vPos;
void main() {
  float rn = aRing.x * ${GALAXY_RADIUS.toFixed(3)};
#ifdef PETALS
  // Alla fine veste i petali che si stanno chiudendo: tondi in fondo, larghi in mezzo, stretti in cima
  float o = aRing.z;
  float t = closed(o, rn, aRing.y - spiral(rn));
  float wide = (0.44 - 0.5 * (o - 0.42) * (o - 0.42)) * (1.0 + 1.4 * clamp(uBloom - 0.2, 0.0, 0.3));
  vec2 way = fold(rn * uGalaxySize, vec2(wide * sin(1.5708 * min(rn / 0.24, 1.0)), 1.4 * o * smoothstep(-0.1, 0.3, o)), t);
  way.x *= min(rn / 0.02, 1.0); // il centro resta chiuso
  way.y -= 0.05 * smoothstep(0.65, 1.0, t) * (1.0 - smoothstep(0.0, 0.35, o));
  float th = aRing.y + FIRST + whirl(o);
  vec3 pos = uGalaxyCenter + vec3(cos(th) * way.x, way.y, sin(th) * way.x);
  // Stringendosi la sua luce si raccoglie, poi passa ai petali
  vLeft = (1.0 + 1.2 * smoothstep(0.2, 0.7, t) * smoothstep(0.05, 0.4, rn)) * (1.0 - smoothstep(0.7, 1.0, t));
  vFold = smoothstep(0.1, 0.6, t);
#else
  float t = clamp((uForm - START * aRing.z - 0.025) / JOURNEY, 0.0, 1.0);
  float from = rn * uGalaxySize;
  vec3 way = journey(from, min(0.3, from * 0.7), t);
  float th = aRing.y + uGalaxyTurn + (turns(rn) - uGalaxyTurn) * way.y;
  vec3 pos = uGalaxyCenter + vec3(cos(th) * way.x, way.z * mix(-0.5, 0.7, aRing.z), sin(th) * way.x);
  vLeft = 1.0 - smoothstep(0.1, 0.75, t);
#endif
  vUv = vec2(cos(aRing.y), sin(aRing.y)) * aRing.x * 0.5 + 0.5;
  vRadius = rn;
  vPos = pos;
  gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.0);
}
`;

export const DISC_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D uDisc;
uniform float uReveal;
varying vec2 vUv;
varying float vRadius;
varying float vLeft;
varying float vFold;
varying vec3 vPos;
void main() {
  float s = texture2D(uDisc, vUv).r;
  // Il nucleo appena caldo, i bracci appena freddi
  vec3 tone = mix(vec3(0.86, 0.91, 1.0), vec3(1.0, 0.94, 0.86), exp(-vRadius / 0.14));
  float light = s * s * 1.7 * vLeft;
#ifdef PETALS
  // Dove si piega di taglio svanisce: è un velo, non un guscio
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  light *= mix(1.0, smoothstep(0.0, 0.8, abs(dot(n, normalize(cameraPosition - vPos)))), vFold);
#endif
  gl_FragColor = vec4(tone * light * uReveal, 1.0);
}
`;
