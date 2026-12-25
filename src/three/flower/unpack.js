// Il file di un fiore (public/flowers): la mesh con le sue due forme (chiusa e aperta) e, per ogni
// vertice, la luce già calcolata. Il formato è descritto in scripts/flowers/bake.mjs, che lo prepara.

const TYPES = { int8: Int8Array, uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array, float32: Float32Array };

// packed: il file, compresso
export async function unpack(packed) {
  const buffer = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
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
