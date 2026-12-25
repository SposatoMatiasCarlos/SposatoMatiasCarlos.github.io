import { Suspense } from 'react';
import { Canvas } from '@react-three/fiber';

// Wrapper riutilizzabile per ogni scena 3D del sito.
// - risoluzione (dpr) fissa, quella dello schermo fino a 2x (e fino a PIXELS in tutto: su schermi
//   enormi la differenza non si vede e la scheda grafica fatica)
// - Suspense: i figli possono caricare modelli/texture con useGLTF, useTexture…
//
// Uso:
//   <Scene camera={{ position: [0, 0, 6] }}>
//     <mesh>…</mesh>
//   </Scene>
const PIXELS = 6e6;

function Scene({ children, camera = { position: [0, 0, 8], fov: 45 }, ...props }) {
  const most = Math.sqrt(PIXELS / (window.innerWidth * window.innerHeight));
  return (
    <Canvas
      camera={camera}
      dpr={[1, Math.max(1, Math.min(2, most))]}
      onCreated={({ gl }) => {
        // Controllare gli shader blocca la pagina finché non sono compilati: serve solo in sviluppo
        gl.debug.checkShaderErrors = import.meta.env.DEV;
        // Un telefono può togliere la scheda grafica alla pagina (cambiando app) e ridargliela dopo:
        // intanto la scena sarebbe un rettangolo bianco, meglio nasconderla
        const canvas = gl.domElement;
        canvas.addEventListener('webglcontextlost', () => (canvas.style.visibility = 'hidden'));
        canvas.addEventListener('webglcontextrestored', () => (canvas.style.visibility = ''));
      }}
      {...props}
    >
      <Suspense fallback={null}>{children}</Suspense>
    </Canvas>
  );
}

export default Scene;
