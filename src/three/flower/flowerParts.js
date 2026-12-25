import * as THREE from 'three';
import { compile } from '../warmUp.js';
import { pictureTexture } from './picture.js';
import { DISC_FRAG, DISC_VERT, GRAINS_FRAG, GRAINS_VERT, PETALS_FRAG, PETALS_VERT, POSE_FRAG, POSE_VERT, SHAPE_FRAG } from './shaders.js';

// I pezzi del fiore sulla scheda grafica (vedi shaders.js): la posa, la superficie, i grani e la
// galassia da cui arrivano. Condividono gli stessi uniform, che aggiorna FlowerWorld.

export const WAVES = 3; // onde di luce che attraversano il fiore insieme
// PETALS: quanti petali con una cerniera (la rosa); l'ibisco, mosso da ossa, non ne ha
const definesOf = ({ header }) => ({ WAVES, ...(header.rig === 'petals' && { PETALS: header.hinges.length }) });

const noRaycast = () => null; // i clic sono della cartella

// Quanti secondi dopo il primo si apre l'ultimo petalo. I petali fuori sono più grandi, e più lenti
const OPENING = { spread: 1.35, slow: 3.5, quick: 5 };

export function flowerUniforms(data, petals) {
  const { header } = data;
  const cols = Math.ceil(Math.sqrt(header.vertices));
  const rows = Math.ceil(header.vertices / cols);
  const vec = a => new THREE.Vector3().fromArray(a);
  const hinges = header.hinges ?? [];
  const uniforms = {
    uGrid: { value: new THREE.Vector2(cols, rows) },
    uRestMin: { value: vec(header.boxes.rest.min) },
    uRestSize: { value: vec(header.boxes.rest.size) },
    uPetalParts: { value: petals },
    uPosition: { value: null },
    uNormal: { value: null },
    uLight: { value: null },
  };
  if (header.rig === 'petals') {
    const last = hinges.length - 1;
    Object.assign(uniforms, {
      uOpenMin: { value: vec(header.boxes.open.min) },
      uOpenSize: { value: vec(header.boxes.open.size) },
      uHinge: { value: hinges.map(([x, y, z, azimuth]) => new THREE.Vector4(x, y, z, azimuth)) },
      uTurn: {
        value: hinges.map(([, , , , turn], k) => {
          const inner = 1 - k / last; // 0 il petalo più esterno, 1 il più interno
          return new THREE.Vector3(turn, OPENING.spread * inner ** 1.15, OPENING.slow + (OPENING.quick - OPENING.slow) * inner);
        }),
      },
    });
  } else {
    const bones = new THREE.DataTexture(data.matrices, header.bones * 3, header.frames, THREE.RGBAFormat, THREE.FloatType);
    bones.needsUpdate = true;
    Object.assign(uniforms, { uBones: { value: bones }, uFrames: { value: header.frames }, uBloomLength: { value: 3 } });
  }
  return uniforms;
}

const bytes = (array, size, normalized = true) => new THREE.BufferAttribute(array, size, normalized);

