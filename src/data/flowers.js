// Il fiore della Home (vedi src/three/flower). All'arrivo, nello spazio, una galassia si avvolge
// in un bocciolo che si apre, e nel suo cuore si compone la cartella dei progetti. I file dei fiori
// li prepara scripts/flowers/build_flowers.py da due modelli con licenza CC BY (il credito sta in
// fondo alla scheda "About me").
//
// Il fiore aperto ha il centro in 0,0,0 e raggio 1. Per ogni fiore:
// file: i dati (public/flowers); v cambia quando cambia il formato, così nessuno legge quelli vecchi
// petals: le prime parti del file che sono petali (prendono il colore della cartella aperta)
// veins: quanto si vedono le venature dei petali · eye: l'occhio al centro (colore, raggio)
// views: da dove si guarda la galassia, il bocciolo e il fiore aperto (vedi view.js). Senza target
// si guarda il centro del bocciolo
// folder: la cartella, rivolta verso di noi, larga size: da from, il cuore del fiore, salgono i
// punti che la compongono in to · late: di quanto aspettano (secondi), se il fiore ci mette di più ·
// fan: sopra di lei c'è solo cielo, e sui telefoni i progetti salgono lì a ventaglio
// ring: l'orbita dei progetti attorno al fiore: centro, raggio e di quanto è inclinata, in gradi
const base = import.meta.env.BASE_URL;

export const flowers = {
  rose: {
    file: `${base}flowers/rose.bin?v=2`,
    petals: 1,
    veins: 0.1,
    views: {
      galaxy: { az: 0.95, el: 0.6, dist: 11, roll: -0.2 },
      bud: { az: 0.55, el: 0.4, dist: 5.6 },
      open: { az: 0.3, el: 0.72, dist: 5.4, target: [0, 0.15, 0] },
    },
    folder: { size: 0.34, from: [0.031, 0.15, 0.009], to: [0.031, 0.72, 0.009], late: 0.3, fan: true },
    ring: { radius: 1.5, center: [0.03, 0.45, 0.01], tilt: -6 },
    credit: { title: 'Rose', author: 'Heliona', url: 'https://sketchfab.com/3d-models/6281bf3703584323bb4d8326f1f1b59d', license: 'CC BY 4.0' },
  },
  hibiscus: {
    file: `${base}flowers/hibiscus.bin?v=2`,
    petals: 2,
    veins: 0.26,
    eye: [0.3, 0.13, 0.62, 0.5],
    views: {
      galaxy: { az: 0.9, el: 0.6, dist: 6.4, roll: -0.2 },
      bud: { az: 0.5, el: 0.2, dist: 5.4 },
      open: { az: 0.3, el: 0.24, dist: 5.6, target: [0, 0, 0] },
    },
    folder: { size: 0.34, from: [0.02, 0, -0.2], to: [0, -0.14, 0.8], late: 0.7 },
    ring: { radius: 1.5, center: [0, 0, 0], tilt: 0 },
    credit: {
      title: 'Blooming hibiscus time-lapse animation',
      author: 'Zacxophone',
      url: 'https://sketchfab.com/3d-models/da147442fce045518f9e0eb6b97b3c06',
      license: 'CC BY 4.0',
    },
  },
};

// Quale fiore: ?flower=hibiscus nell'indirizzo per l'ibisco, altrimenti la rosa
const asked = new URLSearchParams(window.location.search).get('flower');
export const flowerName = asked in flowers ? asked : 'rose';
