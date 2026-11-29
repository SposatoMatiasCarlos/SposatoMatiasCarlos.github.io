import Scene from '../../three/Scene.jsx';
import FolderFloat3D from '../../three/folder/FolderFloat3D.jsx';

// La scena 3D della Home: la cartella dei progetti. Compare in dissolvenza quando è pronta
// (ready, vedi onReady di FolderFloat3D); gli altri props vanno alla cartella
function HomeScene({ projects, ready, ...folder }) {
  return (
    <div className={`home__scene${ready ? ' home__scene--ready' : ''}`}>
      <Scene camera={{ position: [0, 0, 6.5], fov: 40 }}>
        <FolderFloat3D items={projects} {...folder} />
      </Scene>
    </div>
  );
}

export default HomeScene;
