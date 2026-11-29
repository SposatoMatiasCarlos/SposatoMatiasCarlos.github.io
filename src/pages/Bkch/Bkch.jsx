import './Bkch.css';

// bkch è una repo separata (bkch-crowdfunding) con la sua GitHub Page, servita sullo
// stesso dominio in /bkch-crowdfunding/: la includiamo con un iframe invece di copiarne il codice.
// Il percorso è relativo, così funziona su qualsiasi dominio del sito senza redirect
// (un redirect verso http verrebbe bloccato dal browser). In sviluppo, su localhost,
// quel percorso non esiste e si usa l'indirizzo pubblico.
// Se la repo cambia nome cambia anche questo indirizzo.
const BKCH_URL = `${import.meta.env.DEV ? 'https://sposatomatiascarlos.github.io' : ''}/bkch-crowdfunding/`;

function Bkch() {
  return <iframe className="bkch" src={BKCH_URL} title="bkch" />;
}

export default Bkch;
