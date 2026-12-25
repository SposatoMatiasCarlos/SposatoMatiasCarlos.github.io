import * as THREE from 'three';
import { seeded } from './grains.js';
import { pictureTexture } from './picture.js';

// Il cielo dietro il fiore, lontano all'infinito: girandogli attorno non si sposta. Dietro tutto la
// nebulosa viola e la luce della Via Lattea, un'immagine calcolata prima (scripts/sky/build_sky.py);
// davanti le stelle, punti veri, nitidi a qualunque risoluzione. Dove nell'immagine c'è polvere
// scura si spengono anche loro. Tutto fermo, niente stelle che tremolano, ed è sempre lo stesso.

const PEAK = 2.2; // la luce del bianco pieno nell'immagine (build_sky.py)
const FOVEA = [1, 0.7]; // vedi bake_sky.mjs
const GAIN = 0.17; // quanto si vede: sta dietro, non deve rubare la scena al fiore
const RADIUS = 60;
const STARS = 11000;

// Dove cade nell'immagine una direzione del cielo: longitudine e latitudine attorno a dove guarda la
// telecamera sul fiore aperto, più fitte lì
const SKY_UV = /* glsl */ `
uniform mat3 uFrame; // dal mondo a destra, alto, avanti
vec2 skyUv(vec3 d) {
  vec3 l = uFrame * d;
  vec2 a = vec2(atan(l.x, l.z), asin(clamp(l.y, -1.0, 1.0)));
  const vec2 F = vec2(${FOVEA.map(f => f.toFixed(3)).join(', ')});
  vec2 uv = 0.5 + 0.5 * atan(a / F) / atan(vec2(${Math.PI.toFixed(6)}, ${(Math.PI / 2).toFixed(6)}) / F);
  return vec2(uv.x, 1.0 - uv.y); // l'immagine comincia dall'alto
}
`;

const BACK_VERT = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
}
`;
const BACK_FRAG = /* glsl */ `
${SKY_UV}
uniform sampler2D uSky;
uniform float uNebula;
varying vec3 vDirection;
void main() {
  vec3 s = texture2D(uSky, skyUv(normalize(vDirection))).rgb;
  gl_FragColor = vec4(s * s * ${(PEAK * GAIN).toFixed(3)} * uNebula, 1.0);
}
`;

const STARS_VERT = /* glsl */ `
${SKY_UV}
uniform sampler2D uDust;
attribute vec4 aStar; // colore e luce
uniform float uReveal;
uniform float uPixel;
varying vec3 vColor;
void main() {
  gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
  // Le più luminose sembrano appena più grandi; nessuna è più piccola di un punto intero
  float size = 1.5 + 1.1 * smoothstep(0.25, 2.5, aStar.w);
  gl_PointSize = size * uPixel;
  float dust = texture2D(uDust, skyUv(normalize(position))).r;
  vColor = aStar.rgb * aStar.w * dust * uReveal * 2.2 / (size * size);
}
`;
const STARS_FRAG = /* glsl */ `
varying vec3 vColor;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  gl_FragColor = vec4(vColor * exp(-dot(p, p) * 9.0), 1.0);
}
`;

// Stelle come quelle vere: tantissime deboli e poche luminose (ogni volta che si raddoppia la luce
// sono quasi tre volte meno), un po' più fitte lungo la Via Lattea, dall'azzurro all'arancio ma mai
// sature. right, up, look: la vista sul fiore aperto
function makeStars({ right, up, look }) {
  const random = seeded(31);
  const gauss = () => Math.sqrt(-2 * Math.log(random() || 1e-9)) * Math.cos(2 * Math.PI * random());
  const position = new Float32Array(STARS * 3);
  const star = new Float32Array(STARS * 4);
  const TILT = 0.58; // la fascia della Via Lattea, come in bake_sky.mjs
  const along = right.clone().multiplyScalar(Math.cos(TILT)).addScaledVector(up, Math.sin(TILT));
  const across = right.clone().multiplyScalar(-Math.sin(TILT)).addScaledVector(up, Math.cos(TILT));
  const d = new THREE.Vector3();
  for (let i = 0; i < STARS; i++) {
    if (random() < 0.42) {
      const a = random() * Math.PI * 2;
      const b = 0.05 + gauss() * 0.16;
      d.copy(look).multiplyScalar(Math.cos(a)).addScaledVector(along, Math.sin(a)).multiplyScalar(Math.cos(b)).addScaledVector(across, Math.sin(b));
    } else {
      d.set(gauss(), gauss(), gauss());
    }
    d.normalize().multiplyScalar(RADIUS);
    position.set([d.x, d.y, d.z], i * 3);
    const light = Math.min(5, 0.12 * (1 - random()) ** -0.72);
    const warm = Math.min(1, Math.max(0, 0.42 + gauss() * 0.22));
    const cold = Math.max(0, 1 - warm * 2);
    const hot = Math.max(0, warm * 2 - 1);
    star.set([1 - 0.28 * cold, 1 - 0.16 * cold - 0.16 * hot, 1 - 0.36 * hot, light], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('aStar', new THREE.BufferAttribute(star, 4));
  return geometry;
}

// look: dove guarda la telecamera sul fiore aperto · pictures: le immagini della luce e della polvere,
// da loadSky (flowerData.js); senza, solo le stelle
export function createSky(look, pictures) {
  const right = new THREE.Vector3().crossVectors(look, THREE.Object3D.DEFAULT_UP).normalize();
  const up = new THREE.Vector3().crossVectors(right, look);
  const light = pictureTexture(pictures?.light, { wrapS: THREE.RepeatWrapping });
  const dust = pictureTexture(pictures?.dust, { wrapS: THREE.RepeatWrapping }, 255);
  const uniforms = {
    uSky: { value: light },
    uDust: { value: dust },
    uFrame: { value: new THREE.Matrix3().set(right.x, right.y, right.z, up.x, up.y, up.z, look.x, look.y, look.z) },
    uReveal: { value: 0 },
    uNebula: { value: 0 },
    uPixel: { value: 1 },
  };
  const options = { uniforms, depthWrite: false };
  const back = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS, 48, 24),
    new THREE.ShaderMaterial({ ...options, vertexShader: BACK_VERT, fragmentShader: BACK_FRAG, side: THREE.BackSide, depthTest: false }),
  );
  const stars = new THREE.Points(
    makeStars({ right, up, look }),
    new THREE.ShaderMaterial({ ...options, vertexShader: STARS_VERT, fragmentShader: STARS_FRAG, transparent: true, blending: THREE.AdditiveBlending }),
  );
  const group = new THREE.Group();
  [back, stars].forEach((o, k) => {
    o.frustumCulled = false;
    o.raycast = () => null;
    o.renderOrder = k - 10; // prima di tutto
    group.add(o);
  });
  return {
    group,
    // stars, nebula: quanto si vedono (0-1) · pixel: pixel dello schermo per px CSS
    update(stars, nebula, pixel) {
      uniforms.uReveal.value = stars;
      uniforms.uNebula.value = nebula;
      uniforms.uPixel.value = pixel;
    },
    dispose() {
      [light, dust].forEach(t => t.dispose());
      [back, stars].forEach(o => (o.geometry.dispose(), o.material.dispose()));
    },
  };
}
