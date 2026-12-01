import { useCallback, useEffect, useRef, useState } from 'react';
import Profile from '../../components/Profile/Profile.jsx';
import ProjectDialog from '../../components/ProjectDialog/ProjectDialog.jsx';
import { flowerName, flowers } from '../../data/flowers.js';
import { about, profile } from '../../data/profile.js';
import { projects as allProjects } from '../../data/projects.js';
import { loadFlower } from '../../three/flower/flowerData.js';
import { FOLDER_FONT } from '../../three/folder/font.js';
import './Home.css';

// Il font delle scritte della cartella e i dati del fiore cominciano a scaricarsi subito,
// mentre arriva three.js: quando servono sono già pronti (o nella cache del browser)
fetch(FOLDER_FONT).catch(() => {});
const flower = flowers[flowerName];
loadFlower(flower.file).catch(() => {});

// I progetti della Home: quelli in evidenza (vedi projects.js)
const projects = allProjects.filter(p => p.featured);

// Scheda "About me", con in fondo il credito del modello 3D del fiore (licenza CC BY)
const aboutCard = { ...about, credit: flower.credit };

// La scena 3D (three.js: il fiore e la cartella) sta in un file a parte, che comincia a
// scaricarsi subito
const sceneModule = import('./HomeScene.jsx');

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
  const dialogOpen = project !== null;
  // Luce della cartella: la scrive la cartella 3D quando si apre, la legge il fiore a ogni fotogramma
  const glow = useRef(0);
  const onOpenChange = useCallback(open => {
    glow.current = open ? 1 : 0;
  }, []);
  // Zone sgombre attorno alla scritta della cartella e ai progetti: le scrive la cartella 3D, le legge il fiore
  const zones = useRef([]);
  const onLabelZone = useCallback((index, zone) => {
    zones.current[index] = zone;
  }, []);
  // Onda di luce: quando si apre una cartella il fiore fa partire dal centro un'onda del suo colore
  const pulse = useRef(null);
  const onPulse = useCallback(color => {
    pulse.current = { color };
  }, []);
  // Colore dei petali: quello della cartella aperta, che arriva con l'onda
  const edge = useRef(null);
  const onEdge = useCallback(color => {
    edge.current = { color };
  }, []);

  // La scena 3D. Si monta quando il suo file è arrivato, solo senza schede aperte (così dietro
  // una scheda non si inceppa niente). Se il file non arriva resta la lista dei progetti, a vista
  const [HomeScene, setHomeScene] = useState(null);
  const [sceneFailed, setSceneFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    sceneModule.then(
      module => alive && setHomeScene(() => module.default),
      () => alive && setSceneFailed(true),
    );
    return () => {
      alive = false;
    };
  }, []);
  const [mounted, setMounted] = useState(false);
  if (HomeScene && !dialogOpen && !mounted) setMounted(true);

  return (
    <main className="home">
      {/* Il fiore di particelle e la cartella: per cambiare il fiore vedi src/data/flowers.js */}
      {mounted && (
        <HomeScene
          projects={projects}
          flower={flower}
          glow={glow}
          zones={zones}
          pulse={pulse}
          edge={edge}
          paused={dialogOpen}
          onSelect={setProject}
          onOpenChange={onOpenChange}
          onLabelZone={onLabelZone}
          onPulse={onPulse}
          onEdge={onEdge}
        />
      )}
      {/* Per tastiera e screen reader: nascosta finché non riceve il focus (a vista se la
          scena 3D non si è potuta caricare) */}
      <ProjectList onSelect={setProject} className={sceneFailed ? '' : 'home__list--a11y'} />
      {/* Nome e contatti in alto: testi e link in src/data/profile.js */}
      <Profile profile={profile} onOpen={() => setProject(aboutCard)} />
      <ProjectDialog project={project} onClose={() => setProject(null)} onOpenPage={setPage} />
    </main>
  );
}

export default Home;
