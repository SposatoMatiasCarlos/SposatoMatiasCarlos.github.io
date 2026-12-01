// Shader del fiore di particelle (vedi FlowerWorld.jsx). Ogni punto sta su una superficie del
// modello, a riposo; le ossa (una texture: tre righe di matrice per osso, una riga di texture
// per fotogramma) lo portano nella posa del fotogramma uFrame (l'ibisco). La rosa invece è
// ferma, aperta, e il bocciolo lo fa warp deformando lo spazio. Prima di comporre il fiore
// (uForm) ogni punto è una stella di una galassia, che arriva al suo posto girando a spirale.
// A fiore aperto ogni punto respira per conto suo (uGrain): il fiore resta fermo.
//
// Il fiore sta nella stessa scena della cartella: la passata di profondità (DEPTH_VERT) fa sì
// che i petali nascondano la cartella e la cartella i petali dietro di lei.
//
// position: posizione a riposo (0-1 nel riquadro uPosMin, uPosSize) · aNormal: normale, e
// nell'ultima componente la parte del fiore · aSkin: osso 0, osso 1, peso dell'osso 0 (0-255),
// distanza dal centro del fiore aperto (0-255) · aRnd: quattro numeri a caso · aGal: raggio
// nella galassia e 1 se la stella è del nucleo (vedi galaxyPlaces in FlowerWorld)

import { NEBULA_PROJECT } from './nebula.js';

const COMMON = /* glsl */ `
attribute vec4 aNormal;
attribute vec4 aSkin;
attribute vec4 aRnd;
attribute vec2 aGal;
uniform sampler2D uBones;
uniform float uFrame;
uniform float uFrames;
uniform vec3 uPosMin;
uniform vec3 uPosSize;
uniform float uForm;
uniform float uReveal;
uniform float uTime;
uniform float uScale;
uniform float uFocus;
uniform float uAperture;
uniform vec3 uLight;
uniform vec3 uEye;
uniform float uGain;
uniform float uBias;
uniform vec3 uGalaxyCenter;
uniform mat3 uGalaxyBasis;
uniform float uGalaxySize;
uniform float uPartGain[8];
uniform vec2 uFadeY;
uniform float uPollen;
uniform float uWarp;   // 1: il fiore si apre deformando lo spazio (la rosa), 0: con le ossa
uniform vec4 uWarpA;   // asse (x, z), base dei petali, raggio del bocciolo
uniform vec4 uWarpB;   // sollevamento, giro a spirale, restringimento in cima, apertura (0-1)
uniform float uGrain;  // respiro dei punti a fiore aperto: 0 fermi, 1 pieno
uniform vec2 uRes;     // grandezza dello schermo in px CSS
uniform vec4 uZones[16]; // zone delle cartelle: centro e semiassi in px CSS, dal basso (semiasse 0: nessuna)
uniform float uZoneDepth[16]; // e di che cosa: 0 una scritta, d una nota a distanza d, -d una cartella
varying vec3 vColor;
varying float vAlpha;

const float PI = 3.14159265;

// Righe della matrice di un osso, tra i due fotogrammi più vicini
void bone(float b, out vec4 r0, out vec4 r1, out vec4 r2) {
  float f0 = floor(uFrame);
  float f1 = min(f0 + 1.0, uFrames - 1.0);
  float a = uFrame - f0;
  int x = int(b + 0.5) * 3;
  int y0 = int(f0);
  int y1 = int(f1);
  r0 = mix(texelFetch(uBones, ivec2(x, y0), 0), texelFetch(uBones, ivec2(x, y1), 0), a);
  r1 = mix(texelFetch(uBones, ivec2(x + 1, y0), 0), texelFetch(uBones, ivec2(x + 1, y1), 0), a);
  r2 = mix(texelFetch(uBones, ivec2(x + 2, y0), 0), texelFetch(uBones, ivec2(x + 2, y1), 0), a);
}

// Luce di una superficie sottile: piena se la telecamera ne vede il lato illuminato, smorzata
// (la luce che passa attraverso) se vede l'altro lato
float shade(vec3 n, vec3 p) {
  float l = dot(n, uLight);
  float f = dot(n, normalize(uEye - p));
  return l * f > 0.0 ? abs(l) : 0.3 * abs(l);
}

// Chiusura della rosa: lo spazio attorno al fiore aperto si stringe verso l'asse (r diventa g,
// che non supera il raggio del bocciolo), solleva quello che ha stretto, lo gira un po' a
// spirale e restringe la cima. Dipende solo dalla distanza dall'asse e dall'altezza e non
// scambia mai l'ordine dei punti: due petali uno dentro l'altro restano così, non si
// attraversano. s: quanto è ancora chiuso; i petali esterni si aprono per primi
vec3 warp(vec3 p) {
  vec2 rel = p.xz - uWarpA.xy;
  float r = length(rel);
  float g = uWarpA.w * tanh(r / uWarpA.w);
  float t0 = 0.35 * (1.0 - clamp(r / 1.1, 0.0, 1.0));
  float s = (1.0 - smoothstep(t0, t0 + 0.65, uWarpB.w)) * smoothstep(uWarpA.z - 0.45, uWarpA.z - 0.05, p.y);
  float d = r - g;
  float th = atan(rel.y, rel.x) + s * uWarpB.y * d;
  float y = p.y + s * uWarpB.x * d;
  float rr = (r - s * d) * (1.0 - uWarpB.z * s * smoothstep(0.0, 1.0, y));
  return vec3(uWarpA.x + cos(th) * rr, y, uWarpA.y + sin(th) * rr);
}

// Galassia: raccoglie gli angoli attorno ai due bracci (x = 0 e x = π) senza mai scambiarne
// l'ordine (cresce sempre, e g(x + π) = g(x) + π: nessun salto). k (0-1): quanto. Il bordo
// interno del braccio, dove nelle galassie vere corre la polvere scura, è più netto di quello
// esterno
float arms(float x, float k) {
  return x - k * (0.3 * sin(2.0 * x) + 0.075 * sin(4.0 * x) - 0.125 * cos(2.0 * x) + 0.125);
}

// Quanto un punto sullo schermo, a distanza depth, sta fuori dalle zone delle cartelle: 0 dentro,
// 1 fuori. Attorno a una scritta contano tutti i punti: lì si spengono e non nascondono niente,
// così la scritta si legge. Attorno a una nota solo quelli davanti a lei; attorno a una cartella
// solo quelli davanti, e senza spegnersi (dim: false): dietro il fiore la cartella si vede
// attraverso i suoi punti
float outsideZones(vec4 clip, float depth, bool dim) {
  vec2 px = (clip.xy / clip.w * 0.5 + 0.5) * uRes;
  float keep = 1.0;
  for (int i = 0; i < 16; i++) {
    vec4 z = uZones[i];
    float d = uZoneDepth[i];
    if (z.z <= 0.0 || (dim && d < 0.0) || (d != 0.0 && depth > abs(d) - 0.03)) continue;
    keep = min(keep, smoothstep(0.8, 1.35, length((px - z.xy) / z.zw)));
  }
  return keep;
}
`;

