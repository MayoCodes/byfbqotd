const stops = {
  1: [0, .4, .76, 1],
  2: [0, .86, 1],
  3: [0, .56, 1],
  4: [0, .46, .82, 1],
  5: [0],
};
// Zero velocity and acceleration at both ends avoids the old mid-glide kick.
const ease = t => t * t * t * (t * (t * 6 - 15) + 10);

// Input supplies intent; short guided glides and reading pauses supply pacing.
// Repeated wheel events cannot queue more than one further story beat.
export class ScrollPacer {
  constructor({ reducedMotion = false } = {}) { this.reducedMotion = reducedMotion; this.reset(1, 0); }
  reset(stage, now) {
    this.stops = stops[stage] || stops[1]; this.position = 0; this.target = 0; this.motion = null;
    this.pending = 0; this.energy = 0; this.lastInput = -Infinity; this.lastIntent = -Infinity; this.lastDirection = 0; this.intentDirection = 0;
    this.dwellUntil = now + 300;
  }
  input(delta, now) {
    if (!delta || this.stops.length < 2) return;
    const direction = Math.sign(delta);
    if (now - this.lastInput > 240 || direction !== this.lastDirection) this.energy = 0;
    this.lastInput = now; this.energy += Math.abs(delta);
    const reversed = this.intentDirection && direction !== this.intentDirection;
    this.lastDirection = direction;
    if (this.energy < 24 || (!reversed && now - this.lastIntent < 800)) return;
    this.energy = 0; this.lastIntent = now; this.intentDirection = direction;
    if (reversed) {
      this.pending = 0; this.move(direction, now); return;
    }
    this.pending = direction;
    if (!this.motion && now >= this.dwellUntil) this.consume(now);
  }
  consume(now) { const direction = this.pending; this.pending = 0; if (direction) this.move(direction, now); }
  move(direction, now) {
    const destination = direction > 0 ? this.stops.find(p => p > this.position + .015) : [...this.stops].reverse().find(p => p < this.position - .015);
    if (destination === undefined) { this.target = this.position; return; }
    const distance = Math.abs(destination - this.position);
    this.target = destination;
    this.motion = { from: this.position, to: destination, start: now, duration: this.reducedMotion ? 140 : Math.max(1100, Math.min(1950, 950 + distance * 1800)) };
  }
  update(now) {
    if (this.motion) {
      const m = this.motion, t = Math.min(1, Math.max(0, (now - m.start) / m.duration));
      this.position = m.from + (m.to - m.from) * ease(t);
      if (t === 1) { this.position = m.to; this.motion = null; this.dwellUntil = now + 850; }
    } else if (this.pending && now >= this.dwellUntil) this.consume(now);
    return this.position;
  }
  get moving() { return !!this.motion; }
}

// Keep the authored reach moving from the start, then build into the late flip.
// There is no frozen section or hard trigger point inside the hold.
export function handTimeline(stage, progress, hold, finish = 0) {
  const t = Math.max(0, Math.min(1, hold));
  const reveal = .18 * t + .82 * t * t * t;
  if (stage < 4) return referenceSceneProgress(stage, progress) * .7 + (stage === 3 ? reveal * .155 + Math.max(0, Math.min(1, finish)) * .145 : 0);
  if (stage === 4) return 1;
  return .33;
}

export const referenceSceneProgress = (stage, p) => stage === 1 ? p * .46 : stage === 2 ? .46 + p * .44 : .9 + Math.min(1, p / .94) * .1;
export const holdSeconds = stage => stage === 3 ? 1.75 : 1.5;
