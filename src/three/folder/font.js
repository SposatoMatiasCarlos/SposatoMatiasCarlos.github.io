// Font delle scritte nella scena: Noto Sans, solo i caratteri latini (18 KB). Sta dentro il codice (inline):
// come file a parte, se la rete lo perdesse, cartella e progetti resterebbero senza nome.
// Licenza: SIL Open Font License, in public/fonts/OFL.txt
import font from '../../assets/noto-sans-latin-400.woff?inline';

// Per <Text>: senza un font troika ne cerca uno su una CDN, con tre richieste in fila. Ogni scritta sta
// in un suo Suspense: finché non è pronta, il resto della scena si vede lo stesso
export const TEXT = { font };
