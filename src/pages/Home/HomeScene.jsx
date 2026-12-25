import { useState } from 'react';
import Effects from '../../three/Effects.jsx';
import Scene from '../../three/Scene.jsx';
import FlowerWorld from '../../three/flower/FlowerWorld.jsx';
import { createPlace } from '../../three/flower/place.js';
import FolderFloat3D from '../../three/folder/FolderFloat3D.jsx';

// Sullo schermo finisce solo la fotografia della scena (Effects): lì profondità e antialias non servono, e
// sui telefoni pesano
const PLAIN = { alpha: false, antialias: false, depth: false, stencil: false };

// La scena 3D della Home: il fiore nello spazio e, nel suo cuore, la cartella dei progetti, che
// aperta li fa girare attorno al fiore (vedi FlowerWorld e FolderFloat3D). Fiore e cartella
// condividono telecamera, profondità, luci e un oggetto con cui si parlano (place).
// paused: coperta da una scheda, si ferma e ridisegna solo se serve
function HomeScene({ projects, flower, paused, onSelect }) {
  const [place] = useState(() => ({ current: createPlace() }));
  return (
    <div className="home__scene">
      <Scene gl={PLAIN} frameloop={paused ? 'demand' : 'always'}>
        <color attach="background" args={['#000000']} />
        <FlowerWorld flower={flower} place={place} />
        <FolderFloat3D items={projects} place={place} onSelect={onSelect} />
        <Effects />
      </Scene>
    </div>
  );
}

export default HomeScene;
