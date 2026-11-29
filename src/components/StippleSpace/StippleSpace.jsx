import { useEffect, useRef } from 'react';
import { createSkyEvents, FLARES } from './events.js';
import { GALAXY_FRAG, GALAXY_VERT, LABELS, PULSE_LIFE, PULSE_SPEED, PULSES, SKY_FRAG, SKY_VERT, SPARKLES } from './shader.js';
import './StippleSpace.css';

// Sfondo della Home: una galassia a spirale di puntini che gira piano attorno alla cartella dei
// progetti, che ne è il nucleo (vedi shader.js). Le sue stelle vengono sommate su una griglia e
// disegnate come puntini, con lo stesso dithering del resto del cielo. Quando la cartella si apre
// il nucleo si accende, la galassia accelera un po' e dal nucleo parte un'onda di luce del colore
// della cartella (anche aprendo una categoria). Attorno, stelle che pulsano e ogni tanto
// una cometa, un satellite o una stella cadente (vedi events.js).
// All'inizio la galassia si accende dal centro. Senza WebGL resta il fondo nero.

const FPS = 40; // movimenti lenti: bastano 30 fotogrammi al secondo, e si risparmia batteria
const REVEAL = 2.4; // secondi in cui la galassia si accende
const WAIT = 1500; // ms che la galassia aspetta al massimo la cartella (ready) prima di accendersi
const SPLAT = 3; // celle coperte dalla luce diffusa di una stella

// Stelle a quattro punte negli angoli: posizione in frazione dello schermo e lunghezza dei raggi in px.
// Quelle in alto stanno più giù della fascia con nome e contatti (vedi components/Profile)
const SPARKLE_SPOTS = {
  landscape: [[0.1, 0.2, 24], [0.88, 0.18, 18], [0.93, 0.84, 14], [0.07, 0.86, 16]],
  portrait: [[0.12, 0.15, 18], [0.88, 0.14, 14], [0.86, 0.93, 14], [0.1, 0.91, 12]],
};

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const rad = deg => (deg * Math.PI) / 180;

// Pseudo-casuale con seme: la galassia è sempre la stessa
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Stelle della galassia: per ognuna raggio, angolo, spessore e grandezza (vedi GALAXY_VERT).
// arms: quanti bracci · twist: di quanto si avvolgono, in radianti dal centro al bordo
function makeStars(count, arms, twist) {
  const rand = seeded(11);
  const sign = () => (rand() < 0.5 ? -1 : 1);
  const data = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    let x;
    let y;
    let h;
    if (rand() < 0.2) {
      // Rigonfiamento centrale: stelle fitte in tutte le direzioni, appena fuori dalla cartella
      // (quelle proprio al centro sarebbero coperte)
      const r = 0.08 + rand() ** 1.6 * 0.26;
      const a = rand() * Math.PI * 2;
      x = Math.cos(a) * r;
      y = Math.sin(a) * r;
      h = (rand() - 0.5) * 0.12 * (1 - r / 0.34);
    } else {
      // Bracci: la stella sta sulla linea del braccio, spostata a caso, di più lontano dal centro
      const r = 0.06 + rand() ** 1.25 * 0.94;
      const a = ((i % arms) / arms) * Math.PI * 2 + r * twist;
      const spread = 0.03 + 0.24 * r;
      x = Math.cos(a) * r + rand() ** 4 * sign() * spread;
      y = Math.sin(a) * r + rand() ** 4 * sign() * spread;
      h = rand() ** 2 * sign() * 0.03;
    }
    const size = 1.2 + rand() ** 3 * 0.8 + rand() ** 12 * 2.4; // poche stelle grandi e luminose
    data.set([Math.hypot(x, y), Math.atan2(y, x), h, size], i * 4);
  }
  return data;
}

function createProgram(gl, vert, frag) {
  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, vert));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const uniforms = {};
  return { program, u: name => (uniforms[name] ??= gl.getUniformLocation(program, name)) };
}

