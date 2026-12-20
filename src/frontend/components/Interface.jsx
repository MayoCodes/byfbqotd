import React, { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';

const labels = ['-100 BZ', '-75 BZ', '-50 BZ', '-25 BZ', '0 BZ'];

export function DrawingHint({ visible, pressed }) {
  const handle = useRef(), ring = useRef();
  useEffect(() => {
    if (!visible || pressed || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const state = { angle: -Math.PI / 2 };
    const tween = gsap.to(state, {
      angle: Math.PI * 1.5, duration: 2, ease: 'sine.inOut', repeat: -1, repeatDelay: 2,
      onUpdate: () => {
        const r = innerHeight * .2;
        handle.current.style.transform = `translate3d(${Math.cos(state.angle) * r}px,${Math.sin(state.angle) * r}px,0)`;
        ring.current.style.transform = `rotate(${(state.angle + Math.PI / 2) * 180 / Math.PI}deg)`;
      },
    });
    return () => tween.kill();
  }, [visible, pressed]);
  return <div className={`loader-circle-hint ${visible ? 'is-visible' : ''} ${pressed ? 'is-dragging' : 'is-demo'}`} aria-hidden="true">
    <div className="loader-circle-stage"><div ref={ring} className="loader-circle-ring" /><div ref={handle} className="loader-circle-handle" /></div>
  </div>;
}

function LoaderMark({ state }) {
  const counter = useRef(), logo = useRef();
  useEffect(() => {
    if (state.phase !== 'primed') return;
    const tl = gsap.timeline();
    tl.to(counter.current, { yPercent: -100, opacity: 0, duration: 1, ease: 'power2.inOut' }, 0)
      .fromTo(logo.current, { yPercent: 100, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 1, ease: 'power2.inOut' }, 0)
      .to(logo.current, { x: -750, opacity: 0, duration: .8, delay: 1.2, ease: 'power3.in' });
    return () => tl.kill();
  }, [state.phase === 'loading']);
  return <div className="loader-mark" aria-hidden={state.phase !== 'loading'}>
    <span ref={counter} className="loading-counter" role="progressbar" aria-label="Loading progress" aria-valuenow={Math.round(state.loading * 100)} aria-valuemin="0" aria-valuemax="100">{String(Math.max(0, 99 - Math.floor(state.loading * 33) * 3)).padStart(2, '0')}</span>
    <img ref={logo} className="loading-logo" src="/assets/brand/nav_logo_white.svg" alt="" />
  </div>;
}

export function Ruler({ state, onNavigate }) {
  const [hovered, setHovered] = useState(false);
  return <nav className={`scroll-ruler ${hovered ? 'is-hover-nav' : ''}`} aria-label="Experience stages"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setHovered(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setHovered(false); }}>
    <div className="ruler-ticks" aria-hidden="true" style={{ transform: `translateX(${-state.progress * 60}px)` }}>{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ height: i % 5 === 0 ? 18 : 9 }} />)}</div>
    <div className="ruler-label" aria-hidden="true">{labels[state.stage - 1]}</div>
    <div className="scroll-ruler-nav">{labels.map((label, i) => <button key={label} className={`scroll-ruler-nav-btn ${state.stage === i + 1 ? 'is-active' : ''}`}
      aria-label={`Go to stage ${label}`} aria-current={state.stage === i + 1 ? 'step' : undefined} onClick={() => onNavigate(i + 1)}>
      <span className="scroll-ruler-nav-line" /><span className="scroll-ruler-nav-label">{label}</span>
    </button>)}</div>
  </nav>;
}

export function HoldButton({ state, experience }) {
  const button = useRef();
  useEffect(() => {
    const stop = () => experience.current?.stopHold();
    window.addEventListener('pointerup', stop); window.addEventListener('blur', stop);
    return () => { window.removeEventListener('pointerup', stop); window.removeEventListener('blur', stop); };
  }, [experience]);
  if (![1, 3].includes(state.stage) || state.progress < .95) return null;
  const start = e => { e.preventDefault(); experience.current?.startHold(); };
  const stop = () => experience.current?.stopHold();
  return <div className="hold-gate">
    <button ref={button} className="next-stage-btn" style={{ opacity: 1 }} aria-label="Hold to continue to next stage"
      onPointerDown={start} onPointerCancel={stop}
      onKeyDown={e => { if (['Space', 'Enter'].includes(e.code) && !e.repeat) start(e); }}
      onKeyUp={e => { if (['Space', 'Enter'].includes(e.code)) stop(); }} onBlur={stop}>
      <span className="next-stage-btn-stroke" />
      <svg viewBox="0 0 100 100" className="next-stage-btn-progress" aria-hidden="true"><circle cx="50" cy="50" r="46" strokeDasharray={289} strokeDashoffset={289 * (1 - state.hold)} /></svg>
      <span className="hold-label">TAP<br />HOLD</span>
    </button>
  </div>;
}

