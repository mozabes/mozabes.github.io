import { useCallback, useState } from 'react';
import { Terrain } from './terrain/Terrain';
import { Intro } from './intro/Intro';
import { Landing } from './Landing';
import { routeFromPath, useRoute, type Route } from './route';
import { About } from './pages/About';
import { Art } from './pages/Art';
import { Projects } from './pages/Projects';
import { Work } from './pages/Work';

const PAGE: Record<Exclude<Route, 'home'>, () => React.JSX.Element> = { about: About, art: Art, projects: Projects, work: Work };

export function App() {
  const route = useRoute();
  // The intro plays only when arriving at the home page; a direct link to a page skips it.
  const [introDone, setIntroDone] = useState(() => routeFromPath() !== 'home');
  const onDone = useCallback(() => setIntroDone(true), []);
  const Content = route === 'home' ? null : PAGE[route];
  return (
    <>
      <Terrain className="terrain" lowered={route !== 'home'} />
      {/* Always there: the intro flies through the O straight onto it, no fade. */}
      <Landing route={route} />
      {introDone && Content && <Content key={route} />}
      {!introDone && <Intro onDone={onDone} />}
    </>
  );
}
