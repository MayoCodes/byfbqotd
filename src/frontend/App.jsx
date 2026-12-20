import React, { useEffect, useRef, useState } from 'react';
import { Experience } from './scene/Experience.js';
import SATInterface from './components/SATInterface.jsx';
import { DEFAULT_SCORE } from './score.js';

export default function App({onComplete}) {
  const canvas = useRef(), experience = useRef();
  const [state, setState] = useState({ phase: 'loading', stage: 0, goal: DEFAULT_SCORE, progress: 0, loading: 0, theme: 'loader', audio: true });
  useEffect(() => {
    try { experience.current = new Experience(canvas.current, setState); }
    catch (error) { console.error(error); setState(s => ({ ...s, phase: 'error', error: 'This experience requires WebGL. Try another browser.' })); }
    return () => { experience.current?.dispose(); };
  }, []);
  useEffect(() => {
    document.body.dataset.theme = state.theme;
  }, [state.stage, state.theme]);
  const restart = () => { if (experience.current) experience.current.restarting = true; history.replaceState(null, '', location.pathname + location.search); location.reload(); };
  return <main>
    <canvas ref={canvas} id="webgl" role="img" aria-label="Friprep interactive SAT story with an animated hand" />
    <SATInterface state={state} experience={experience} onRestart={restart} onComplete={onComplete} />
    <button className="onboarding-skip" onClick={onComplete}>{state.phase==='error'?'Continue to Friprep':'Skip introduction'}</button>
  </main>;
}
