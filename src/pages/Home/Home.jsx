import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import Profile from '../../components/Profile/Profile.jsx';
import ProjectDialog from '../../components/ProjectDialog/ProjectDialog.jsx';
import StippleSpace from '../../components/StippleSpace/StippleSpace.jsx';
import { background } from '../../data/background.js';
import { about, profile } from '../../data/profile.js';
import { categories, projects } from '../../data/projects.js';
import { FOLDER_FONT } from '../../three/folder/font.js';
import './Home.css';

// Il font delle scritte della cartella comincia a scaricarsi subito, mentre arriva three.js:
// quando la cartella lo chiede è già nella cache del browser
fetch(FOLDER_FONT).catch(() => {});

// La cartella 3D viene caricata a parte. Intanto c'è la lista dei progetti, nascosta come quella
// per tastiera e screen reader: a vista la cartella compare in dissolvenza quando è pronta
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
  // Onda di luce: quando si apre una cartella lo sfondo fa partire dal nucleo un'onda del suo colore
  const pulse = useRef(null);
  const onPulse = useCallback(color => {
    pulse.current = { color };
  }, []);
  // Colore dei bordi della galassia: quello della cartella aperta, che arriva con l'onda
  const edge = useRef(null);
  const onEdge = useCallback(color => {
    edge.current = { color };
  }, []);
  // Cartella pronta: la scena compare in dissolvenza e lo sfondo comincia ad accendere la
  // galassia, insieme e dopo il grosso del caricamento, così l'ingresso non va a scatti
  const [sceneReady, setSceneReady] = useState(false);
  const ready = useRef(false);
  const onReady = useCallback(() => {
    ready.current = true;
    setSceneReady(true);
  }, []);

  return (
    <main className="home">
      {/* Sfondo a puntini: per cambiarlo vedi src/data/background.js */}
      <StippleSpace {...background} glow={glow} labelWidth={labelWidth} zones={zones} pulse={pulse} edge={edge} ready={ready} />
      <Suspense fallback={<ProjectList onSelect={setProject} className="home__list--a11y" />}>
        <HomeScene
          projects={projects}
          categories={categories}
          ready={sceneReady}
          onReady={onReady}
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
