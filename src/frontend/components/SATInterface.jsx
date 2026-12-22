import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import ScoreDrawing from './ScoreDrawing.jsx';
import {LogoLink} from './LogoLink.jsx';
import { chapters, chapterLabels, storyBeat, stableStoryBeat, daysRemaining } from '../story.js';
import { friprepStarPath } from '../brand.js';

function StoryBeat({ beat, state }) {
  const root = useRef();
  useLayoutEffect(() => {
    const context = gsap.context(() => {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      gsap.fromTo('.story-line span', { yPercent: reduced ? 0 : 45, rotate: 0, opacity: 0 }, { yPercent: 0, rotate: 0, opacity: 1, duration: reduced ? 0 : .65, stagger: .055, ease: 'power3.out' });
      gsap.fromTo('.story-eyebrow,.story-note,.final-actions', { opacity: 0, y: reduced ? 0 : 12 }, { opacity: 1, y: 0, duration: reduced ? 0 : .5, stagger: .07, delay: reduced ? 0 : .12 });
    }, root);
    return () => context.revert();
  }, [beat.id]);
  return <div ref={root} className={`story-copy align-${beat.align} ${beat.shock ? 'is-shock' : ''} stage-copy-${state.stage}`} aria-live="polite">
    <p className="eyebrow story-eyebrow">{beat.eyebrow}</p>
    <h1>{beat.lines.map((line, i) => <span className="story-line" key={i}><span>{line}</span></span>)}</h1>
    <p className="story-note">{beat.note}</p>
    {state.stage === 5 && <div className="final-actions"><button className="primary-action" onClick={() => window.dispatchEvent(new Event('friprep:start'))}>Start with Friprep </button><p>{state.committed ? 'Now make time to study.' : 'Ready when you are.'}</p></div>}
  </div>;
}

function StoryCopy({ state }) {
  const root = useRef();
  const [next, setNext] = useState(() => storyBeat(state.stage, state.progress, state.goal));
  const [beat, setBeat] = useState(next);
  useEffect(() => {
    // Wait until the scene glide stops, so each text beat lands on its own stop.
    if (state.gliding) return;
    setNext(previous => {
      const candidate = stableStoryBeat(state.stage, state.progress, state.goal, previous.id);
      return candidate.id === previous.id ? previous : candidate;
    });
  }, [state.stage, state.progress, state.goal, state.gliding]);
  useEffect(() => {
    if (next.id === beat.id) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const context = gsap.context(() => {
      gsap.to('.story-copy', { opacity: 0, duration: reduced ? 0 : .14, ease: 'power1.out', onComplete: () => setBeat(next) });
    }, root);
    return () => context.revert();
  }, [next.id, beat.id]);
  return <div ref={root}><StoryBeat key={beat.id} beat={beat} state={state}/></div>;
}

function Hold({ state, experience }) {
  const enabled = [3, 4].includes(state.stage) && state.progress > .94;
  const committing = state.stage === 4;
  const completed = ['hold-complete', 'commit-travel'].includes(state.phase);
  useEffect(() => {
    const stop = () => experience.current?.stopHold();
    window.addEventListener('pointerup', stop); window.addEventListener('pointercancel', stop); window.addEventListener('blur', stop);
    return () => { window.removeEventListener('pointerup', stop); window.removeEventListener('pointercancel', stop); window.removeEventListener('blur', stop); };
  }, [experience]);
  if (!enabled) return null;
  return <div className={`sat-hold ${completed ? 'is-complete' : ''} ${committing ? 'commitment-hold' : ''}`}><p>{committing ? 'YOUR CALL' : 'ONE WEEK SHOULD BE ENOUGH. RIGHT?'}</p><button aria-label={committing ? 'Hold to commit to studying' : 'Hold to reveal the truth'} disabled={completed}
    onPointerDown={e => { e.preventDefault(); experience.current.startHold(); }} onPointerCancel={() => experience.current.stopHold()}
    onKeyDown={e => { if (['Space', 'Enter'].includes(e.code) && !e.repeat) { e.preventDefault(); experience.current.startHold(); } }}
    onKeyUp={() => experience.current.stopHold()} onBlur={() => experience.current.stopHold()}>
    <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" className="hold-track" /><circle ref={node => { if (experience.current) experience.current.holdRing = node; }} cx="50" cy="50" r="46" className="hold-fill" strokeDasharray="289" strokeDashoffset="289" /></svg>
    <span>{state.holding ? committing ? 'STAY' : 'KEEP' : 'PRESS'}<br />{state.holding ? committing ? 'COMMITTED' : 'HOLDING' : '& HOLD'}</span>
  </button>{committing && <span className="commit-control-label">{state.holding ? <>KEEP<br />HOLDING</> : <>HOLD<br />TO COMMIT</>}</span>}<small>{committing ? 'hold to commit' : state.holding ? 'watch the hand' : 'to test that plan'}</small></div>;
}

