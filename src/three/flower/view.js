import { MathUtils, Quaternion, Vector3 } from 'three';

// La telecamera del fiore. All'arrivo scorre in un'unica curva, senza fermarsi: dalla galassia,
// vista da lontano e un po' di sbieco, al bocciolo, al fiore aperto (flower.views in
// src/data/flowers.js: target, il punto guardato; az ed el, da che lato e quanto dall'alto, in
// radianti; dist, da quanto lontano; roll, quanto è inclinata). Poi la gira il puntatore,
// trascinando lo sfondo, e muovendolo si sposta appena, per la profondità.

export const FOV = 34;
const COMPOSE = 0.07; // quanto il fiore sta più in basso del centro dello schermo (in altezze)
// Trascinata: radianti per altezza dello schermo, altezze possibili (radianti sopra l'orizzonte),
// quanto in fretta si ferma quando la si lascia (smorzamento al secondo)
const ORBIT = { speed: 3.2, el: [0.2, 1.35], coast: 2.6 };
const PARALLAX = [0.055, 0.035]; // di quanto si sposta col puntatore ai bordi dello schermo (radianti)
const DRAG_FROM = 5; // px: da qui una pressione diventa un trascinamento
const KEYS = ['az', 'el', 'dist', 'roll'];

// Catmull-Rom: passa per b a t=0 e per c a t=1 senza fermarsi (a e d: i punti prima e dopo)
const spline = (a, b, c, d, t) =>
  0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);

export const direction = (az, el, out = new Vector3()) => out.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));

// views: [galassia, bocciolo, fiore aperto] · still: niente movimenti da soli (riduci movimento)
export function createView(views, still) {
  const view = { target: new Vector3(), az: 0, el: 0, dist: 1, roll: 0 };
  const open = views[2];
  const orbit = { az: 0, el: 0, toAz: 0, toEl: 0, speed: 0, down: null, moving: false };
  const lean = { x: 0, y: 0 };
  const tilt = new Quaternion();
  const ahead = new Vector3(0, 0, 1);
  let farther = 1;
  let height = 1;
  let lowered = 0;

  // c: 0 galassia, 0.5 bocciolo, 1 fiore aperto
  function follow(c) {
    const from = c < 0.5 ? 0 : 1;
    const t = Math.min(1, (c - from * 0.5) * 2);
    const [p, q, r, s] = [Math.max(0, from - 1), from, from + 1, Math.min(2, from + 2)].map(k => views[k]);
    for (const k of KEYS) view[k] = spline(p[k] ?? 0, q[k] ?? 0, r[k] ?? 0, s[k] ?? 0, t);
    view.target.set(...[0, 1, 2].map(k => spline(p.target[k], q.target[k], r.target[k], s.target[k], t)));
    view.dist *= farther;
  }

  return {
    orbit,
    get target() {
      return view.target;
    },

    // Sugli schermi stretti si allontana, così il fiore aperto ci sta in largo
    resize(camera, w, h) {
      height = h;
      const half = Math.tan(MathUtils.degToRad(FOV / 2));
      farther = Math.max(1, 1.15 / (half * (w / h) * open.dist));
      camera.fov = FOV;
      camera.near = 0.1;
      camera.far = 120;
      camera.setViewOffset(w, h, 0, -h * (COMPOSE + lowered), w, h);
      camera.updateProjectionMatrix();
    },

    // Abbassa il fiore sullo schermo, per fare posto sopra (in altezze)
    lower(camera, amount) {
      if (Math.abs(amount - lowered) < 1e-5) return;
      lowered = amount;
      camera.view.offsetY = -height * (COMPOSE + lowered);
      camera.updateProjectionMatrix();
    },

    // progress: a che punto è l'arrivo (0-1) · pointer: dov'è il puntatore (da -1 a 1), null se non c'è
    update(camera, progress, pointer, dt) {
      follow(progress);
      if (!orbit.down && orbit.speed !== 0) {
        orbit.toAz += orbit.speed * dt;
        orbit.speed *= Math.exp(-ORBIT.coast * dt);
        if (Math.abs(orbit.speed) < 0.002) orbit.speed = 0;
      }
      orbit.az = still ? orbit.toAz : MathUtils.damp(orbit.az, orbit.toAz, 12, dt);
      orbit.el = still ? orbit.toEl : MathUtils.damp(orbit.el, orbit.toEl, 12, dt);
      const free = pointer && !still && !orbit.moving ? progress ** 4 : 0;
      lean.x = MathUtils.damp(lean.x, (pointer?.x ?? 0) * free, 2.2, dt);
      lean.y = MathUtils.damp(lean.y, (pointer?.y ?? 0) * free, 2.2, dt);
      const el = MathUtils.clamp(view.el + orbit.el - lean.y * PARALLAX[1], 0.05, 1.45);
      direction(view.az + orbit.az + lean.x * PARALLAX[0], el, camera.position).multiplyScalar(view.dist).add(view.target);
      camera.lookAt(view.target);
      if (Math.abs(view.roll) > 1e-4) camera.quaternion.multiply(tilt.setFromAxisAngle(ahead, view.roll));
      camera.updateMatrixWorld();
    },

    // Il trascinamento. ready(): se si può (a fiore aperto) · grabbing(): se intanto si sta
    // trascinando un progetto (allora la telecamera sta ferma)
    listen(dom, ready, grabbing) {
      const down = e => {
        if (!ready() || (e.pointerType === 'mouse' && e.button !== 0)) return;
        orbit.down = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, at: performance.now() };
        orbit.speed = 0;
      };
      const move = e => {
        const d = orbit.down;
        if (!d || e.pointerId !== d.id) return;
        if (grabbing()) {
          orbit.down = null;
          return;
        }
        if (!orbit.moving) {
          if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < DRAG_FROM) return;
          orbit.moving = true;
          document.body.classList.add('grabbing');
        }
        const k = ORBIT.speed / Math.max(height, 1);
        const now = performance.now();
        const turn = -(e.clientX - d.x) * k;
        orbit.toAz += turn;
        orbit.toEl = MathUtils.clamp(orbit.toEl + (e.clientY - d.y) * k, ORBIT.el[0] - open.el, ORBIT.el[1] - open.el);
        orbit.speed = MathUtils.lerp(orbit.speed, turn / Math.max(0.008, (now - d.at) / 1000), 0.5);
        Object.assign(d, { x: e.clientX, y: e.clientY, at: now });
      };
      const up = e => {
        const d = orbit.down;
        if (!d || e.pointerId !== d.id) return;
        // Lasciata ferma, resta ferma; lasciata in corsa, continua un po'
        if (performance.now() - d.at > 80) orbit.speed = 0;
        orbit.down = null;
        if (orbit.moving) document.body.classList.remove('grabbing');
        orbit.moving = false;
      };
      dom.addEventListener('pointerdown', down);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      return () => {
        if (orbit.moving) document.body.classList.remove('grabbing');
        dom.removeEventListener('pointerdown', down);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      };
    },
  };
}
