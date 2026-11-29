import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import Profile from '../../components/Profile/Profile.jsx';
import ProjectDialog from '../../components/ProjectDialog/ProjectDialog.jsx';
import StippleSpace from '../../components/StippleSpace/StippleSpace.jsx';
import { background } from '../../data/background.js';
import { about, profile } from '../../data/profile.js';
import { projects } from '../../data/projects.js';
import './Home.css';

// La cartella 3D viene caricata a parte: finché three.js non è pronto si vede la lista
const HomeScene = lazy(() => import('./HomeScene.jsx'));

function ProjectList({ onSelect, className = '' }) {
  return (
    <ul className={`home__list ${className}`}>
      {projects.map(p => (
        <li key={p.id}>
          <button type="button" onClick={() => onSelect(p)}>
            {p.title}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Home({ setPage }) {
  // Scheda aperta: un progetto o "About me" (about)
  const [project, setProject] = useState(null);
  // Luce della cartella: la scrive la cartella 3D quando si apre, la legge lo sfondo a ogni fotogramma
  const glow = useRef(0);
  const onOpenChange = useCallback(open => {
    glow.current = open ? 1 : 0;
  }, []);

  return (
    <main className="home">
      {/* Sfondo a puntini: per cambiarlo vedi src/data/background.js */}
      <StippleSpace {...background} glow={glow} />
      <Suspense fallback={<ProjectList onSelect={setProject} />}>
        <HomeScene projects={projects} onSelect={setProject} onOpenChange={onOpenChange} />
        {/* Per tastiera e screen reader: nascosta finché non riceve il focus */}
        <ProjectList onSelect={setProject} className="home__list--a11y" />
      </Suspense>
      {/* Nome e contatti in alto: testi e link in src/data/profile.js */}
      <Profile profile={profile} onOpen={() => setProject(about)} />
      <ProjectDialog project={project} onClose={() => setProject(null)} onOpenPage={setPage} />
    </main>
  );
}

export default Home;
