import { BufferAttribute, BufferGeometry, Matrix4, Mesh, Points, ShaderMaterial, Vector3 } from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';

// La cartella che si compone mentre il fiore si apre, come la galassia che diventa il bocciolo:
// dal cuore del fiore sale un vortice di punti, e ognuno va al suo posto sulla faccia della
// cartella, prendendone il colore. I punti arrivano dal basso verso l'alto, e dietro di loro la
// cartella diventa solida, a grani della loro grandezza (grainShader), mentre loro si spengono:
// i punti diventano la cartella, che si riempie come un bicchiere. I punti non si sommano
// (niente luce che si accumula): da vicini fanno il colore della cartella, non il bianco

const TRAVEL = 0.55; // quanta parte del tempo dura il viaggio di un punto (partono nel resto)
const SWIRL = 0.38; // larghezza del vortice, in unità della cartella
const ORDER = 0.65; // quanto conta l'altezza del posto, rispetto al caso, per quando parte un punto
const GRAIN = 70; // grani per unità della cartella

// Quanto è solida la cartella all'altezza h (0 in fondo, 1 in cima) quando ne è solida la parte
// s (0-1): il pieno sale dal basso, con un bordo sfumato alto un terzo della cartella
const SOLID_AT = /* glsl */ `
float solidAt(float h, float s) {
  return clamp((s * 1.35 - h) / 0.35, 0.0, 1.0);
}
`;

const VERT = /* glsl */ `
attribute vec3 aTarget;
attribute vec3 aColor;
attribute vec4 aRnd;
uniform vec3 uHeart;
uniform float uSpread;
uniform float uGather;
uniform float uSolid;
uniform float uTop;
uniform float uPixel;
varying vec3 vColor;
varying float vAlpha;
${SOLID_AT}
void main() {
  // Il suo viaggio: parte quando tocca a lui (aRnd.x) e ci mette sempre lo stesso tempo, piano
  // all'inizio e alla fine
  float q = clamp((uGather - aRnd.x * ${(1 - TRAVEL).toFixed(3)}) / ${TRAVEL.toFixed(3)}, 0.0, 1.0);
  float e = q * q * (3.0 - 2.0 * q);
  // Dal cuore del fiore (position: un punto a caso attorno) alla faccia della cartella, girando
  // attorno alla verticale: un vortice che si allarga a metà strada e si stringe arrivando
  vec3 p = mix(uHeart + position * uSpread, aTarget, e);
  float arc = sin(e * 3.14159);
  float turn = aRnd.y * 6.2832 + (1.0 - e) * (3.0 + 2.0 * aRnd.z);
  p.xz += vec2(cos(turn), sin(turn)) * ${SWIRL.toFixed(3)} * arc * (0.5 + aRnd.w);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uPixel * (1.6 + 1.4 * aRnd.w);
  // Bianco come il fiore da cui viene, del colore della cartella arrivando; si spegne quando lì
  // la cartella è solida
  vColor = mix(vec3(1.0), aColor, smoothstep(0.3, 0.9, e));
  vAlpha = step(0.001, q) * (0.65 + 0.35 * aRnd.z) * (1.0 - solidAt(aTarget.y / uTop, uSolid));
}
`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;

void main() {
  float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

// Numeri a caso, sempre gli stessi: la cartella si compone ogni volta allo stesso modo
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// '#7c4dff' → [r, g, b] da 0 a 1, così come sono (lo shader scrive i colori senza convertirli)
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

// parts: i pezzi della cartella da cui prendere i posti dei punti: { geometry, matrix (dove sta
// nella cartella), color, share (che parte dei punti), keep(p): se un punto si vede }. Solo le
// facce rivolte verso di noi. count: quanti punti. top: l'altezza della cartella (la base è a 0)
export function createGather(parts, count, top) {
  const random = seeded(20261202);
  const target = new Float32Array(count * 3);
  const color = new Float32Array(count * 3);
  const p = new Vector3();
  const normal = new Vector3();
  let n = 0;
  parts.forEach((part, k) => {
    const sampler = new MeshSurfaceSampler(new Mesh(part.geometry)).setRandomGenerator(random).build();
    const want = k === parts.length - 1 ? count - n : Math.round(count * part.share);
    const c = rgb(part.color);
    for (let made = 0, tries = 0; made < want && tries < want * 60; tries++) {
      sampler.sample(p, normal);
      if (normal.z < 0.5) continue;
      p.applyMatrix4(part.matrix);
      if (part.keep && !part.keep(p)) continue;
      // Appena davanti alla faccia, così si vedono anche sopra la cartella che si riempie
      target.set([p.x, p.y, p.z + 0.012], n * 3);
      color.set(c, n * 3);
      n++;
      made++;
    }
  });

  // Da dove parte ognuno (un punto a caso in una sfera) e i suoi numeri: quando parte (prima
  // quelli che vanno in basso), da che lato del vortice, quanti giri, quanto è grande
  const start = new Float32Array(n * 3);
  const rnd = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const z = random() * 2 - 1;
    const a = random() * Math.PI * 2;
    const r = Math.cbrt(random());
    const s = Math.sqrt(1 - z * z) * r;
    start.set([Math.cos(a) * s, z * r, Math.sin(a) * s], i * 3);
    const height = Math.min(Math.max(target[i * 3 + 1] / top, 0), 1);
    rnd.set([(1 - ORDER) * random() + ORDER * height, random(), random(), random()], i * 4);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(start, 3));
  geometry.setAttribute('aTarget', new BufferAttribute(target.subarray(0, n * 3), 3));
  geometry.setAttribute('aColor', new BufferAttribute(color.subarray(0, n * 3), 3));
  geometry.setAttribute('aRnd', new BufferAttribute(rnd, 4));

  const uniforms = {
    uHeart: { value: new Vector3() }, // il cuore del fiore, nella cartella
    uSpread: { value: 0 }, // quanto è largo, nella cartella
    uGather: { value: 0 }, // quanto sono andati avanti (0-1)
    uSolid: { value: 0 }, // quanto è solida la cartella (vedi solidAt)
    uTop: { value: top },
    uPixel: { value: 1 },
  };
  const material = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    transparent: true,
    depthWrite: false,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  points.raycast = () => null;

  return {
    points,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// I valori per grainShader di un materiale della cartella: quanto è solida (0-1, vedi solidAt),
// l'inversa della matrice della cartella nel mondo (i grani e l'altezza si contano nella
// cartella, uguali per tutti i suoi pezzi) e la sua altezza
export const grainOf = material => (material.userData.grain ??= { solid: { value: 0 }, inverse: { value: new Matrix4() }, top: { value: 1 } });

// onBeforeCompile dei materiali della cartella (this: il materiale): si vedono solo i grani già
// pieni, che salgono dal basso (solidAt). Ogni grano ha il suo numero a caso, fisso
export function grainShader(shader) {
  const g = grainOf(this);
  Object.assign(shader.uniforms, { uSolid: g.solid, uFolderInverse: g.inverse, uTop: g.top });
  shader.vertexShader =
    'uniform mat4 uFolderInverse;\nvarying vec3 vGrain;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGrain = (uFolderInverse * modelMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader =
    `uniform float uSolid;\nuniform float uTop;\nvarying vec3 vGrain;\n${SOLID_AT}\n` +
    'float grainHash(vec3 c) { return fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n' +
    shader.fragmentShader.replace(
      'void main() {',
      `void main() {\n  if (uSolid < 1.0 && grainHash(floor(vGrain * ${GRAIN.toFixed(1)})) >= solidAt(vGrain.y / uTop, uSolid)) discard;`,
    );
}
