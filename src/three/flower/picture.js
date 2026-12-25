import { LinearFilter, Texture } from 'three';

// Una texture da un'immagine di loadSky o loadGalaxy (flowerData.js). Se non è arrivata è nera: la
// scena si vede lo stesso
export function pictureTexture(bitmap, options) {
  const texture = new Texture(bitmap ?? new ImageData(new Uint8ClampedArray([0, 0, 0, 255]), 1, 1));
  Object.assign(texture, { flipY: false, generateMipmaps: false, minFilter: LinearFilter, ...options });
  texture.needsUpdate = true;
  return texture;
}
