import * as THREE from 'three';
import { SKY_RADIUS } from './sky.js';

// Le nebulose dietro il fiore: nubi di gas viola a filamenti, con la polvere scura che le taglia e
// spegne anche le stelle dietro di lei, come nelle foto del cielo. Si calcolano una volta sola,
// al primo fotogramma, su una texture (bake: rumore a più scale con lo spazio deformato da altro
// rumore), che copre la parte di cielo attorno alla vista sul fiore aperto (in prospettiva
// gnomonica, SPAN: tangenti dei semiangoli). Fuori da lì, girando la telecamera, solo stelle.
// La texture tiene la radice della luce (più livelli negli scuri, senza scalini) e, nell'alfa,
// la polvere. Ferme e tenui: stanno dietro, non devono rubare la scena al fiore.

const SPAN = [1.0, 0.75];

// Dove stanno: centro e semiassi (tangenti, a destra e in alto dal centro della vista; uno
// schermo largo ne mostra circa ±0.49 per ±0.31, il fiore circa ±0.2 attorno al centro) e luce.
// Attorno al fiore e un po' dietro di lui
const REGIONS = [
  [-0.3, 0.13, 0.2, 0.13, 1.0],
  [0.34, -0.1, 0.17, 0.13, 0.85],
  [0.08, 0.24, 0.3, 0.08, 0.7],
  [-0.2, -0.22, 0.2, 0.1, 0.45],
];

const PROJECT = /* glsl */ `
uniform vec3 uLook;
uniform vec3 uRight;
uniform vec3 uUp;
uniform vec2 uSpan;

// Dove cade una direzione sulla texture delle nebulose (fuori da 0-1: non c'è)
vec2 nebulaUv(vec3 d) {
  float z = dot(d, uLook);
  if (z < 0.1) return vec2(-1.0);
  return vec2(dot(d, uRight), dot(d, uUp)) / (z * uSpan) * 0.5 + 0.5;
}

float nebulaDust(sampler2D tex, vec3 d) {
  vec2 uv = nebulaUv(d);
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return 0.0;
  return texture2D(tex, uv).a;
}
`;

const BAKE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BAKE_FRAG = /* glsl */ `
${PROJECT}
uniform vec4 uRegions[${REGIONS.length}];
uniform float uRegionGain[${REGIONS.length}];
varying vec2 vUv;

float hash(vec3 p) {
  p = fract(p * vec3(0.1031, 0.103, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

// Rumore liscio, e a più scale (ogni scala girata, così non si vedono righe dritte)
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), u.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), u.x), u.y),
    mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), u.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), u.x), u.y),
    u.z);
}
const mat3 TURN = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
float fbm(vec3 p, int octaves) {
  float sum = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  for (int i = 0; i < 8; i++) {
    if (i >= octaves) break;
    sum += amp * noise(p);
    norm += amp;
    p = TURN * p * 2.03;
    amp *= 0.5;
  }
  return sum / norm;
}

void main() {
  vec2 t = (vUv * 2.0 - 1.0) * uSpan;
  vec3 d = normalize(uLook + uRight * t.x + uUp * t.y);
  vec3 p = d * 6.0 + vec3(3.1, 1.7, 5.3);

  // Dove ci sono: le regioni, con i bordi mangiati dal rumore
  float m = 0.0;
  for (int i = 0; i < ${REGIONS.length}; i++) {
    vec4 r = uRegions[i];
    vec2 k = (t - r.xy) / r.zw;
    m += uRegionGain[i] * exp(-dot(k, k) * 1.6);
  }
  m *= 0.45 + 0.9 * fbm(p * 0.7 + 12.0, 4);
  m = smoothstep(0.08, 0.95, m);

  // Lo spazio deformato due volte: le nubi si avvolgono e si stirano in filamenti
  vec3 q = vec3(fbm(p, 5), fbm(p + vec3(5.2, 1.3, 2.8), 5), fbm(p + vec3(1.7, 9.2, 4.4), 5));
  vec3 w = p + 2.2 * (q - 0.5);
  vec3 q2 = vec3(fbm(w * 1.7 + vec3(2.0, 7.0, 1.0), 4), fbm(w * 1.7 + vec3(8.3, 2.8, 4.1), 4), 0.5);
  vec3 w2 = w + 0.9 * (q2 - 0.5);

  float cloud = fbm(w2 * 1.2, 7);
  float veil = 1.0 - abs(fbm(w2 * 1.9 + 4.0, 6) * 2.0 - 1.0);
  float dust = fbm(w2 * 1.8 + vec3(8.1, 3.3, 0.7), 7);
  float hue = fbm(w * 0.7 + vec3(4.4, 0.2, 9.1), 4);

  // Gas: una nube morbida, più luminosa nel cuore della regione, e dentro creste più chiare
  float body = smoothstep(0.34, 0.86, cloud);
  body *= body;
  float fil = pow(veil, 3.5) * smoothstep(0.38, 0.7, cloud);
  // Polvere: chiazze e lingue scure dentro e attorno alle nubi
  float dark = smoothstep(0.52, 0.7, dust) * smoothstep(0.02, 0.3, m);

  // Colori: viola, come la cartella. Qua e là tira al magenta o all'indaco, e nel cuore delle
  // nubi si schiarisce in lilla
  vec3 violet = vec3(0.56, 0.32, 1.0);
  vec3 magenta = vec3(0.82, 0.3, 0.88);
  vec3 indigo = vec3(0.34, 0.3, 0.96);
  vec3 col = mix(violet, magenta, smoothstep(0.36, 0.56, hue));
  col = mix(col, indigo, smoothstep(0.58, 0.76, hue));
  col = mix(col, vec3(0.86, 0.76, 1.0), 0.5 * body * m);

  vec3 light = col * (body * 0.32 + fil * 0.12) * m * (0.6 + 0.4 * m) * (1.0 - 0.9 * dark);
  gl_FragColor = vec4(sqrt(max(light, 0.0)), dark * 0.85);
}
`;

