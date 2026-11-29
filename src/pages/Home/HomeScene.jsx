import Scene from '../../three/Scene.jsx';
import FolderFloat3D from '../../three/folder/FolderFloat3D.jsx';

function HomeScene({ projects, categories, onSelect, onOpenChange, onLabelChange, onLabelZone, onPulse, onEdge }) {
  return (
    <div className="home__scene">
      <Scene camera={{ position: [0, 0, 6.5], fov: 40 }}>
        <FolderFloat3D
          items={projects}
          categories={categories}
          onSelect={onSelect}
          onOpenChange={onOpenChange}
          onLabelChange={onLabelChange}
          onLabelZone={onLabelZone}
          onPulse={onPulse}
          onEdge={onEdge}
        />
      </Scene>
    </div>
  );
}

export default HomeScene;
