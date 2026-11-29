import { useEffect, useRef } from 'react';
import './ProjectDialog.css';

// Scheda di un progetto: titolo, descrizione (in inglese), tecnologie e link.
// È un <dialog> nativo: tiene il focus dentro e si chiude con Esc, col × o cliccando fuori.
// onOpenPage(page): apre la pagina interna del progetto (la sua GitHub Page), se ce l'ha.
function ProjectDialog({ project, onClose, onOpenPage }) {
  const ref = useRef();

  useEffect(() => {
    const dialog = ref.current;
    if (project && !dialog.open) {
      dialog.showModal();
      // Il focus parte dalla scheda e non dalla ×, che altrimenti si accende appena aperta
      dialog.querySelector('.project-dialog__card').focus();
    } else if (!project && dialog.open) {
      dialog.close();
    }
  }, [project]);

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
          <ul className="project-dialog__tags" aria-label="Built with">
            {project.tags.map(tag => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
          <div className="project-dialog__links">
            {project.page && (
              <button type="button" className="project-dialog__link project-dialog__link--primary" onClick={() => onOpenPage(project.page)}>
                {project.pageLabel}
              </button>
            )}
            <a
              className={`project-dialog__link ${project.page ? '' : 'project-dialog__link--primary'}`}
              href={project.repo}
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub <span aria-hidden="true">↗</span>
            </a>
          </div>
        </article>
      )}
    </dialog>
  );
}

export default ProjectDialog;
