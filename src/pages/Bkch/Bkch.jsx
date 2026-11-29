import './Bkch.css';

// bkch è una repo separata (bkch-crowdfunding) con la sua GitHub Page, servita sullo
// stesso dominio in /bkch-crowdfunding/: la includiamo con un iframe invece di copiarne il codice.
// Se la repo cambia nome cambia anche questo indirizzo.
const BKCH_URL = 'https://sposatomatiascarlos.github.io/bkch-crowdfunding/';

function Bkch() {
  return <iframe className="bkch" src={BKCH_URL} title="bkch" />;
}

export default Bkch;
