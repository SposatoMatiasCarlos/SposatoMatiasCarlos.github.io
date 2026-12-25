import GrainsWorker from './grains.worker.js?worker';

// Quello che serve alla scena: il fiore e i suoi grani, il cielo, la galassia. Ogni cosa una volta
// sola, appena qualcuno la chiede: la Home le chiede subito, prima ancora che arrivi three.js (qui non
// serve), e tornandoci da un progetto sono già pronte.
const cache = new Map();

function once(name, start) {
  if (!cache.has(name)) {
    const loading = start();
    cache.set(name, loading);
    loading.catch(() => cache.delete(name)); // un errore si può riprovare
  }
  return cache.get(name);
}

async function get(file) {
  const r = await fetch(file);
  if (!r.ok) throw new Error(`${file}: ${r.status}`);
  return r;
}

// Il fiore: la mesh con le sue due forme (chiusa e aperta) e, per ogni vertice, la luce già
// calcolata. Il formato è descritto in scripts/flowers/bake.mjs, che lo prepara
export const loadFlower = ({ file }) =>
  once(file, async () => {
    const { body } = await get(file);
    return parse(await new Response(body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  });

// I suoi grani di luce (vedi grains.js), appena il fiore è arrivato. Sui telefoni sono meno
export const GRAINS = { wide: 150000, narrow: 64000 };
export const loadGrains = flower =>
  once(`${flower.file} grani`, async () => {
    const data = await loadFlower(flower);
    const count = Math.min(window.innerWidth, window.innerHeight) < 700 ? GRAINS.narrow : GRAINS.wide;
    const worker = new GrainsWorker();
    try {
      return await new Promise((resolve, reject) => {
        worker.onmessage = e => resolve({ count, ...e.data });
        worker.onerror = reject;
        const { header, index, param, part, open, rest } = data;
        worker.postMessage({ flower: { header, index, param, part, open, rest }, petals: flower.petals, count });
      });
    } finally {
      worker.terminate();
    }
  });

// Le immagini di scripts/sky/build_sky.py, che il browser decodifica fuori dal thread della pagina.
// L'alfa del cielo non è una trasparenza (vedi sky.js): non deve toccare i colori
const image = name =>
  once(name, async () => {
    const r = await get(`${import.meta.env.BASE_URL}${name}.webp`);
    return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  });
export const loadSky = () => image('sky');
export const loadGalaxy = () => image('galaxy');

const TYPES = { int8: Int8Array, uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array };

function parse(buffer) {
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length)));
  const bytes = new Uint8Array(buffer);
  const flower = { header };
  let offset = 4 + length;
  for (const { name, type, components, count } of header.data) {
    const Type = TYPES[type];
    const size = Type.BYTES_PER_ELEMENT;
    if (type === 'float32') flower[name] = new Type(buffer.slice(offset, offset + count * size));
    else flower[name] = decode(bytes, offset, Type, components, count);
    offset += count * components * size;
  }
  return flower;
}

// Le componenti sono una dopo l'altra, ognuna come differenze dal valore prima (il segno sta
// nell'ultimo bit), i byte alti prima dei bassi. Quelle a gruppi di 3 diventano a gruppi di 4: la
// GPU le vuole allineate
function decode(bytes, offset, Type, components, count) {
  const size = Type.BYTES_PER_ELEMENT;
  const stride = components === 3 ? 4 : components;
  const out = new Type(count * stride);
  for (let c = 0; c < components; c++) {
    const plane = offset + c * count * size;
    let value = 0;
    for (let i = 0; i < count; i++) {
      let z = 0;
      for (let k = 0; k < size; k++) z = z * 256 + bytes[plane + k * count + i];
      value += z % 2 ? -(z + 1) / 2 : z / 2;
      out[i * stride + c] = value;
    }
  }
  return out;
}
