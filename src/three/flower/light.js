import { Color, Vector3 } from 'three';
import { SH_BAND, SH_COUNT, shBasis } from './sh.js';

// Le luci del fiore, che gli arrivano come armoniche sferiche (vedi sh.js): una principale, bianca e
// morbida, dall'alto a sinistra; una viola da dietro, come se venisse dalle nebulose, che passa
// attraverso i petali e ne accende i bordi; una debole di fronte, che schiarisce le ombre. Le
// direzioni sono rispetto a chi guarda: x a destra, y in alto, z verso di noi. La cartella ha le
// sue, in FolderFloat3D.
// soft: quanto è larga la luce (radianti)
export const LIGHTS = {
  key: { from: new Vector3(-0.62, 0.62, 0.34).normalize(), color: new Color(1, 0.975, 0.94), power: 3.1, soft: 0.3 },
  back: { from: new Vector3(0.66, 0.2, -0.72).normalize(), color: new Color(0.5, 0.34, 1), power: 1.7, soft: 0.35 },
  fill: { from: new Vector3(0.45, -0.1, 0.88).normalize(), color: new Color(0.62, 0.68, 1), power: 0.22, soft: 0.6 },
};
const AMBIENT = new Color(0.055, 0.052, 0.085);

// Quanto ogni ordine delle armoniche resta nella luce che arriva su una superficie liscia e
// scoperta (l'integrale col coseno): serve al bocciolo, che ha solo la sua normale
const COSINE = [1, 2 / 3, 1 / 4, 0];

// scale: quella di ogni armonica nel file del fiore (header.lightScale). open e bud: la luce del
// momento, pronta per lo shader, da moltiplicare per i numeri di un vertice (fiore aperto) o per
// le armoniche della sua normale (bocciolo)
export function createSkyLight(scale) {
  const open = Array.from({ length: SH_COUNT }, () => new Vector3());
  const bud = Array.from({ length: SH_COUNT }, () => new Vector3());
  const basis = new Float32Array(SH_COUNT);
  const sum = new Float32Array(SH_COUNT * 3);
  function gather(lights, turn) {
    sum.fill(0);
    // Un cielo uniforme ha solo la prima armonica
    const flat = Math.sqrt(4 * Math.PI);
    sum[0] = AMBIENT.r * flat;
    sum[1] = AMBIENT.g * flat;
    sum[2] = AMBIENT.b * flat;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    for (const { direction: { x, y, z }, color, power, soft } of lights) {
      shBasis(c * x + s * z, y, c * z - s * x, basis);
      for (let i = 0; i < SH_COUNT; i++) {
        const l = SH_BAND[i];
        const k = basis[i] * power * Math.exp((-l * (l + 1) * soft * soft) / 2);
        sum[i * 3] += k * color.r;
        sum[i * 3 + 1] += k * color.g;
        sum[i * 3 + 2] += k * color.b;
      }
    }
  }
  return {
    open,
    bud,
    // lights: [{ direction (nel mondo, verso la luce), color, power, soft }] · turn: di quanto è girato
    // il fiore (la luce calcolata prima è quella del fiore dritto)
    set(lights, turn = 0) {
      gather(lights, 0);
      for (let i = 0; i < SH_COUNT; i++) bud[i].fromArray(sum, i * 3).multiplyScalar(COSINE[SH_BAND[i]]);
      if (turn !== 0) gather(lights, turn);
      for (let i = 0; i < SH_COUNT; i++) open[i].fromArray(sum, i * 3).multiplyScalar(scale[i]);
    },
  };
}
