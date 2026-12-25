import { useState } from 'react';
import './Embed.css';

// La GitHub Page di un'altra repo, che sta sullo stesso dominio in /<repo>/: la si include con un
// iframe invece di copiarne il codice, e compare sfumando quando è caricata.
// Il percorso è relativo, così funziona su qualsiasi dominio del sito senza redirect (un redirect
// verso http verrebbe bloccato dal browser). In sviluppo, su localhost, quel percorso non esiste e
// si usa l'indirizzo pubblico. Se la repo cambia nome cambia anche questo indirizzo.
const ORIGIN = import.meta.env.DEV ? 'https://sposatomatiascarlos.github.io' : '';

// Appena caricata va ancora disegnata, e la prima volta il browser si può fermare per qualche decimo
// di secondo, inghiottendo la dissolvenza: done viene chiamata quando i fotogrammi scorrono senza
// intoppi da CALM millisecondi, o comunque dopo MOST
const CALM = 120;
const MOST = 1200;
function whenCalm(done) {
  const start = performance.now();
  let last = start;
  let smooth = start; // da quando scorrono
  requestAnimationFrame(function frame() {
    const now = performance.now();
    if (now - last > 40) smooth = now;
    last = now;
    if (now - smooth > CALM || now - start > MOST) done();
    else requestAnimationFrame(frame);
  });
}

function Embed({ repo, title }) {
  const [shown, setShown] = useState(false);
  return (
    <iframe
      className={`embed ${shown ? 'embed--shown' : ''}`}
      src={`${ORIGIN}/${repo}/`}
      title={title}
      onLoad={() => whenCalm(() => setShown(true))}
    />
  );
}

export default Embed;