export function BottomNav({ state, onNavigate, onRestart }) {
  const [menu, setMenu] = useState(false), [email, setEmail] = useState(false);
  const menuRef = useRef(), emailRef = useRef();
  useEffect(() => {
    const key = e => { if (e.key === 'Escape') { setMenu(false); setEmail(false); } };
    const outside = e => { if (!menuRef.current?.contains(e.target)) setMenu(false); };
    window.addEventListener('keydown', key); window.addEventListener('pointerdown', outside);
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', outside); };
  }, []);
  useEffect(() => { if (email) emailRef.current?.focus(); }, [email]);
  useEffect(() => {
    const open = () => setEmail(true); window.addEventListener('zero:join', open);
    return () => window.removeEventListener('zero:join', open);
  }, []);
  return <>
    <div className="beta-toast" role="status">Beta is open to everyone. <a href="https://learnwithzero.com/" target="_blank" rel="noreferrer">Start now</a></div>
    <div className="entry-nav" ref={menuRef}>
      {menu && <div className="entry-menu" role="menu">{labels.map((label, i) => <button key={label} role="menuitem" onClick={() => { onNavigate(i + 1); setMenu(false); }}>{label}<span>{state.stage === i + 1 ? '●' : '↗'}</span></button>)}<button role="menuitem" onClick={onRestart}>Replay from beginning<span>↺</span></button></div>}
      <a className="entry-logo" href="https://learnwithzero.com/" target="_blank" rel="noreferrer" aria-label="Visit learnwithzero.com"><img src="/assets/ui/zero_icon.jpg" alt="Zero" /></a>
      {email ? <form className="beta-form" onSubmit={e => { e.preventDefault(); if (e.currentTarget.reportValidity()) window.open('https://learnwithzero.com/', '_blank', 'noopener,noreferrer'); }}>
        <input ref={emailRef} aria-label="Email address" type="email" autoComplete="email" placeholder="enter your email" required /><button type="submit" aria-label="Continue to Zero">↗</button>
      </form> : <button className="entry-join" onClick={() => setEmail(true)}>Join Beta</button>}
      <button className="entry-menu-toggle" aria-label={email ? 'Back' : 'Menu'} aria-expanded={menu} onClick={() => email ? setEmail(false) : setMenu(!menu)}>{email ? '←' : <span className={menu ? 'menu-lines open' : 'menu-lines'} />}</button>
    </div>
  </>;
}

export default function Interface({ state, experience, onRestart }) {
  const active = state.stage > 0;
  return <section id="ui-container" aria-label="Interface controls">
    <DrawingHint visible={state.phase === 'ready'} pressed={state.pressed} />
    {!active && <LoaderMark state={state} />}
    {state.phase === 'reveal' && <video className="star-reveal" src={innerWidth <= 600 ? '/assets/videos/star_animation_480.mp4' : '/assets/videos/star_animation_720.mp4'} autoPlay muted playsInline aria-hidden="true" />}
    {state.phase === 'ready' && <div className="hud-status" style={{ opacity: 1 }}><span className="hud-status-label">DRAW A ZERO</span></div>}
    {state.phase === 'error' && <div className="load-error" role="alert"><p>{state.error}</p><button onClick={onRestart}>Reload</button></div>}
    {active && <>
      <button className={`hud-audio-btn audio-control ${state.audio ? 'is-playing' : ''}`} aria-label={state.audio ? 'Mute audio' : 'Enable audio'} aria-pressed={state.audio} onClick={() => experience.current?.toggleAudio()}>
        <svg width="22" height="18" viewBox="0 0 22 18" aria-hidden="true"><path d={state.audio ? 'M1 9C5 1 7 17 11 9S17 1 21 9' : 'M3 9h16'} fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
      </button>
      <div className="hud-xp xp-control"><img src="/assets/ui/xp.webp" className="hud-xp-icon" alt="" /><span>{state.xp}</span><span className="hud-xp-label">XP</span></div>
      <Ruler state={state} onNavigate={i => experience.current?.navigate(i)} />
      <HoldButton state={state} experience={experience} />
      {state.idle && state.phase === 'active' && state.progress < .95 && state.stage < 5 && <div className="scroll-indicator" style={{ opacity: 1 }}><span className="scroll-indicator-dot" /><span className="scroll-indicator-label">SCROLL</span></div>}
      {state.stage === 5 && <div className="map-zoom" aria-label="Map zoom"><button aria-label="Zoom in" onClick={() => { experience.current.world.targetZoom = Math.max(2.2, experience.current.world.targetZoom * .85); }}>+</button><button aria-label="Zoom out" onClick={() => { experience.current.world.targetZoom = Math.min(5, experience.current.world.targetZoom / .85); }}>−</button></div>}
      <BottomNav state={state} onNavigate={i => experience.current?.navigate(i)} onRestart={onRestart} />
    </>}
  </section>;
}
