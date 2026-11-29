import './BackButton.css';

// Pillola di vetro in basso a sinistra: lì non copre i titoli delle pagine incluse
// (fcpp leases ha il titolo in alto a sinistra, bkch un pannello in basso a destra)
function BackButton({ onClick }) {
  return (
    <button type="button" className="back-button" onClick={onClick} aria-label="Torna alla home">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          d="M19 12H5M11 6l-6 6 6 6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>home</span>
    </button>
  );
}

export default BackButton;