const BODY = /* glsl */ `
  float part = floor(aNormal.w * 127.0 + 0.5);
  vec3 rest = uPosMin + uPosSize * position;
  vec4 a0, a1, a2, b0, b1, b2;
  bone(aSkin.x, a0, a1, a2);
  bone(aSkin.y, b0, b1, b2);
  float w = aSkin.z / 255.0;
  vec4 r0 = a0 * w + b0 * (1.0 - w);
  vec4 r1 = a1 * w + b1 * (1.0 - w);
  vec4 r2 = a2 * w + b2 * (1.0 - w);
  vec4 rp = vec4(rest, 1.0);
  vec3 pos = vec3(dot(r0, rp), dot(r1, rp), dot(r2, rp));
  vec3 n = normalize(vec3(dot(r0.xyz, aNormal.xyz), dot(r1.xyz, aNormal.xyz), dot(r2.xyz, aNormal.xyz)));
  float dist = aSkin.w / 255.0;
  // Rosa: chiusa nel bocciolo deformando lo spazio; la normale segue la deformazione
  if (uWarp > 0.5 && uWarpB.w < 1.0) {
    vec3 t1 = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
    vec3 t2 = cross(n, t1);
    vec3 w0 = warp(pos);
    n = normalize(cross(warp(pos + 0.01 * t1) - w0, warp(pos + 0.01 * t2) - w0));
    pos = w0;
  }
  // Respiro a grani: il fiore sta fermo, ogni punto si muove appena per conto suo attorno al
  // suo posto, piano e ognuno col suo ritmo (un po' lungo la normale, un po' di lato)
  if (uGrain > 0.0) {
    float f = 0.9 + 1.2 * aRnd.w;
    float ph = aRnd.z * 6.2832;
    vec3 side = normalize(cross(n, vec3(0.37, 0.81, 0.45)));
    pos += (n * 0.008 * sin(uTime * f + ph) + side * 0.006 * sin(uTime * f * 0.77 + ph * 1.7 + 1.3)) * uGrain;
  }
  float lit = shade(n, pos);
  // Ogni punto ha la sua luce, un po' più o un po' meno: il fiore è fatto di grani
  float bright = (0.07 + 0.93 * pow(lit, 1.4)) * uPartGain[int(min(part, 7.0))] * (0.8 + 0.4 * fract(aRnd.y * 7.31));
  // Lo stelo sfuma in basso
  bright *= smoothstep(uFadeY.x, uFadeY.y, pos.y);
  float size = 1.0 + 0.3 * aRnd.y;
  float settled = 1.0;
  vec3 gcol = vec3(1.0);

#ifdef POLLEN
  // Polline: dalle antere sale piano, si allarga e si spegne; poi rinasce in basso
  float s = fract(aRnd.z + uTime * (0.025 + 0.03 * aRnd.w));
  float h = pow(s, 1.3);
  pos += vec3((aRnd.x - 0.5) * 0.9 * h + 0.15 * h * h, 1.3 * h, (aRnd.y - 0.35) * 0.7 * h) * uPollen;
  bright = (0.5 + 0.8 * aRnd.w) * smoothstep(0.0, 0.06, s) * pow(1.0 - s, 1.3) * uPollen;
  size = 0.8 + 0.6 * aRnd.w;
#else
  // Galassia: una spirale vera, inclinata, che gira piano, bianca come il fiore. Un nucleo fitto;
  // due bracci di stelle più luminose, con nodi (dove nascono stelle) e qualche gigante; tra i
  // bracci stelle più deboli e più rade; il disco sottile, il nucleo un ellissoide.
  // Il raggio di ogni stella viene dalla distanza del suo punto dal centro del fiore (aGal),
  // l'angolo dal suo angolo nel fiore, girato indietro (spin) e raccolto verso il braccio più
  // vicino (arms): stelle vicine nella galassia sono vicine anche nel fiore. Componendo il
  // fiore ognuna ci va lungo una spirale, girando nel verso della galassia, prima il nucleo e
  // poi i bracci: la galassia si avvolge nel bocciolo come un vortice, senza salti. Luce e
  // colore passano piano da quelli della stella a quelli del fiore
  if (uForm < 1.0) {
    float rn = aGal.x;
    bool core = aGal.y > 0.5;
    bool knot = !core && aRnd.w > 0.965;
    bool young = !core && aRnd.w < 0.6;
    bool giant = young && aRnd.y > 0.95;
    if (knot) rn = mix(rn, (floor(rn / 0.065) + 0.5) * 0.065, 0.8);
    vec3 v = transpose(uGalaxyBasis) * (pos - uGalaxyCenter);
    float phi = atan(v.z, v.x);
    float spin = 2.1 + 1.3 * (1.0 - clamp(rn, 0.0, 1.0));
    float psi = -2.8 * log(max(rn, 0.05) / 0.12); // i bracci: spirali logaritmiche, che restano indietro
    float x = phi - spin - psi;
    float g = arms(x, core ? 0.0 : (young || knot ? 0.85 : 0.3) * smoothstep(0.1, 0.28, rn));
    if (knot) g = arms(g, 1.0);
    float turn = uTime * 0.12;
    float dth = spin + x - g - turn; // quanto gira per arrivare al fiore: phi - angolo nella galassia
    float delay = 0.42 * clamp(rn, 0.0, 1.0) + 0.1 * aRnd.x;
    float e = smoothstep(delay, delay + 0.48, uForm);
    float rg = rn * uGalaxySize;
    float r = exp(mix(log(rg + 0.03), log(length(v.xz) + 0.03), e)) - 0.03;
    float th = psi + g + turn + dth * e;
    float hg = (aRnd.x + aRnd.y - 1.0) * (core ? 0.6 * rn + 0.006 : 0.035) * uGalaxySize; // il nucleo è schiacciato come il disco
    pos = uGalaxyCenter + uGalaxyBasis * vec3(cos(th) * r, mix(hg, v.y, e), sin(th) * r);
    settled = e;
    float gb = core ? 0.09 : knot ? 0.28 : giant ? 0.4 : young ? 0.1 : 0.07;
    // Bianca come il fiore: le stelle più luminose appena calde, le altre appena fredde
    gcol = mix(vec3(0.84, 0.88, 1.0), vec3(1.0, 0.98, 0.95), clamp(gb * 3.0, 0.0, 1.0));
    gb *= 1.0 - smoothstep(0.85, 1.3, rn);
    bright = mix(gb, bright, e * e);
    size = mix(giant ? 1.5 : 0.9, size, e);
  }
#endif

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  float depth = max(-mv.z, 0.05);
`;