// 1. La posa: un punto per vertice, disegnato sul suo texel di tre texture. render() prima di
// disegnare la scena; prepare() compila il suo shader (vedi warmUp.js)
export function createPose(data, uniforms, gl) {
  const { header } = data;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('aRest', bytes(data.rest, 4));
  geometry.setAttribute('aRestNormal', bytes(data.restNormal, 4));
  geometry.setAttribute('aParam', bytes(data.param, 4));
  geometry.setAttribute('aPart', bytes(data.part, 1, false));
  const light = new THREE.InterleavedBuffer(data.light, 16);
  for (let k = 0; k < 4; k++) geometry.setAttribute(`aLight${k}`, new THREE.InterleavedBufferAttribute(light, 4, k * 4, true));
  const glow = new Uint8Array(header.vertices * 2);
  for (let i = 0; i < header.vertices; i++) glow.set([data.heart[i], data.sky[i]], i * 2);
  geometry.setAttribute('aGlow', bytes(glow, 2));
  if (header.rig === 'petals') {
    geometry.setAttribute('aOpen', bytes(data.open, 4));
    geometry.setAttribute('aOpenNormal', bytes(data.openNormal, 4));
    geometry.setAttribute('aPiece', bytes(data.piece, 1, false));
  } else {
    geometry.setAttribute('aBone', bytes(data.bone, 4, false));
  }
  geometry.setDrawRange(0, header.vertices);
  geometry.boundingSphere = new THREE.Sphere();
  const material = new THREE.ShaderMaterial({
    vertexShader: POSE_VERT,
    fragmentShader: POSE_FRAG,
    glslVersion: THREE.GLSL3,
    uniforms,
    defines: definesOf(data),
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(points);
  const camera = new THREE.Camera();
  const target = new THREE.WebGLRenderTarget(uniforms.uGrid.value.x, uniforms.uGrid.value.y, {
    count: 3,
    type: gl.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: false,
  });
  [uniforms.uPosition.value, uniforms.uNormal.value, uniforms.uLight.value] = target.textures;
  return {
    prepare: () => compile(gl, scene, camera, target),
    render() {
      const before = gl.getRenderTarget();
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      gl.setRenderTarget(before);
    },
    dispose() {
      target.dispose();
      geometry.dispose();
      material.dispose();
      uniforms.uBones?.value.dispose();
    },
  };
}

// 2. La superficie. Ogni petalo ha due facce, una per lato: di ognuna si disegna solo il davanti, se
// no, sottili come sono, si contenderebbero la profondità. Sta un filo indietro, così i grani che ci
// stanno sopra si vedono. forming(true): si sta formando, ed è trasparente (la rosa, vedi SHAPE_FRAG);
// poi non lo è più, e la scheda grafica disegna solo i petali che si vedono
export function createPetals(data, uniforms) {
  const defines = definesOf(data);
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(data.index, 1));
  geometry.setAttribute('aParam', bytes(data.param, 4));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);
  const options = { vertexShader: PETALS_VERT, uniforms, defines, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
  const layer = (material, order) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.raycast = noRaycast;
    mesh.renderOrder = order;
    return mesh;
  };
  const solid = layer(new THREE.ShaderMaterial({ ...options, fragmentShader: PETALS_FRAG }), -1);
  const veil = defines.PETALS
    ? [
        layer(new THREE.ShaderMaterial({ ...options, fragmentShader: SHAPE_FRAG, transparent: true, colorWrite: false }), -2),
        layer(new THREE.ShaderMaterial({ ...options, fragmentShader: PETALS_FRAG, transparent: true }), -1),
      ]
    : [];
  const group = new THREE.Group();
  group.add(solid, ...veil);
  return {
    object: group,
    forming(is) {
      solid.visible = !is;
      veil.forEach(mesh => (mesh.visible = is));
    },
    dispose: () => [geometry, solid.material, ...veil.map(mesh => mesh.material)].forEach(x => x.dispose()),
  };
}

// 3. I grani (dust, da loadFlower). show ne disegna solo una parte (0-1), sparsa ovunque. forming(true):
// il fiore si sta formando, e si disegnano anche dietro di lui (la rosa, vedi uBehind in shaders.js)
export function createGrains(data, { count, tri, bary, rnd, star }, uniforms) {
  const defines = definesOf(data);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('aTri', bytes(tri, 4, false));
  geometry.setAttribute('aBary', bytes(bary, 2));
  geometry.setAttribute('aRnd', bytes(rnd, 4));
  geometry.setAttribute('aStar', bytes(star, 4));
  geometry.setDrawRange(0, count);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);
  const layer = (behind, order) => {
    const material = new THREE.ShaderMaterial({
      vertexShader: GRAINS_VERT,
      fragmentShader: GRAINS_FRAG,
      uniforms: { ...uniforms, uBehind: { value: behind } },
      defines,
      transparent: true,
      depthWrite: false,
      depthTest: !behind,
      blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.raycast = noRaycast;
    points.renderOrder = order;
    return points;
  };
  const group = new THREE.Group();
  group.add(layer(0, 2));
  if (defines.PETALS) group.add(layer(1, -3));
  return {
    object: group,
    show: share => geometry.setDrawRange(0, Math.round(count * share)),
    forming(is) {
      if (defines.PETALS) group.children[1].visible = is;
    },
    dispose: () => [geometry, ...group.children.map(p => p.material)].forEach(x => x.dispose()),
  };
}

// La luce diffusa della galassia (picture: la sua immagine): anelli che si avvolgono con le stelle
// (arrival, da loadFlower: quando parte ogni anello, dal centro)
export function createDisc(data, { arrival }, uniforms, picture) {
  const rings = arrival.length - 1;
  const around = 96;
  const ring = new Float32Array((rings + 1) * (around + 1) * 3);
  const index = [];
  for (let k = 0; k <= rings; k++) {
    for (let j = 0; j <= around; j++) {
      const i = k * (around + 1) + j;
      ring.set([k / rings, (j / around) * Math.PI * 2, arrival[k]], i * 3);
      if (k < rings && j < around) index.push(i, i + 1, i + around + 1, i + 1, i + around + 2, i + around + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('aRing', new THREE.BufferAttribute(ring, 3));
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 6);
  const texture = pictureTexture(picture, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  const material = new THREE.ShaderMaterial({
    vertexShader: DISC_VERT,
    fragmentShader: DISC_FRAG,
    uniforms: { ...uniforms, uDisc: { value: texture } },
    defines: definesOf(data),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.raycast = noRaycast;
  mesh.renderOrder = data.header.rig === 'petals' ? -4 : 1; // la rosa, formandosi, la copre
  return {
    object: mesh,
    dispose() {
      texture.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
