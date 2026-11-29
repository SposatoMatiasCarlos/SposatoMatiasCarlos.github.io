import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';
import { Preload } from '@react-three/drei';

// Wrapper riutilizzabile per ogni scena 3D del sito.
// - risoluzione fissa, quella dello schermo fino a 2x: la scena è leggera, e cambiarla mentre la
//   pagina si carica (quando i fotogrammi sono pochi per forza) la sfocava e dava scatti
// - Suspense: i figli possono caricare modelli/texture con useGLTF, useTexture…
// - Preload: compila subito i materiali di tutto, anche di quello ancora nascosto, così non
//   si inceppa la prima volta che compare
//
// Uso:
//   <Scene camera={{ position: [0, 0, 6] }}>
//     <mesh>…</mesh>
//   </Scene>
function Scene({ children, camera = { position: [0, 0, 8], fov: 45 }, ...props }) {
  return (
    <Canvas camera={camera} dpr={[1, 2]} {...props}>
      <Suspense fallback={null}>
        {children}
        <Preload all />
      </Suspense>
    </Canvas>
  );
}

export default Scene;