export const FLOWER_VERT = /* glsl */ `
${COMMON}
uniform float uPulseTime[3];
uniform vec3 uPulseColor[3];
uniform vec4 uTintFrom;
uniform vec4 uTintTo;
uniform float uTintFront;
uniform float uPetals;
uniform float uGlow;

void main() {
${BODY}
  // Fuori fuoco: il punto si allarga e la sua luce si spande, come in una foto
  float coc = clamp(abs(depth - uFocus) * uAperture, 0.0, 9.0);
  gl_PointSize = size * uScale * 0.0055 / depth + coc;
  gl_Position = projectionMatrix * mv;

  // Luci appena calde, ombre appena fredde; le stelle della galassia hanno il loro colore
  vec3 col = mix(vec3(0.74, 0.8, 1.0), vec3(1.0, 0.97, 0.92), clamp(bright, 0.0, 1.0));
  col = mix(gcol, col, settled);
  bool petal = part < uPetals - 0.5;
  // Petali del colore della cartella aperta, tutti: il colore nuovo arriva dal centro insieme
  // all'onda di luce
  if (petal && settled > 0.99) {
    vec4 tint = dist < uTintFront ? uTintTo : uTintFrom;
    col = mix(col, tint.rgb, tint.a);
  }
  // Onde di luce: dal centro ai bordi dei petali, una particella su tre, del colore della
  // cartella che le ha chieste
  if (petal && aRnd.x < 0.34) {
    for (int i = 0; i < 3; i++) {
      float t = uPulseTime[i];
      if (t < 0.0) continue;
      float band = exp(-pow((dist - t * 1.3) / 0.09, 2.0)) * (1.0 - smoothstep(0.75, 1.15, t));
      col = mix(col, uPulseColor[i], min(1.0, band * 1.4));
      bright += band * 1.4;
    }
  }
  // Il cuore del fiore si accende un po' quando la cartella è aperta
  bright += uGlow * 0.3 * (1.0 - smoothstep(0.0, 0.4, dist)) * settled;

  // Attorno alle scritte delle cartelle i punti si spengono, così si leggono
  vColor = col;
  vAlpha = bright * uGain * uReveal * mix(0.12, 1.0, outsideZones(gl_Position, depth, true)) / (1.0 + coc * coc * 0.35);
}
`;

