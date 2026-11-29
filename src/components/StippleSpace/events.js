// Cose che passano nel cielo di <StippleSpace>: ogni tanto una cometa, un satellite che lampeggia,
// stelle cadenti e stelle che si accendono per un attimo.
// Qui si decide solo dove sono e quando: le disegna lo shader (vedi shader.js).
// Tutte le misure sono in px CSS, con y verso il basso.

export const FLARES = 2;

const between = (a, b) => a + Math.random() * (b - a);

// Ogni quanto (secondi, da … a …) e per quanto passa ognuna
const METEOR = { every: [6, 11], duration: 1.1, travel: 0.32, length: 170 };
const COMET = { every: [28, 45], duration: 18, length: [240, 340] };
const SATELLITE = { every: [22, 35], speed: 70, blink: 1.4 };
const FLARE = { every: [1.5, 4.5], duration: 1.6, length: [10, 18] };

export function createSkyEvents() {
  let w = 0;
  let h = 0;
  let unit = 1; // per rimpicciolire tutto sugli schermi piccoli
  let meteor = { at: 5 };
  let comet = { at: 16 };
  let satellite = { at: 24 };
  const flares = Array.from({ length: FLARES }, (_, i) => ({ at: 2 + i * 2.5 }));

  // Un punto a caso, lontano dalla cartella al centro
  const somewhere = () => {
    for (;;) {
      const x = Math.random() * w;
      const y = Math.random() * h;
      if (Math.hypot(x - w / 2, y - h / 2) > Math.min(w, h) * 0.22) return [x, y];
    }
  };

  return {
    resize(width, height) {
      w = width;
      h = height;
      unit = Math.min(Math.max(Math.min(w, h) / 900, 0.7), 1.2);
    },

    // Dice cosa disegnare all'istante t. still: niente movimento (riduci movimento), quindi niente
    update(t, still) {
      const out = { meteor: null, comet: null, satellite: null, flares: [] };
      if (still) return out;

      // Stella cadente: parte in alto e scende in diagonale
      if (t >= meteor.at) {
        const k = (t - meteor.at) / METEOR.duration;
        if (!meteor.from) {
          meteor.angle = 0.45 + between(-0.15, 0.15);
          meteor.from = [between(0.04, 0.6) * w, between(0.03, 0.18) * h];
        }
        if (k < 1) {
          const travel = METEOR.travel * Math.max(w, h) * k;
          out.meteor = {
            x: meteor.from[0] + Math.cos(meteor.angle) * travel,
            y: meteor.from[1] + Math.sin(meteor.angle) * travel,
            angle: meteor.angle,
            light: Math.sin(Math.PI * k),
            length: METEOR.length * Math.min(1, k * 3),
          };
        } else {
          meteor = { at: t + between(...METEOR.every) };
        }
      }

      // Cometa: attraversa lenta la parte alta dello schermo, con la coda dietro
      if (t >= comet.at) {
        const k = (t - comet.at) / COMET.duration;
        if (!comet.from) {
          const fromLeft = Math.random() < 0.5;
          comet.length = between(...COMET.length) * unit;
          comet.angle = (fromLeft ? 0 : Math.PI) + between(-0.2, 0.2) * (fromLeft ? 1 : -1);
          comet.from = [fromLeft ? -comet.length : w + comet.length, between(0.08, 0.4) * h];
          comet.travel = w + comet.length * 2;
        }
        if (k < 1) {
          out.comet = {
            x: comet.from[0] + Math.cos(comet.angle) * comet.travel * k,
            y: comet.from[1] + Math.sin(comet.angle) * comet.travel * k,
            angle: comet.angle,
            light: Math.sin(Math.PI * k) ** 0.5,
            length: comet.length,
          };
        } else {
          comet = { at: t + between(...COMET.every) };
        }
      }

      // Satellite: un puntino che attraversa dritto e lampeggia
      if (t >= satellite.at) {
        if (!satellite.from) {
          const angle = Math.random() * Math.PI * 2;
          const far = Math.hypot(w, h) / 2 + 10;
          const side = between(-0.35, 0.35) * Math.min(w, h);
          satellite.angle = angle;
          satellite.from = [w / 2 - Math.cos(angle) * far - Math.sin(angle) * side, h / 2 - Math.sin(angle) * far + Math.cos(angle) * side];
          satellite.duration = (far * 2) / SATELLITE.speed;
        }
        const k = (t - satellite.at) / satellite.duration;
        if (k < 1) {
          const travel = satellite.duration * SATELLITE.speed * k;
          out.satellite = {
            x: satellite.from[0] + Math.cos(satellite.angle) * travel,
            y: satellite.from[1] + Math.sin(satellite.angle) * travel,
            light: (t - satellite.at) % SATELLITE.blink < 0.14 ? 1 : 0.45,
          };
        } else {
          satellite = { at: t + between(...SATELLITE.every) };
        }
      }

      // Stelle che si accendono in una piccola croce e si spengono
      flares.forEach((flare, i) => {
        if (t < flare.at) return;
        const k = (t - flare.at) / FLARE.duration;
        if (!flare.pos) {
          flare.pos = somewhere();
          flare.length = between(...FLARE.length) * unit;
        }
        if (k < 1) out.flares.push({ x: flare.pos[0], y: flare.pos[1], length: flare.length * Math.sin(Math.PI * k) });
        else flares[i] = { at: t + between(...FLARE.every) };
      });

      return out;
    },
  };
}
