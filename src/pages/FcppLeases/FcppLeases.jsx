import './FcppLeases.css';

// fcpp-leases è una repo separata con la sua GitHub Page, servita sullo stesso
// dominio in /fcpp-leases/: la includiamo con un iframe invece di copiarne il codice.
// Il percorso è relativo, così funziona su qualsiasi dominio del sito senza redirect
// (un redirect verso http verrebbe bloccato dal browser). In sviluppo, su localhost,
// quel percorso non esiste e si usa l'indirizzo pubblico.
const FCPP_LEASES_URL = `${import.meta.env.DEV ? 'https://sposatomatiascarlos.github.io' : ''}/fcpp-leases/`;

function FcppLeases() {
  return <iframe className="fcpp-leases" src={FCPP_LEASES_URL} title="fcpp leases" />;
}

export default FcppLeases;
