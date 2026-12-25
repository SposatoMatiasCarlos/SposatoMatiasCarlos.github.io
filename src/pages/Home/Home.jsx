import { useLayoutEffect, useState } from 'react';
import Profile from '../../components/Profile/Profile.jsx';
import ProjectDialog from '../../components/ProjectDialog/ProjectDialog.jsx';
import { flowerName, flowers } from '../../data/flowers.js';
import { about, profile } from '../../data/profile.js';
import { projects as allProjects } from '../../data/projects.js';
import { loadGalaxy, loadGrains, loadSky } from '../../three/flower/flowerData.js';
import { FOLDER_FONT } from '../../three/folder/font.js';
import './Home.css';

// Il fiore (e i suoi grani), il cielo, la galassia e il font delle scritte della cartella cominciano a
// scaricarsi subito, mentre arriva three.js: quando servono sono già pronti
const flower = flowers[flowerName];
for (const loading of [loadGrains(flower), loadSky(), loadGalaxy(), fetch(FOLDER_FONT)]) loading.catch(() => {});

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
  // La pagina di un progetto si apre quando la sua scheda ha finito di chiudersi (--out in
  // ProjectDialog.css): nella dissolvenza tra le pagine sparirebbe di colpo
  const openPage = page => {
    setProject(null);
    setTimeout(() => setPage(page), 200);
  };

  // La scena 3D. Si monta quando il suo file è arrivato, solo senza schede aperte (così dietro
  // una scheda non si inceppa niente). Se il file non arriva resta la lista dei progetti, a vista
  const [HomeScene, setHomeScene] = useState(null);
  const [sceneFailed, setSceneFailed] = useState(false);
  // (Non useEffect: tornando da un progetto React lo rimanda a quando la dissolvenza tra le pagine è
  // finita, e il fiore si farebbe aspettare)
  useLayoutEffect(() => {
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
        <HomeScene projects={projects} flower={flower} paused={dialogOpen} onSelect={setProject} />
      )}
      {/* Per tastiera e screen reader: nascosta finché non riceve il focus (a vista se la
          scena 3D non si è potuta caricare) */}
      <ProjectList onSelect={setProject} className={sceneFailed ? '' : 'home__list--a11y'} />
      {/* Nome e contatti in alto: testi e link in src/data/profile.js */}
      <Profile profile={profile} onOpen={() => setProject(aboutCard)} />
      <ProjectDialog project={project} onClose={() => setProject(null)} onOpenPage={openPage} />
    </main>
  );
}

export default Home;
