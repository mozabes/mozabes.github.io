import { useCallback, useState } from 'react';
import { Terrain } from './terrain/Terrain';
import { Intro } from './intro/Intro';
import { Landing } from './Landing';

export function App() {
  const [introDone, setIntroDone] = useState(false);
  const onDone = useCallback(() => setIntroDone(true), []);
  return (
    <>
      <Terrain className="terrain" />
      <Landing visible={introDone} />
      {!introDone && <Intro onDone={onDone} />}
    </>
  );
}
