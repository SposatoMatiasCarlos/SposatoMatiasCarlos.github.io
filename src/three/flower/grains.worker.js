import { makeGrains } from './grains.js';

self.onmessage = ({ data: { flower, petals, count } }) => {
  const grains = makeGrains(flower, petals, count);
  self.postMessage(
    grains,
    Object.values(grains).map(a => a.buffer),
  );
};
