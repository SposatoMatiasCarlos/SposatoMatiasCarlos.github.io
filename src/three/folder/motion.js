// Molle smorzate: s = { x, v }, posizione e velocità, verso target. k: quanto tira, c: quanto frena
// (con poco freno supera il bersaglio e rimbalza)
export function spring(s, target, delta, k, c) {
  const dt = Math.min(delta, 1 / 30) / 2;
  for (let n = 0; n < 2; n++) {
    s.v += (k * (target - s.x) - c * s.v) * dt;
    s.x += s.v * dt;
  }
  return s.x;
}

// Lo stesso per uno spostamento nello spazio (Vector3), verso zero
export function springBack(s, delta, k, c) {
  const dt = Math.min(delta, 1 / 30) / 2;
  for (let n = 0; n < 2; n++) {
    s.v.addScaledVector(s.x, -k * dt).multiplyScalar(1 - c * dt);
    s.x.addScaledVector(s.v, dt);
  }
}
