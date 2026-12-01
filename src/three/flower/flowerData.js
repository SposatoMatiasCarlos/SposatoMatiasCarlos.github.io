// Dati di un fiore (formato in scripts/flowers/build_flowers.py). Il download parte una volta
// sola, appena qualcuno lo chiede: la Home lo chiede subito, prima ancora di three.js.
const cache = new Map();

export function loadFlower(file) {
  if (!cache.has(file)) {
    cache.set(
      file,
      fetch(file)
        .then(r => {
          if (!r.ok) throw new Error(`${file}: ${r.status}`);
          return r.arrayBuffer();
        })
        .then(parse),
    );
    cache.get(file).catch(() => cache.delete(file)); // un errore si può riprovare
  }
  return cache.get(file);
}

function parse(buffer) {
  const headerLength = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength)));
  const n = header.count;
  let offset = 4 + headerLength;
  const take = (Type, length) => {
    const array = new Type(buffer, offset, length);
    offset += array.byteLength;
    return array;
  };
  return {
    header,
    position: take(Uint16Array, n * 3),
    normal: take(Int8Array, n * 4), // xyz e, nell'ultimo byte, la parte del fiore
    skin: take(Uint8Array, n * 4), // osso 0, osso 1, peso dell'osso 0, distanza dal centro
    bones: take(Float32Array, header.frames * header.bones * 12),
  };
}
