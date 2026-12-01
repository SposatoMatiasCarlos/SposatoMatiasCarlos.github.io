// Il fiore di particelle attorno alla cartella della Home (vedi src/three/flower).
// All'arrivo, nello spazio, una galassia si avvolge in un bocciolo che si apre, e nel suo cuore si
// scopre la cartella. I dati dei fiori li prepara
// scripts/flowers/build_flowers.py a partire da due modelli con licenza CC BY (il credito sta
// in fondo alla scheda "About me").
//
// Per ogni fiore:
// file: i dati (public/flowers) · count: quanti punti ha il file (sui telefoni se ne usa una
// parte, mobileShare)
// bud, open: dove guarda la telecamera sul bocciolo e sul fiore aperto (sulla galassia guarda
// come sul bocciolo, da più lontano). target: il punto guardato (il fiore aperto ha il centro
// in 0,0,0 e raggio 1; il bocciolo sta dove lo dicono i dati o warp), az ed el: da che lato e
// quanto dall'alto, in radianti, dist: distanza
// warp: il fiore si chiude nel bocciolo deformando lo spazio (la rosa, che nel file è aperta):
// asse (x, z) e base dei petali, raggio del bocciolo, di quanto solleva, gira a spirale e
// stringe in cima (vedi warp in src/three/flower/shaders.js). Senza: le ossa del file
// grain: quanto respirano i punti del fiore aperto, ognuno per conto suo (0: fermi)
// folder: la cartella sta nel cuore del fiore, rivolta verso di noi: larga size, da from (dentro
// il bocciolo) sale a to mentre il fiore si apre, e i petali la scoprono piano piano
// ring: aperta la cartella, i progetti girano su un'orbita attorno al fiore, con questo centro e
// raggio (in profondità depth volte più corta), orizzontale ma col retro più in basso di tilt
// gradi (vedi orbitPoint in place.js)
// petals: le prime parti del file che sono petali (prendono il colore della cartella aperta)
// partGain: quanto è luminosa ogni parte, nell'ordine del file · pollen: polline che sale
// dalle antere quando il fiore è aperto
const base = import.meta.env.BASE_URL;

export const flowers = {
  rose: {
    file: `${base}flowers/rose.bin`,
    count: 180000,
    mobileShare: 0.5,
    bud: { az: 0.35, el: 0.28, dist: 6.0 },
    open: { az: 0.3, el: 0.72, dist: 5.4, target: [0, 0.15, 0] },
    folder: { size: 0.34, from: [0.031, 0.15, 0.009], to: [0.031, 0.72, 0.009] },
    ring: { radius: 1.5, depth: 1, center: [0.03, 0.45, 0.01], tilt: -6 },
    warp: { axis: [0.031, 0.009], base: -0.46, radius: 0.4, lift: 0.95, twist: 1.4, taper: 0.5 },
    grain: 1,
    petals: 1,
    partGain: [1.2, 0.5, 0.55],
    pollen: false,
    credit: { title: 'Rose', author: 'Heliona', url: 'https://sketchfab.com/3d-models/6281bf3703584323bb4d8326f1f1b59d', license: 'CC BY 4.0' },
  },
  hibiscus: {
    file: `${base}flowers/hibiscus.bin`,
    count: 180000,
    mobileShare: 0.5,
    bud: { az: 0.25, el: 0.12, dist: 5.2 },
    open: { az: 0.3, el: 0.24, dist: 5.6, target: [0, 0, 0] },
    folder: { size: 0.34, from: [0, 0, 0], to: [0, 0.05, 0.35] },
    ring: { radius: 1.5, center: [0, 0, 0] },
    grain: 0,
    petals: 2,
    partGain: [0.8, 0.8, 1.1, 1.3, 0.9, 1.3, 0.7, 0.5],
    pollen: true,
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
