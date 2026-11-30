import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@mozabes/ygg-ui/styles';
// Site fonts (see the top of styles.css): Jost stands in for Futura, Geist is the body face.
import '@fontsource-variable/jost';
import '@fontsource-variable/geist';
import './styles.css';
import { App } from './App';

// The terrain editor exists only in dev; `import.meta.env.DEV` is false in production builds, so
// this branch and the editor's code are dropped from the bundle.
const Editor = import.meta.env.DEV ? lazy(() => import('./editor/Editor')) : null;
const isEditor = Editor !== null && location.pathname.startsWith('/editor');
const Snap = import.meta.env.DEV ? lazy(() => import('./snap/Snap')) : null;
const isSnap = Snap !== null && location.pathname.startsWith('/snap');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isSnap && Snap ? (
      <Suspense fallback={null}>
        <Snap />
      </Suspense>
    ) : isEditor && Editor ? (
      <Suspense fallback={null}>
        <Editor />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
