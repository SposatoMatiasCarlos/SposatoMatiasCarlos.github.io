import * as THREE from 'three';

// La texture in cui si fotografa la scena (vedi Effects.jsx): ha la luce vera (half float), che può
// superare il bianco, e i bordi lisci. Dove i pixel sono piccolissimi (i telefoni) o tantissimi per i
// bordi bastano due campioni: di più non si vedono, e costano
export function photoTarget(gl, width, height) {
  const screen = gl.getDrawingBufferSize(new THREE.Vector2());
  const samples = window.devicePixelRatio >= 2 || screen.x * screen.y > 5e6 ? 2 : 4;
  return new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false });
}

// Prepara la scheda grafica prima che la scena si muova, così niente si inceppa la prima volta che
// compare. Prima compila tutti gli shader insieme, senza fermare la pagina; poi disegna una volta
// tutto, anche quello ancora nascosto, in un quadratino che nessuno vede, e le mesh e le immagini si
// caricano. Il quadratino è come la texture vera: per una diversa three o la scheda grafica dovrebbero
// preparare tutto un'altra volta, e lo farebbero a metà dell'animazione.
// Intanto scene non va disegnata (o bloccherebbe la pagina finché gli shader non sono pronti).
// first: quello che si disegna prima di scene, { prepare, render } (vedi createPose in flowerParts.js) ·
// late: una promessa, per quello che in scene deve ancora arrivare
export async function warmUp(gl, scene, camera, first, late) {
  const target = photoTarget(gl, 4, 4);
  await Promise.all([compile(gl, scene, camera, target), first.prepare(), late]);
  await compile(gl, scene, camera, target); // quello che è arrivato intanto
  const changed = [];
  scene.traverse(o => {
    changed.push([o, o.visible, o.frustumCulled]);
    o.visible = true;
    o.frustumCulled = false;
  });
  first.render();
  into(gl, target, () => gl.render(scene, camera));
  changed.forEach(([o, visible, frustumCulled]) => Object.assign(o, { visible, frustumCulled }));
  target.dispose();
}

// Compila gli shader di scene per quando sarà disegnata in target
export const compile = (gl, scene, camera, target) => into(gl, target, () => gl.compileAsync(scene, camera));

function into(gl, target, draw) {
  const before = gl.getRenderTarget();
  gl.setRenderTarget(target);
  const result = draw();
  gl.setRenderTarget(before);
  return result;
}
