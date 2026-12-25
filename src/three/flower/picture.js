import { LinearFilter, Texture } from 'three';

// Una texture da un'immagine di loadSky o loadGalaxy (flowerData.js). Se non è arrivata è di un colore
// solo, missing (0-255): la scena si vede lo stesso
export function pictureTexture(bitmap, options, missing = 0) {
  const texture = new Texture(bitmap ?? new ImageData(new Uint8ClampedArray([missing, missing, missing, 255]), 1, 1));
  Object.assign(texture, { flipY: false, generateMipmaps: false, minFilter: LinearFilter, ...options });
  texture.needsUpdate = true;
  return texture;
}
