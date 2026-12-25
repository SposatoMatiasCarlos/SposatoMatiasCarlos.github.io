// Armoniche sferiche fino al terzo ordine: 16 numeri che descrivono, un po' sfocata, una luce che
// viene da tutto il cielo. scripts/flowers/bake.mjs calcola per ogni vertice del fiore quanta ne
// riceve e ne rimanda (ombre, rimbalzi, luce che attraversa i petali) per ognuna delle 16; qui la
// luce del momento diventa altri 16 numeri (vedi light.js), e il colore del vertice è il loro
// prodotto. Così le luci si possono muovere e l'ombreggiatura resta quella vera, a costo zero.

export const SH_COUNT = 16;

// I 16 valori nella direzione (x, y, z), di lunghezza 1
export function shBasis(x, y, z, out = new Float32Array(SH_COUNT)) {
  out[0] = 0.282095;
  out[1] = 0.488603 * y;
  out[2] = 0.488603 * z;
  out[3] = 0.488603 * x;
  out[4] = 1.092548 * x * y;
  out[5] = 1.092548 * y * z;
  out[6] = 0.315392 * (3 * z * z - 1);
  out[7] = 1.092548 * x * z;
  out[8] = 0.546274 * (x * x - y * y);
  out[9] = 0.590044 * y * (3 * x * x - y * y);
  out[10] = 2.890611 * x * y * z;
  out[11] = 0.457046 * y * (5 * z * z - 1);
  out[12] = 0.373176 * z * (5 * z * z - 3);
  out[13] = 0.457046 * x * (5 * z * z - 1);
  out[14] = 1.445306 * z * (x * x - y * y);
  out[15] = 0.590044 * x * (x * x - 3 * y * y);
  return out;
}

// L'ordine (0-3) di ognuno dei 16: più è alto, più è fine il dettaglio
export const SH_BAND = [0, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3];
