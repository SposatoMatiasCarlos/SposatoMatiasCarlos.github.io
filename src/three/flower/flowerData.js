import FlowerWorker from './flower.worker.js?worker';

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

// Il fiore (data, vedi unpack.js) e i suoi grani di luce (dust, vedi grains.js; sui telefoni sono meno).
// Li prepara un worker, così intanto la pagina non si ferma
export const GRAINS = { wide: 150000, narrow: 64000 };
export const loadFlower = ({ file, petals }) =>
  once(file, async () => {
    const worker = new FlowerWorker();
    try {
      const packed = await (await get(file)).arrayBuffer();
      const count = Math.min(window.innerWidth, window.innerHeight) < 700 ? GRAINS.narrow : GRAINS.wide;
      return await new Promise((resolve, reject) => {
        worker.onmessage = e => resolve(e.data);
        worker.onerror = reject;
        worker.postMessage({ packed, petals, count }, [packed]);
      });
    } finally {
      worker.terminate();
    }
  });

// Le immagini di scripts/sky/build_sky.py, che il browser decodifica fuori dal thread della pagina (v
// cambia quando ne cambia una, così nessuno vede quelle vecchie). Il cielo: la luce, e la polvere
// davanti alle stelle
const image = name =>
  once(name, async () => {
    const r = await get(`${import.meta.env.BASE_URL}${name}.webp?v=2`);
    return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' });
  });
export const loadSky = async () => {
  const [light, dust] = await Promise.all([image('sky'), image('dust')]);
  return { light, dust };
};
export const loadGalaxy = () => image('galaxy');
