import * as THREE from 'three';

// Prepara la scheda grafica prima che la scena si muova, così niente si inceppa la prima volta che
// compare. Prima compila tutti gli shader insieme, senza fermare la pagina; poi disegna una volta
// tutto, anche quello ancora nascosto, in un quadratino che nessuno vede, e le mesh e le immagini si
// caricano. Il quadratino ha la stessa luce vera (half float) di Effects: three compila gli shader in
// modo diverso per lo schermo e per le texture.
// Intanto scene non va disegnata (o bloccherebbe la pagina finché gli shader non sono pronti).
// more: altre cose da preparare, funzioni che ritornano una promessa
export async function warmUp(gl, scene, camera, ...more) {
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  await Promise.all([compile(gl, scene, camera, target), ...more.map(prepare => prepare())]);
  const hidden = [];
  scene.traverse(o => {
    if (!o.visible) hidden.push(o);
  });
  hidden.forEach(o => (o.visible = true));
  into(gl, target, () => gl.render(scene, camera));
  hidden.forEach(o => (o.visible = false));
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
