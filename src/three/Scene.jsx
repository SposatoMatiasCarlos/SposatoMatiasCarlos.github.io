import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';

// Wrapper riutilizzabile per ogni scena 3D del sito.
// - risoluzione (dpr) fissa, quella dello schermo fino a 2x (e fino a PIXELS in tutto: su schermi
//   enormi la differenza non si vede e la scheda grafica fatica). Per cambiarla va passata qui: a
//   ogni ridisegno di <Canvas> quella impostata da dentro la scena si perde
// - Suspense: i figli possono caricare modelli/texture con useGLTF, useTexture…
//
// Uso:
//   <Scene camera={{ position: [0, 0, 6] }}>
//     <mesh>…</mesh>
//   </Scene>
const PIXELS = 6e6;

function Scene({ children, camera = { position: [0, 0, 8], fov: 45 }, dpr, ...props }) {
  const most = Math.sqrt(PIXELS / (window.innerWidth * window.innerHeight));
  return (
    <Canvas
      camera={camera}
      dpr={dpr ?? [1, Math.max(1, Math.min(2, most))]}
      onCreated={({ gl }) => {
        // Controllare gli shader blocca la pagina finché non sono compilati: serve solo in sviluppo
        gl.debug.checkShaderErrors = import.meta.env.DEV;
      }}
      {...props}
    >
      <Suspense fallback={null}>{children}</Suspense>
    </Canvas>
  );
}

export default Scene;
