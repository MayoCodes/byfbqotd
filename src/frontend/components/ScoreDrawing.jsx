import React, { useEffect, useRef, useState } from 'react';
import { digitPaths, validScore, touchGuide, interpolateStroke, traceDigitComplete } from '../score.js';

export default function ScoreDrawing({ score, ready, onScore, onComplete }) {
  const svg = useRef(), guides = useRef([]), ink = useRef(), drawing = useRef(null), samples = useRef([]), visited = useRef([]), lengths = useRef([]), finished = useRef(false);
  const strokes = useRef([]), completedDigits = useRef([]);
  const [complete, setComplete] = useState([]), [editing, setEditing] = useState(false), [typed, setTyped] = useState(String(score));
  const [canContinue, setCanContinue] = useState(false);
  const digits = String(score).split('');
  const reset = () => {
    ink.current?.replaceChildren(); visited.current = digits.map(() => new Set()); lengths.current = digits.map(() => 0);
    strokes.current = digits.map(() => []); completedDigits.current = [];
    drawing.current = null; finished.current = false; setComplete([]); setCanContinue(false);
  };
  useEffect(() => {
    reset(); setTyped(String(score));
    samples.current = guides.current.slice(0, digits.length).map((path, index) => {
      const length = path.getTotalLength();
      return Array.from({ length: 80 }, (_, i) => { const p = path.getPointAtLength(i / 79 * length); return [p.x + index * 90 + 7, p.y]; });
    });
  }, [score]);
  const point = e => {
    const rect = svg.current.getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width * digits.length * 90, (e.clientY - rect.top) / rect.height * 120];
  };
  const move = e => {
    if (!drawing.current || finished.current) return;
    const current = drawing.current;
    const coalesced = e.nativeEvent?.getCoalescedEvents?.();
    for (const event of coalesced?.length ? coalesced : [e]) {
      const p = point(event);
      current.d += ` L${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
      for (const q of interpolateStroke(current.previous, p)) {
        const index = Math.floor(q[0] / 90);
        if (index < 0 || index >= digits.length || q[1] < -20 || q[1] > 140) { current.activeDigit = -1; continue; }
        if (current.activeDigit !== index) { current.activeDigit = index; current.segment = []; strokes.current[index].push(current.segment); }
        const previous = current.segment.at(-1);
        if (previous) lengths.current[index] += Math.hypot(q[0] - previous[0], q[1] - previous[1]);
        if (current.segment.length < 2500) current.segment.push(q);
        visited.current[index] = touchGuide(samples.current[index] || [], q, visited.current[index]);
      }
      current.previous = p;
    }
    current.path.setAttribute('d', current.d);
    const passed = digits.map((digit, i) => completedDigits.current[i] || traceDigitComplete({ digit, guide: samples.current[i] || [], visited: visited.current[i] || new Set(), inkLength: lengths.current[i] || 0, strokes: strokes.current[i] || [] }));
    completedDigits.current = passed;
    setComplete(passed);
    setCanContinue(lengths.current.filter(n => n >= 25).length >= digits.length - 1 && lengths.current.reduce((a, b) => a + b, 0) >= 100);
    if (passed.every(Boolean)) { finished.current = true; onComplete(score); }
  };
  const down = e => {
    if (!ready || finished.current || e.button !== 0) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    const d = `M${p[0]} ${p[1]}`; path.setAttribute('d', d); path.setAttribute('class', 'drawn-stroke'); ink.current.appendChild(path);
    drawing.current = { d, path, previous: p, activeDigit: -1 }; move(e);
  };
  const up = e => {
    if (e.type !== 'pointercancel' && drawing.current && !finished.current) move(e);
    drawing.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const useTyped = e => { e.preventDefault(); if (validScore(typed)) { const n = Number(typed); onScore(n); setEditing(false); } };
  return <div className="score-onboarding">
    <div className="intro-copy"><p className="eyebrow">FRIPREP SAT PREP</p><h1>Draw your<br />SAT goal.</h1><p className="intro-note">Pick a score, then trace the numbers.</p></div>
    <div className={`score-area digits-${digits.length} ${ready ? 'is-ready' : ''}`}>
      <svg ref={svg} className="score-pad" data-score-pad="true" viewBox={`0 0 ${digits.length * 90} 120`} aria-label={`Trace your dream SAT score: ${score}`} role="img"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {digits.map((digit, i) => <g key={`${i}-${digit}`} transform={`translate(${i * 90 + 7} 0)`}><path ref={el => { guides.current[i] = el; }} d={digitPaths[digit]} className={`digit-guide ${complete[i] ? 'is-complete' : ''}`} /></g>)}
        <g ref={ink} />
      </svg>
      <div className="trace-caption">{canContinue && ready ? <button className="trace-continue" onClick={() => onComplete(score)}>Continue with {score}</button> : <><span className="trace-dot" />{ready ? 'TRACE EACH DIGIT · GAPS AND WOBBLES ARE OK' : 'GETTING YOUR CANVAS READY'}</>}</div>
      <div className="digit-progress" aria-live="polite">{digits.map((_, i) => <span key={i} className={complete[i] ? 'filled' : ''} />)}<span className="sr-only">{complete.filter(Boolean).length} of {digits.length} digits traced</span></div>
    </div>
    <div className={`goal-controls ${editing ? 'editing' : ''}`}>
      {!editing ? <><span className="goal-caption">YOUR SCORE</span><div className="goal-presets">{[1400, 1500, 1600].map(n => <button key={n} className={score === n ? 'selected' : ''} aria-pressed={score === n} onClick={() => onScore(n)}>{n}</button>)}<button onClick={() => setEditing(true)} className="custom-score">Other score</button></div><div className="drawing-actions"><button onClick={reset}>Clear drawing</button><span>·</span><button onClick={() => setEditing(true)}>Prefer to type?</button></div></>
        : <form className="score-form" onSubmit={useTyped}><label htmlFor="dream-score">Your SAT goal</label><div><input id="dream-score" type="number" min="400" max="1600" step="10" value={typed} onChange={e => setTyped(e.target.value)} autoFocus inputMode="numeric" /><button type="submit" disabled={!validScore(typed)}>Trace it</button></div><small>400 to 1600, in steps of 10.</small><button type="button" className="type-continue" disabled={!validScore(typed) || !ready} onClick={() => { const n = Number(typed); onScore(n); onComplete(n); }}>Continue with {validScore(typed) ? typed : 'my score'} instead</button><button type="button" className="form-back" onClick={() => setEditing(false)}>Back to drawing</button></form>}
    </div>
    <div className="entry-footnote">Use your mouse or finger.</div>
  </div>;
}
