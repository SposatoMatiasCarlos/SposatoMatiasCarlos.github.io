import { BoxGeometry, MathUtils, Matrix4, MeshStandardMaterial } from 'three';
import { density } from '../pace.js';
import { createGather, createGrain } from './gather.js';
import { folderBack, roundedRect } from './shapes.js';

// Com'è fatta la cartella: misure, colori, e i pezzi sulla scheda grafica.

// Misure in unità della cartella: stile macOS, larga 0.7
const W = 0.7;
const H = 0.51;
const R = 0.05;
const TAB = 0.07;
const FRONT = H * 0.76; // il fronte è più basso del retro
export const GAP = 0.07; // quanto sta davanti, alla cerniera
const deg = MathUtils.degToRad;
export const ANGLE = { back: deg(-8), rest: deg(16), hover: deg(24), open: deg(34) }; // retro e fronte
// Il foglio dentro: da chiusa sta nascosto dietro il fronte, da aperta spunta
export const PAPER = { rest: H * 0.45, hover: H * 0.53, open: H * 0.65, z: 0.03 };
export const LABEL = { y: -0.12, z: 0.36, size: 0.125 }; // la scritta sta sotto, e davanti ai petali
export const CENTER = (H + TAB + LABEL.y - LABEL.size) / 2; // a metà tra la cima della cartella e la scritta

// front è anche il colore che prendono i petali mentre è aperta. lit: come si vedono retro e fronte
// illuminati, per i punti che la compongono
export const COLORS = {
  back: '#7c4dff',
  front: '#b39dff',
  paper: '#f5f5f5',
  label: '#f5f5f5',
  lit: { back: '#7d56f5', front: '#9c89de' },
};

const POINTS = { wide: 5200, narrow: 3000, spread: 0.08 }; // il vortice: quanti, e quanto è largo il cuore da cui partono

export function createFolder(gl) {
  const top = H + TAB;
  const grain = createGrain(top);
  const geometry = {
    back: folderBack(W, H, R, TAB),
    front: roundedRect(W, FRONT, R),
    paper: new BoxGeometry(W * 0.84, H * 0.5, 0.01),
  };
  const surface = (color, roughness) => grain.on(new MeshStandardMaterial({ color, roughness }));
  const material = {
    back: surface(COLORS.back, 0.7),
    front: surface(COLORS.front, 0.55),
    paper: surface(COLORS.paper, 0.9),
  };
  // I punti da cui si compone: sul fronte e sulla parte del retro che spunta sopra (la striscia in
  // alto e la linguetta), com'è a cartella chiusa
  const narrow = Math.min(window.innerWidth, window.innerHeight) < 700;
  const edge = FRONT * Math.cos(ANGLE.rest);
  const gather = createGather(
    [
      { geometry: geometry.back, matrix: new Matrix4().makeRotationX(ANGLE.back), color: COLORS.lit.back, share: 0.3, keep: p => p.y > edge - 0.01 },
      { geometry: geometry.front, matrix: new Matrix4().makeTranslation(0, 0, GAP).multiply(new Matrix4().makeRotationX(ANGLE.rest)), color: COLORS.lit.front },
    ],
    narrow ? POINTS.narrow : POINTS.wide,
    top,
  );
  const { points } = gather;

  return {
    geometry,
    material,
    points,

    // body: il gruppo della cartella · place: quanto si è composta (place.js). I punti salgono dal
    // cuore del fiore e vanno sulla sua faccia, e dietro di loro, dal basso, lei diventa solida e
    // loro si spengono
    update(body, place) {
      body.updateWorldMatrix(true, false);
      grain.uniforms.uSolid.value = place.solid;
      grain.uniforms.uFolder.value.copy(body.matrixWorld).invert();
      points.visible = place.solid < 1;
      if (!points.visible) return;
      const u = points.material.uniforms;
      body.worldToLocal(u.uHeart.value.copy(place.heart));
      u.uSpread.value = POINTS.spread / place.scale;
      u.uGather.value = place.gather;
      u.uSolid.value = place.solid;
      u.uPixel.value = density(gl);
    },

    dispose() {
      [gather, ...Object.values(geometry), ...Object.values(material)].forEach(x => x.dispose());
    },
  };
}