export default function SATInterface({ state, experience, onRestart, onComplete }) {
  const [menu, setMenu] = useState(false), [start, setStart] = useState(false), [leaving, setLeaving] = useState(false);
  const active = state.stage > 0;
  // After the commitment hold, the Friprep title fades out into the sign-up page.
  const autoFinish = state.stage === 5 && state.committed;
  useEffect(() => {
    if (!autoFinish || state.phase !== 'active') { setLeaving(false); return; }
    const fade = setTimeout(() => setLeaving(true), 1600);
    const done = setTimeout(() => onComplete(), 2600);
    return () => { clearTimeout(fade); clearTimeout(done); };
  }, [autoFinish, state.phase, onComplete]);
  useEffect(() => {
    const show = () => setStart(true), key = e => { if (e.key === 'Escape') { setMenu(false); setStart(false); } };
    window.addEventListener('friprep:start', show); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('friprep:start', show); window.removeEventListener('keydown', key); };
  }, []);
  useEffect(() => { if (experience.current) experience.current.menuOpen = menu || start; }, [menu, start, experience]);
  const navigate = n => { experience.current?.navigate(n); setMenu(false); };
  return <section id="ui-container" className={`sat-interface ${active ? 'in-story' : 'in-onboarding'} ${state.theme === 'dark' ? 'on-dark' : ''} ${state.stage === 3 && state.hold > .01 ? 'holding-gesture' : ''} ${state.stage === 5 ? 'reference-map' : ''} ${state.stage === 4 && state.progress > .6 ? 'commitment-scene' : ''} ${state.stage === 4 && state.progress > .94 ? 'commitment-ready' : ''}`} aria-label="Friprep experience controls">
    <header className="sat-header"><LogoLink as="button" className="wordmark" onSingle={()=>{}} onReplay={onRestart} aria-label="Friprep, double-click to replay from beginning"><svg className="brand-symbol" viewBox="-1.1 -1.1 2.2 2.2" aria-hidden="true"><path d={friprepStarPath()} fill="currentColor" /></svg>friprep<span className="wordmark-period">.</span></LogoLink>
      {active ? <nav className="chapter-nav" aria-label="Story chapters">{chapterLabels.map((label, i) => <button key={label} className={state.stage === i + 1 ? 'active' : ''} aria-current={state.stage === i + 1 ? 'step' : undefined} onClick={() => navigate(i + 1)}><i />{label}</button>)}</nav> : <span className="header-note">SAT PREP<br />WITH FRIPREP</span>}
      <button className="onboarding-audio" onClick={() => experience.current?.toggleAudio()} aria-label={state.audio ? 'Mute audio' : 'Enable audio'} aria-pressed={state.audio} title={state.audio ? 'Mute audio' : 'Enable audio'}>{state.audio ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg> : <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="m17 9 4 6M21 9l-4 6"/></svg>}</button>
    </header>
    {!active && state.phase !== 'reveal' && <ScoreDrawing score={state.goal} ready={state.phase === 'ready'} onScore={n => experience.current?.setGoal(n)} onComplete={n => experience.current?.completeScore(n)} />}
    {!active && state.phase === 'reveal' && <div className="score-confirm"><span className="eyebrow">YOUR SAT GOAL</span><strong>{state.goal}</strong><p>Let's talk about the test.</p></div>}
    {state.phase === 'loading' && <div className="loading-status" role="progressbar" aria-label="Loading experience" aria-valuenow={Math.round(state.loading * 100)} aria-valuemin="0" aria-valuemax="100"><span />{Math.round(state.loading * 100)}% · A GOOD THING TAKES A MOMENT</div>}
    {state.phase === 'error' && <div className="load-error" role="alert"><p>{state.error}</p><button onClick={onRestart}>Try again</button></div>}
    {active && <>
      {state.endingIntro || autoFinish ? <div className="ending-reference-intro">Friprep.</div> : <StoryCopy state={state} />}
      {state.stage === 2 && <div className="days-counter" aria-hidden="true"><strong>{daysRemaining(state.progress)}</strong><span>DAYS LEFT</span></div>}
      <Hold state={state} experience={experience} />
      {state.phase === 'transition' && <div className="chapter-transition" aria-hidden="true" />}
      <div className="story-bottom"><button className="sound-toggle" aria-label={state.audio ? 'Mute audio' : 'Enable audio'} aria-pressed={state.audio} onClick={() => experience.current.toggleAudio()}><svg viewBox="0 0 22 18"><path d={state.audio ? 'M1 9C5 1 7 17 11 9S17 1 21 9' : 'M3 9h16'} /></svg></button>
        {state.stage < 5 && state.progress < .94 && !state.gliding && <button className="scroll-prompt" aria-label="Scroll to see what happens" onClick={() => experience.current.input(innerHeight * 1.4)}><span className="scroll-mouse" aria-hidden="true"><span className="scroll-wheel" /></span></button>}
        <button className="story-menu-toggle" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? '×' : <span />}</button>
      </div>
      {menu && <div className="story-menu" role="menu">{chapters.map((label, i) => <button key={label} role="menuitem" onClick={() => navigate(i + 1)}><span>0{i + 1}</span>{label}</button>)}<button role="menuitem" onClick={onRestart}>Draw a new goal</button></div>}
      <div className="story-progress" aria-hidden="true"><span ref={node => { if (experience.current) experience.current.progressBar = node; }} /></div>
    </>}
    {start && <div className="start-modal" role="dialog" aria-modal="true" aria-labelledby="start-title"><button className="modal-close" aria-label="Close" onClick={() => setStart(false)}>×</button><span className="eyebrow">FRIPREP</span><h2 id="start-title">Ready to<br />study?</h2><p>{state.goal} is the goal. Put some time into it today.</p><button className="primary-action" onClick={onComplete}>Let's start </button></div>}
    {autoFinish && <div className={`onboarding-exit-fade ${leaving ? 'is-leaving' : ''}`} aria-hidden="true" />}
  </section>;
}