// Passata di profondità: le parti solide del fiore, al loro posto o quasi, scrivono la profondità
// un po' spinte indietro, così nascondono quello che sta dietro di loro (anche la cartella) ma
// non i punti della loro stessa superficie. Attorno alle cartelle e alle scritte no
export const DEPTH_VERT = /* glsl */ `
${COMMON}
void main() {
${BODY}
  vec4 clip = projectionMatrix * mv;
  if (settled < 0.85 || outsideZones(clip, depth, false) < 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }
  mv.xyz *= 1.0 + uBias / length(mv.xyz);
  gl_PointSize = size * uScale * 0.0055 / depth * 1.6;
  gl_Position = projectionMatrix * mv;
  vColor = vec3(0.0);
  vAlpha = 0.0;
}
`;

// Punti morbidi che si sommano
export const FLOWER_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  float r = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, r) * vAlpha;
  if (a < 0.002) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;

export const DEPTH_FRAG = /* glsl */ `
void main() {
  if (length(gl_PointCoord - 0.5) > 0.5) discard;
  gl_FragColor = vec4(0.0);
}
`;

// Cielo: stelle, Via Lattea e galassie lontane, su una sfera attorno alla telecamera (lontane
// all'infinito: girandole attorno al fiore non si spostano). Non tremolano. Dietro la polvere
// delle nebulose si spengono (vedi nebula.js). aStar: luce, grandezza in px
export const SKY_VERT = /* glsl */ `
${NEBULA_PROJECT}
attribute vec3 aColor;
attribute vec2 aStar;
uniform float uSkyReveal;
uniform float uPixel;
uniform sampler2D uNebula;
varying vec3 vColor;
varying float vAlpha;

void main() {
  gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
  gl_PointSize = aStar.y * uPixel;
  vColor = aColor;
  vAlpha = aStar.x * uSkyReveal * (1.0 - nebulaDust(uNebula, normalize(position)));
}
`;