const SHOW_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
}
`;

const SHOW_FRAG = /* glsl */ `
${PROJECT}
uniform sampler2D uNebula;
uniform float uSkyReveal;
uniform float uNebulaGain;
varying vec3 vDir;

void main() {
  vec2 uv = nebulaUv(normalize(vDir));
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) discard;
  vec3 s = texture2D(uNebula, uv).rgb;
  vec3 c = s * s * uSkyReveal * uNebulaGain;
  // Un filo di rumore: le sfumature scure non fanno scalini
  float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(max(c + (n - 0.5) / 255.0, 0.0), 1.0);
}
`;

// Le istruzioni per leggere la texture (per le stelle: vedi SKY_VERT) e i loro valori
export const NEBULA_PROJECT = PROJECT;

// lookDir: dove guarda la telecamera sul fiore aperto. uniforms: quelle del fiore (uSkyReveal,
// e qui ci aggiunge uNebula e la proiezione, che usano anche le stelle). mobile: texture più piccola
export function createNebula(lookDir, uniforms, mobile) {
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(lookDir, up).normalize();
  const camUp = new THREE.Vector3().crossVectors(right, lookDir).normalize();
  const [w, h] = mobile ? [1024, 768] : [2048, 1536];
  const target = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
    depthBuffer: false,
  });
  const projection = {
    uLook: { value: lookDir.clone() },
    uRight: { value: right },
    uUp: { value: camUp },
    uSpan: { value: new THREE.Vector2(...SPAN) },
  };
  Object.assign(uniforms, projection, { uNebula: { value: target.texture }, uNebulaGain: { value: 1 } });

  const bakeMaterial = new THREE.ShaderMaterial({
    vertexShader: BAKE_VERT,
    fragmentShader: BAKE_FRAG,
    uniforms: {
      ...projection,
      uRegions: { value: REGIONS.map(r => new THREE.Vector4(r[0], r[1], r[2], r[3])) },
      uRegionGain: { value: REGIONS.map(r => r[4]) },
    },
    depthTest: false,
    depthWrite: false,
  });
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const bakeScene = new THREE.Scene();
  const bakeMesh = new THREE.Mesh(triangle, bakeMaterial);
  bakeMesh.frustumCulled = false;
  bakeScene.add(bakeMesh);
  const bakeCamera = new THREE.OrthographicCamera();
  let baked = false;

  const sphere = new THREE.SphereGeometry(SKY_RADIUS * 0.95, 64, 32);
  const material = new THREE.ShaderMaterial({
    vertexShader: SHOW_VERT,
    fragmentShader: SHOW_FRAG,
    uniforms,
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(sphere, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -3;
  mesh.raycast = () => null;

  return {
    mesh,
    // Una volta, prima di disegnare il cielo
    bake(gl) {
      if (baked) return;
      baked = true;
      const previous = gl.getRenderTarget();
      gl.setRenderTarget(target);
      gl.render(bakeScene, bakeCamera);
      gl.setRenderTarget(previous);
    },
    dispose() {
      target.dispose();
      bakeMaterial.dispose();
      triangle.dispose();
      sphere.dispose();
      material.dispose();
    },
  };
}
