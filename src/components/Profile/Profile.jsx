import './Profile.css';

// Icone dei contatti, nel colore del testo
const ICONS = {
  github: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"
      />
    </svg>
  ),
  linkedin: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="5" r="2.1" fill="currentColor" />
      <path
        fill="currentColor"
        d="M3.2 8.6h3.6V21H3.2zM9.6 8.6h3.5v1.8c.6-1.1 2-2.1 4.1-2.1 3.6 0 4.3 2.3 4.3 5.4V21h-3.6v-6.5c0-1.6-.1-3.3-2.1-3.3-2.1 0-2.5 1.5-2.5 3.2V21H9.6z"
      />
    </svg>
  ),
  mail: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M3.8 7.2 12 13l8.2-5.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
};

// In alto nella Home, sopra il fiore: a sinistra il nome e una riga su di me (cliccando si apre
// la scheda "About me", lo dice la freccia), a destra i contatti, raccolti in un pannello di
// vetro alto quanto la scheda del nome. Testi e link in src/data/profile.js (sugli schermi
// stretti la riga corta). onOpen: apre la scheda "About me"
function Profile({ profile, onOpen }) {
  return (
    <header className="profile">
      <button type="button" className="profile__card" onClick={onOpen} aria-haspopup="dialog">
        <span className="profile__text">
          <span className="profile__name">{profile.name}</span>
          <span className="profile__tagline">
            <span className="profile__tagline-long">{profile.tagline}</span>
            <span className="profile__tagline-short" aria-hidden="true">
              {profile.taglineShort}
            </span>
          </span>
        </span>
        <svg className="profile__more" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <nav className="profile__links" aria-label="Contacts">
        {profile.links.map(link => (
          <a
            key={link.id}
            className="profile__link"
            href={link.href}
            aria-label={link.label}
            title={link.title}
            {...(link.href.startsWith('http') && { target: '_blank', rel: 'noopener noreferrer' })}
          >
            {ICONS[link.id]}
          </a>
        ))}
      </nav>
    </header>
  );
}

export default Profile;
