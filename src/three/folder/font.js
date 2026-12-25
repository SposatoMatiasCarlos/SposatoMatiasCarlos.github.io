// Font delle scritte nella scena: Noto Sans, solo i caratteri latini (18 KB), servito dal sito.
// Licenza: SIL Open Font License, in public/fonts/OFL.txt
export const FOLDER_FONT = '/fonts/noto-sans-latin-400.woff';

// Per <Text>: il font, con i caratteri da preparare tutti insieme. Senza un font troika ne cerca
// uno su una CDN, con tre richieste in fila. Ogni scritta sta in un suo Suspense: se il font tarda,
// il resto della scena si vede lo stesso
export const TEXT = {
  font: FOLDER_FONT,
  characters: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 &/-.,',
};
