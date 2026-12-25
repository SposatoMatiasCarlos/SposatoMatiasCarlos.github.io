import { makeGrains } from './grains.js';
import { unpack } from './unpack.js';

// Prepara il fiore per la scena: apre il suo file (packed) e sceglie i suoi grani. Le liste di numeri
// passano alla pagina senza copiarle
self.onmessage = async ({ data: { packed, petals, count } }) => {
  try {
    const data = await unpack(packed);
    const dust = { count, ...makeGrains(data, petals, count) };
    const lists = [...Object.values(data), ...Object.values(dust)].filter(ArrayBuffer.isView);
    self.postMessage({ data, dust }, lists.map(list => list.buffer));
  } catch (error) {
    // (qui dentro la pagina non se ne accorgerebbe)
    setTimeout(() => {
      throw error;
    });
  }
};