// bg, dot: colori del fondo e dei puntini; dotOuter: colore dei puntini ai bordi della galassia
// (quello di partenza: vedi edge) · cell: distanza tra i puntini in px (su uno schermo alto 900 px)
// galaxy: { stars, arms, twist, period, landscape, portrait } stelle sullo schermo più grande,
// bracci, avvolgimento, secondi per un giro e, per schermi orizzontali e verticali,
// { radius, tilt, roll }: raggio in frazione della larghezza, inclinazione e angolo in gradi
// folder(width, height): { x, y, size, label } centro e larghezza della cartella 3D in px,
// e { x, y, rx, ry } zona della sua scritta
// glow: ref con la luce della cartella (0 chiusa, 1 aperta)
// labelWidth: ref con la larghezza della scritta rispetto a quella di partenza (1), che allarga
// la sua zona sgombra
// zones: ref con le zone sgombre di altre scritte, [x, y, semiasse x, semiasse y] in px CSS
// (o null), che la cartella 3D aggiorna a ogni fotogramma
// pulse: ref con l'ultima onda di luce chiesta dalla cartella, { color }: ogni oggetto nuovo
// fa partire dal nucleo un'onda che accende le stelle di quel colore
// edge: ref con l'ultimo colore chiesto per i bordi della galassia, { color } (null: dotOuter):
// ogni oggetto nuovo lo fa arrivare dal nucleo insieme all'onda
// ready: ref che diventa true quando la cartella 3D è pronta: la galassia comincia ad accendersi
// allora (o dopo WAIT), a caricamento finito, così l'accensione non va a scatti
// pause: ref true mentre il cielo è coperto (da una scheda aperta): si ferma, e ripartendo il
// tempo riprende da dove era
function StippleSpace({ bg, dot, dotOuter, cell, galaxy, folder, glow, labelWidth, zones, pulse, edge, ready, pause, className = '' }) {
  const rootRef = useRef();

  useEffect(() => {
    // Il canvas nasce qui, così ogni montaggio ha il suo contesto WebGL e può liberarlo
    const canvas = document.createElement('canvas');
    rootRef.current.appendChild(canvas);
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false });
    let sky;
    let stars;
    try {
      sky = gl && createProgram(gl, SKY_VERT, SKY_FRAG);
      stars = gl && createProgram(gl, GALAXY_VERT, GALAXY_FRAG);
    } catch (error) {
      console.error(error);
    }
    if (!sky || !stars) {
      canvas.remove();
      return undefined;
    }

    // Un triangolo che copre lo schermo per il cielo, un punto per ogni stella della galassia
    const skyBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const starBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, makeStars(galaxy.stars, galaxy.arms, galaxy.twist), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(sky.program, 'aPos');
    const aStar = gl.getAttribLocation(stars.program, 'aStar');

    // Texture grande quanto la griglia dei puntini, in cui si somma la luce delle stelle
    const grid = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, grid);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();

    gl.useProgram(sky.program);
    gl.uniform3fv(sky.u('uBg'), rgb(bg));
    gl.uniform3fv(sky.u('uDot'), rgb(dot));
    gl.uniform1i(sky.u('uGalaxy'), 0);
    gl.blendFunc(gl.ONE, gl.ONE); // le stelle si sommano: dove sono fitte c'è più luce

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let size = null; // { width, height, dpr, spot, count, cols, rows, label }
    let light = 0;
    let wide = 1; // larghezza della zona sgombra della scritta, che insegue labelWidth
    const labels = new Float32Array(LABELS * 4);
    const zoneKey = () => JSON.stringify(zones?.current ?? null);
    let drawnZones = ''; // le zone dell'ultimo disegno, per il cielo fermo (vedi still)
    // Onde di luce in corso, una per canale della texture della galassia: { at, color } o null
    const waves = new Array(PULSES).fill(null);
    let lastPulse = pulse?.current ?? null; // quelle chieste prima di adesso non partono
    const pulseTimes = new Float32Array(PULSES);
    const pulseColors = new Float32Array(PULSES * 3);
    // Colore dei bordi della galassia: passa da edgeFrom a edgeTo con un fronte partito da edgeAt
    let edgeFrom = rgb(dotOuter);
    let edgeTo = edgeFrom;
    let edgeAt = -Infinity;
    let lastEdge = edge?.current ?? null; // come per le onde: conta solo quello chiesto da adesso
    let spin = 0;
    const events = createSkyEvents();
    const flares = new Float32Array(FLARES * 4);
    let raf = 0;
    let start = 0;
    let last = 0;
    let mounted = 0; // quando ha cominciato ad aspettare la cartella
    let pausedAt = 0; // quando si è fermato (vedi pause)

    const draw = (t, dt) => {
      if (!size) return;
      const { width, dpr, spot, count, cols, rows, label } = size;
      // La luce del nucleo sale e scende morbida; aperta la cartella, la galassia gira più svelta
      const target = glow?.current ?? 0;
      light += reduce ? target - light : (target - light) * Math.min(1, dt * 3);
      if (!reduce) spin += dt * ((Math.PI * 2) / galaxy.period) * (1 + 1.4 * light);
      // Onde di luce: ne parte una quando la cartella la chiede, nel canale libero o in quello
      // della più vecchia, e finisce dopo PULSE_LIFE secondi. Con meno movimento niente onde
      if (pulse?.current && pulse.current !== lastPulse) {
        lastPulse = pulse.current;
        if (!reduce) {
          let slot = waves.indexOf(null);
          if (slot < 0) slot = waves.reduce((oldest, wave, i) => (wave.at < waves[oldest].at ? i : oldest), 0);
          waves[slot] = { at: t, color: rgb(lastPulse.color) };
        }
      }
      waves.forEach((wave, i) => {
        if (wave && t - wave.at >= PULSE_LIFE) waves[i] = null;
        pulseTimes[i] = waves[i] ? t - waves[i].at : -1;
        if (waves[i]) pulseColors.set(waves[i].color, i * 3);
      });
      // Bordi della galassia: il colore nuovo parte dal nucleo con la velocità dell'onda (subito,
      // con meno movimento). Se il cambio prima era a metà, si riparte dal suo colore d'arrivo
      if ((edge?.current ?? null) !== lastEdge) {
        lastEdge = edge.current;
        edgeFrom = edgeTo;
        edgeTo = rgb(lastEdge.color ?? dotOuter);
        edgeAt = reduce ? -Infinity : t;
      }
      const edgeFront = Math.min((t - edgeAt) * PULSE_SPEED, 10);
      const tilt = rad(spot.tilt);
      const roll = rad(spot.roll);
      const radius = spot.radius * width * dpr;
      const reveal = 1 - (1 - Math.min(1, t / REVEAL)) ** 3;

      // Galassia: le stelle sommate nella texture della griglia
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.viewport(0, 0, cols, rows);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(stars.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, starBuffer);
      gl.enableVertexAttribArray(aStar);
      gl.vertexAttribPointer(aStar, 4, gl.FLOAT, false, 0, 0);
      gl.uniform1f(stars.u('uTime'), t);
      gl.uniform1f(stars.u('uReveal'), reveal);
      gl.uniform1f(stars.u('uGlow'), light);
      gl.uniform1fv(stars.u('uPulses'), pulseTimes);
      gl.uniform1f(stars.u('uSpin'), spin);
      gl.uniform1f(stars.u('uCosI'), Math.cos(tilt));
      gl.uniform1f(stars.u('uSinI'), Math.sin(tilt));
      gl.uniform1f(stars.u('uRoll'), roll);
      gl.uniform1f(stars.u('uScale'), radius);
      gl.enable(gl.BLEND);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      // Cielo: la griglia diventa puntini, con nucleo, stelle e stella cadente
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(sky.program);
      gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, grid);
      gl.uniform1f(sky.u('uTime'), t);
      gl.uniform1f(sky.u('uReveal'), reveal);
      gl.uniform1f(sky.u('uGlow'), light);
      gl.uniform3f(sky.u('uDisk'), Math.cos(tilt), roll, radius);
      // Zone sgombre delle scritte: quella sotto la cartella si allarga e si stringe con la
      // scritta, morbida; le altre (i nomi delle categorie) arrivano già pronte da zones
      const labelTarget = labelWidth?.current ?? 1;
      wide += reduce ? labelTarget - wide : (labelTarget - wide) * Math.min(1, dt * 6);
      labels.fill(0);
      labels.set([label.x * dpr, label.y * dpr, label.rx * wide * dpr, label.ry * dpr]);
      (zones?.current ?? []).slice(0, LABELS - 1).forEach((zone, i) => {
        if (zone) labels.set(zone.map(v => v * dpr), (i + 1) * 4);
      });
      gl.uniform4fv(sky.u('uLabels'), labels);
      if (reduce) drawnZones = zoneKey();

      // Stella cadente, cometa, satellite e stelle che si accendono (px CSS → px reali)
      const now = events.update(t, reduce);
      const { meteor, comet, satellite } = now;
      gl.uniform4f(sky.u('uMeteor'), ...(meteor ? [meteor.x * dpr, meteor.y * dpr, meteor.angle, meteor.light] : [0, 0, 0, 0]));
      gl.uniform1f(sky.u('uMeteorLen'), meteor ? meteor.length * dpr : 0);
      gl.uniform4f(sky.u('uComet'), ...(comet ? [comet.x * dpr, comet.y * dpr, comet.angle, comet.light] : [0, 0, 0, 0]));
      gl.uniform1f(sky.u('uCometLen'), comet ? comet.length * dpr : 1);
      gl.uniform3f(sky.u('uSatellite'), ...(satellite ? [satellite.x * dpr, satellite.y * dpr, satellite.light] : [0, 0, 0]));
      flares.fill(0);
      now.flares.forEach((flare, i) => flares.set([flare.x * dpr, flare.y * dpr, flare.length * dpr, 0], i * 4));
      gl.uniform4fv(sky.u('uFlares'), flares);
      gl.uniform3fv(sky.u('uPulseColors'), pulseColors);
      gl.uniform3fv(sky.u('uEdgeFrom'), edgeFrom);
      gl.uniform3fv(sky.u('uEdgeTo'), edgeTo);
      gl.uniform1f(sky.u('uEdgeFront'), edgeFront);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const vertical = height > width;
      const box = folder(width, height);
      events.resize(width, height);
      const step = cell * Math.min(Math.max(Math.min(width, height) / 900, 0.8), 1.1) * dpr;
      const cols = Math.ceil(canvas.width / step);
      const rows = Math.ceil(canvas.height / step);
      // Meno stelle sugli schermi piccoli, così la densità resta simile
      const count = Math.round(galaxy.stars * Math.min(1, Math.max(0.45, (width * height) / (1440 * 900))));
      size = { width, height, dpr, spot: vertical ? galaxy.portrait : galaxy.landscape, count, cols, rows, label: box.label };

      gl.bindTexture(gl.TEXTURE_2D, grid);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, grid, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      gl.useProgram(sky.program);
      gl.uniform2f(sky.u('uRes'), canvas.width, canvas.height);
      gl.uniform1f(sky.u('uCell'), step);
      gl.uniform2f(sky.u('uGrid'), cols, rows);
      gl.uniform2f(sky.u('uCenter'), box.x * dpr, box.y * dpr);
      // Stelle a quattro punte, centrate su una cella così i raggi sono righe di puntini
      const sparkles = new Float32Array(SPARKLES * 4);
      SPARKLE_SPOTS[vertical ? 'portrait' : 'landscape'].forEach(([x, y, length], i) => {
        const cx = (Math.floor((x * width * dpr) / step) + 0.5) * step;
        const cy = (Math.floor((y * height * dpr) / step) + 0.5) * step;
        sparkles.set([cx, cy, length * dpr, i / SPARKLES], i * 4);
      });
      gl.uniform4fv(sky.u('uSparkles'), sparkles);
      gl.useProgram(stars.program);
      gl.uniform2f(stars.u('uGrid'), cols, rows);
      gl.uniform1f(stars.u('uCell'), step);
      gl.uniform1f(stars.u('uSplat'), SPLAT);
      gl.uniform2f(stars.u('uCenter'), box.x * dpr, box.y * dpr);
      if (reduce) draw(REVEAL, 0);
    };

    const loop = now => {
      raf = requestAnimationFrame(loop);
      // Coperto da una scheda: niente disegno (né l'accensione, se non è ancora partita). Alla
      // ripresa tutti i tempi slittano della pausa, così niente salta in avanti
      if (pause?.current) {
        if (!pausedAt) pausedAt = now;
        return;
      }
      if (pausedAt) {
        const gap = now - pausedAt;
        pausedAt = 0;
        if (start) {
          start += gap;
          last += gap;
        }
        if (mounted) mounted += gap;
      }
      if (!start) {
        // Il cielo resta nero finché la cartella non è pronta (al massimo WAIT ms)
        if (!mounted) mounted = now;
        if (ready && !ready.current && now - mounted < WAIT) return;
        start = last = now;
      }
      // Mentre passa un'onda di luce (o il colore nuovo dei bordi) si disegna a 60 fotogrammi al
      // secondo, come la cartella: a 30 un fronte così veloce andrebbe a scatti
      const busy = waves.some(Boolean) || (now - start) / 1000 - edgeAt < 2 / PULSE_SPEED;
      if (now - last < 1000 / (busy ? 60 : FPS) - 2) return;
      draw((now - start) / 1000, (now - last) / 1000);
      last = now;
    };

    // Con meno movimento il cielo sta fermo e si ridisegna solo quando cambia la cartella
    // (la sua luce o le zone delle scritte)
    const still = () => {
      raf = requestAnimationFrame(still);
      const changed = (edge?.current ?? null) !== lastEdge || zoneKey() !== drawnZones;
      if ((glow?.current ?? 0) !== light || (labelWidth?.current ?? 1) !== wide || changed) {
        draw(REVEAL, 0);
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    raf = requestAnimationFrame(reduce ? still : loop);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    };
  }, [bg, dot, dotOuter, cell, galaxy, folder, glow, labelWidth, zones, pulse, edge, ready, pause]);

  return <div ref={rootRef} className={`stipple-space ${className}`} aria-hidden="true" />;
}

export default StippleSpace;
