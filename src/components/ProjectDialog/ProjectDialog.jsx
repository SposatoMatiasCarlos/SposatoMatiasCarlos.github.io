import { useEffect, useRef, useState } from 'react';
import './ProjectDialog.css';

// Un link della scheda: quelli verso altri siti si aprono in una nuova scheda del browser, con ↗
function CardLink({ href, primary, children }) {
  const external = href.startsWith('http');
  return (
    <a
      className={`project-dialog__link ${primary ? 'project-dialog__link--primary' : ''}`}
      href={href}
      {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
    >
      {children}
      {external && <span aria-hidden="true">↗</span>}
    </a>
  );
}

// Scheda di un progetto: titolo, descrizione, tecnologie e link.
// Serve anche per la scheda "About me" (vedi data/profile.js), che al posto di repo e page ha
// links: [{ label, href }], il primo in evidenza, e tagsLabel come nome della lista di tag; in
// fondo, piccolo, il credito del modello 3D del fiore (credit: { title, author, url, license }).
// È un <dialog> nativo: tiene il focus dentro e si chiude con Esc, col × o cliccando fuori.
// onOpenPage(page): apre la pagina interna del progetto (la sua GitHub Page), se ce l'ha.
function ProjectDialog({ project: current, onClose, onOpenPage }) {
  const ref = useRef();
  // Mentre si chiude mostra ancora l'ultimo progetto (la chiusura è animata, vedi il CSS)
  const [project, setProject] = useState(current);
  if (current && current !== project) setProject(current);

  useEffect(() => {
    const dialog = ref.current;
    if (current && !dialog.open) {
      dialog.showModal();
      // Il focus parte dalla scheda e non dalla ×, che altrimenti si accende appena aperta
      dialog.querySelector('.project-dialog__card').focus();
    } else if (!current && dialog.open) {
      dialog.close();
    }
  }, [current]);

  return (
    <dialog
      ref={ref}
      className="project-dialog"
      aria-labelledby="project-dialog-title"
      onClose={onClose}
      onClick={e => {
        // Il clic sullo sfondo arriva al <dialog> stesso, quello sulla scheda no
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {project && (
        <article className="project-dialog__card" tabIndex={-1}>
          <button type="button" className="project-dialog__close" onClick={onClose} aria-label="Close">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
          <p className="project-dialog__kind">{project.kind}</p>
          <h2 id="project-dialog-title">{project.name}</h2>
          <p className="project-dialog__description">{project.description}</p>
          <ul className="project-dialog__tags" aria-label={project.tagsLabel ?? 'Built with'}>
            {project.tags.map(tag => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
          <div className="project-dialog__links">
            {project.links ? (
              <>
                <CardLink href={project.links[0].href} primary>
                  {project.links[0].label}
                </CardLink>
                {/* Gli altri restano insieme: se non c'è posto vanno a capo in coppia, non uno da solo */}
                <div className="project-dialog__link-group">
                  {project.links.slice(1).map(link => (
                    <CardLink key={link.href} href={link.href}>
                      {link.label}
                    </CardLink>
                  ))}
                </div>
              </>
            ) : (
              <>
                {project.page && (
                  <button type="button" className="project-dialog__link project-dialog__link--primary" onClick={() => onOpenPage(project.page)}>
                    {project.pageLabel}
                  </button>
                )}
                <CardLink href={project.repo} primary={!project.page}>
                  GitHub
                </CardLink>
              </>
            )}
          </div>
          {project.credit && (
            <p className="project-dialog__credit">
              Flower:{' '}
              <a href={project.credit.url} target="_blank" rel="noopener noreferrer">
                “{project.credit.title}” by {project.credit.author}
              </a>
              , {project.credit.license}
            </p>
          )}
        </article>
      )}
    </dialog>
  );
}

export default ProjectDialog;
