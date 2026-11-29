import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import Profile from '../../components/Profile/Profile.jsx';
import ProjectDialog from '../../components/ProjectDialog/ProjectDialog.jsx';
import StippleSpace from '../../components/StippleSpace/StippleSpace.jsx';
import { background } from '../../data/background.js';
import { about, profile } from '../../data/profile.js';
import { categories, projects } from '../../data/projects.js';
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
  // Larghezza della scritta sotto la cartella rispetto a "projects": quando diventa un percorso
  // (projects / systems) lo sfondo allarga la zona sgombra attorno a lei
  const labelWidth = useRef(1);
  const onLabelChange = useCallback(ratio => {
    labelWidth.current = ratio;
  }, []);
  // Zone sgombre attorno ai nomi delle categorie: le scrive la cartella 3D, le legge lo sfondo
  const zones = useRef([]);
  const onLabelZone = useCallback((index, zone) => {
    zones.current[index] = zone;
  }, []);
  // Onda di luce: quando si apre una cartella lo sfondo fa partire dal nucleo un anello del suo colore
  const pulse = useRef(null);
  const onPulse = useCallback(color => {
    pulse.current = { color };
  }, []);
  // Colore dei bordi della galassia: quello della cartella aperta, che arriva con l'onda
  const edge = useRef(null);
  const onEdge = useCallback(color => {
    edge.current = { color };
  }, []);

  return (
    <main className="home">
      {/* Sfondo a puntini: per cambiarlo vedi src/data/background.js */}
      <StippleSpace {...background} glow={glow} labelWidth={labelWidth} zones={zones} pulse={pulse} edge={edge} />
      <Suspense fallback={<ProjectList onSelect={setProject} />}>
        <HomeScene
          projects={projects}
          categories={categories}
          onSelect={setProject}
          onOpenChange={onOpenChange}
          onLabelChange={onLabelChange}
          onLabelZone={onLabelZone}
          onPulse={onPulse}
          onEdge={onEdge}
        />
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
