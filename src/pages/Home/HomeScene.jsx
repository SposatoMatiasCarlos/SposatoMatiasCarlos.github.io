import { useCallback, useRef, useState } from 'react';
import Scene from '../../three/Scene.jsx';
import FlowerWorld from '../../three/flower/FlowerWorld.jsx';
import { createPlace } from '../../three/flower/place.js';
import FolderFloat3D from '../../three/folder/FolderFloat3D.jsx';

// La scena 3D della Home: il fiore di particelle nello spazio e, nel suo cuore, la cartella dei
// progetti, che aperta li fa girare attorno al fiore (vedi FlowerWorld e FolderFloat3D).
// Fiore e cartella condividono telecamera e profondità: i petali coprono la cartella finché non
// si aprono. Si ferma, smettendo di disegnare, quando è coperta da una scheda (paused).
// flower: la configurazione del fiore · glow, zones, pulse, edge: ref che la cartella scrive e
// il fiore legge · gli altri props vanno alla cartella
function HomeScene({ projects, flower, glow, zones, pulse, edge, paused, ...folder }) {
  // Dove sta la cartella nel fiore: lo scrive il fiore, lo legge la cartella
  const [place] = useState(() => ({ current: createPlace() }));
  // Se si sta trascinando un progetto: lo scrive la cartella, lo legge il fiore (che intanto non
  // gira la telecamera)
  const grabbing = useRef(false);
  const onGrabChange = useCallback(on => {
    grabbing.current = on;
  }, []);
  return (
    <div className="home__scene">
      <Scene camera={{ position: [0, 0, 8], fov: 34, near: 0.05, far: 120 }} frameloop={paused ? 'never' : 'always'}>
        <color attach="background" args={['#000000']} />
        <FlowerWorld flower={flower} place={place} glow={glow} zones={zones} pulse={pulse} edge={edge} grabbing={grabbing} />
        <FolderFloat3D items={projects} place={place} onGrabChange={onGrabChange} {...folder} />
      </Scene>
    </div>
  );
}

export default HomeScene;
