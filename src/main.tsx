import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import '@mozabes/ygg-ui/styles';
import './styles.css';
import { App } from './App';

// The terrain editor exists only in dev; `import.meta.env.DEV` is false in production builds, so
// this branch and the editor's code are dropped from the bundle.
const Editor = import.meta.env.DEV ? lazy(() => import('./editor/Editor')) : null;
const isEditor = Editor !== null && location.pathname.startsWith('/editor');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isEditor && Editor ? (
      <Suspense fallback={null}>
        <Editor />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
