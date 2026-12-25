import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { pace } from './pace.js';
import { photoTarget } from './warmUp.js';

// La "fotografia" della scena. Invece di disegnarla subito sullo schermo la si disegna in una
// texture con la luce vera (può superare il bianco), e poi:
// - bloom: le parti molto luminose spandono un alone, come in un obiettivo. Si rimpicciolisce
//   l'immagine più volte e poi la si riporta su sommando ogni passo: aloni larghi, lisci e leggeri
// - il bianco oltre il massimo si comprime piano invece di tagliarsi, senza toccare gli altri colori
// - i bordi dello schermo sono appena più scuri, e un'ombra di rumore fisso toglie gli scalini dai
//   neri sfumati
// Se la scheda grafica non ce la fa la fotografia è più piccola dello schermo (vedi pace.js), e alla
// fine si ingrandisce.
//
// Da mettere dentro <Scene>. bloom: quanto alone · vignette: quanto scurire i bordi (0-1)

const LEVELS = 6;

const FULL_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Dimezza: 13 letture attorno al punto (Jimenez, "Next Generation Post Processing in Call of
// Duty"). La prima volta i punti isolati fortissimi contano meno, se no l'alone sfarfalla
const DOWN_FRAG = /* glsl */ `
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform bool uFirst;
varying vec2 vUv;
vec3 at(float x, float y) { return clamp(texture2D(uSource, vUv + uTexel * vec2(x, y)).rgb, 0.0, 64.0); }
float weight(vec3 c) { return uFirst ? 1.0 / (1.0 + max(c.r, max(c.g, c.b))) : 1.0; }
void main() {
  vec3 a = at(-2.0, 2.0), b = at(0.0, 2.0), c = at(2.0, 2.0);
  vec3 d = at(-2.0, 0.0), e = at(0.0, 0.0), f = at(2.0, 0.0);
  vec3 g = at(-2.0, -2.0), h = at(0.0, -2.0), i = at(2.0, -2.0);
  vec3 j = at(-1.0, 1.0), k = at(1.0, 1.0), l = at(-1.0, -1.0), m = at(1.0, -1.0);
  vec3 boxes[5];
  boxes[0] = (j + k + l + m) * 0.25;
  boxes[1] = (a + b + d + e) * 0.25;
  boxes[2] = (b + c + e + f) * 0.25;
  boxes[3] = (d + e + g + h) * 0.25;
  boxes[4] = (e + f + h + i) * 0.25;
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int n = 0; n < 5; n++) {
    float w = (n == 0 ? 0.5 : 0.125) * weight(boxes[n]);
    sum += boxes[n] * w;
    total += w;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}
`;

// Raddoppia, sfumando
const UP_FRAG = /* glsl */ `
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uAmount;
varying vec2 vUv;
vec3 at(float x, float y) { return texture2D(uSource, vUv + uTexel * vec2(x, y)).rgb; }
void main() {
  vec3 c = at(0.0, 0.0) * 4.0 + (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 2.0;
  c += at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0);
  gl_FragColor = vec4(c / 16.0 * uAmount, 1.0);
}
`;

const FINAL_FRAG = /* glsl */ `
uniform sampler2D uSource;
uniform sampler2D uHalo;
uniform float uBloom;
uniform float uVignette;
uniform float uAspect;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(uSource, vUv).rgb + texture2D(uHalo, vUv).rgb * uBloom;
  vec2 d = (vUv - 0.5) * vec2(min(uAspect, 1.6), 1.0);
  c *= 1.0 - uVignette * smoothstep(0.35, 1.05, length(d));

  // Sopra SHOULDER la luce si comprime verso il bianco senza arrivarci mai; più è forte, più il
  // colore si schiarisce, come sulla pellicola (stessa idea di Khronos PBR Neutral)
  const float SHOULDER = 0.62;
  float peak = max(c.r, max(c.g, c.b));
  if (peak > SHOULDER) {
    float room = 1.0 - SHOULDER;
    float squeezed = 1.0 - room * room / (peak + room - SHOULDER);
    c *= squeezed / peak;
    c = mix(vec3(squeezed), c, 1.0 / (0.1 * (peak - squeezed) + 1.0));
  }
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
}
`;

function createEffects() {
  const triangle = new THREE.BufferGeometry();
  triangle.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const pass = (fragmentShader, uniforms, options) =>
    new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...options });
  const down = pass(DOWN_FRAG, { uSource: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: false } });
  const up = pass(UP_FRAG, { uSource: { value: null }, uTexel: { value: new THREE.Vector2() }, uAmount: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
  const final = pass(FINAL_FRAG, {
    uSource: { value: null },
    uHalo: { value: null },
    uBloom: { value: 0 },
    uVignette: { value: 0 },
    uAspect: { value: 1 },
  });
  const quad = new THREE.Mesh(triangle, final);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.Camera();
  const size = new THREE.Vector2();
  const last = new THREE.Vector2();
  let source = null;
  let halos = [];

  const free = () => {
    source?.dispose();
    halos.forEach(h => h.dispose());
  };
  const resize = gl => {
    gl.getDrawingBufferSize(size);
    const [w, h] = [size.x, size.y].map(x => Math.max(1, Math.round(x * pace.share)));
    if (source?.width !== w || source.height !== h) {
      source?.dispose();
      source = photoTarget(gl, w, h);
    }
    // Gli aloni restano in proporzione allo schermo: così sono sempre larghi uguale
    if (size.equals(last)) return;
    last.copy(size);
    halos.forEach(halo => halo.dispose());
    halos = Array.from(
      { length: LEVELS },
      (_, k) => new THREE.WebGLRenderTarget(Math.max(1, size.x >> (k + 1)), Math.max(1, size.y >> (k + 1)), { type: THREE.HalfFloatType, depthBuffer: false }),
    );
  };
  const draw = (gl, material, target) => {
    quad.material = material;
    gl.setRenderTarget(target);
    gl.render(scene, camera);
  };

  return {
    render(gl, world, eye, { bloom, vignette }) {
      resize(gl);
      gl.setRenderTarget(source);
      gl.clear();
      gl.render(world, eye);

      const clear = gl.autoClear;
      gl.autoClear = false;
      halos.forEach((halo, k) => {
        const from = k === 0 ? source : halos[k - 1];
        down.uniforms.uSource.value = from.texture;
        down.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
        down.uniforms.uFirst.value = k === 0;
        draw(gl, down, halo);
      });
      for (let k = LEVELS - 1; k > 0; k--) {
        up.uniforms.uSource.value = halos[k].texture;
        up.uniforms.uTexel.value.set(1 / halos[k].width, 1 / halos[k].height);
        up.uniforms.uAmount.value = 0.9;
        draw(gl, up, halos[k - 1]);
      }
      final.uniforms.uSource.value = source.texture;
      final.uniforms.uHalo.value = halos[0].texture;
      final.uniforms.uBloom.value = bloom / LEVELS;
      final.uniforms.uVignette.value = vignette;
      final.uniforms.uAspect.value = size.x / size.y;
      draw(gl, final, null);
      gl.autoClear = clear;
    },
    dispose() {
      free();
      triangle.dispose();
      [down, up, final].forEach(m => m.dispose());
    },
  };
}

function Effects({ bloom = 0.28, vignette = 0.35 }) {
  const effects = useMemo(() => createEffects(), []);
  useEffect(() => () => effects.dispose(), [effects]);
  const gl = useThree(s => s.gl);
  // Con priorità 1 è lui a disegnare, al posto di R3F, dopo tutti gli altri useFrame
  useFrame(({ scene, camera }) => effects.render(gl, scene, camera, { bloom, vignette }), 1);
  return null;
}

export default Effects;
