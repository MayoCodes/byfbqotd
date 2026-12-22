const stops = {
  1: [0, .4, .76, 1],
  2: [0, .86, 1],
  3: [0, .56, 1],
  4: [0, .46, .82, 1],
  5: [0],
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function wheelPixels(event, viewportHeight) {
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewportHeight : 1;
  return clamp(event.deltaY * unit, -600, 600);
}

// A gesture starts a guided beat. Continued scrolling blends into the next one;
// letting go finishes only the requested beat, rather than autoplaying the story.
export class ScrollPacer {
  constructor({ reducedMotion = false } = {}) { this.reducedMotion = reducedMotion; this.reset(1, 0); }
  reset(stage, now) {
    this.stage = stage; this.readingUntil = 0; this.readingIntent = 0; this.stops = stops[stage] || stops[1]; this.position = 0; this.target = 0; this.velocity = 0;
    this.pending = 0; this.energy = 0; this.lastInput = -Infinity; this.lastDirection = 0;
    this.lastFrame = now; this.dwellUntil = now + (this.reducedMotion ? 0 : 180);
    this.pendingUntil = 0; this.from = 0;
  }
  input(delta, now) {
    if (!Number.isFinite(delta) || !delta || this.stops.length < 2) return;
    const direction = Math.sign(delta), reversed = this.lastDirection && direction !== this.lastDirection, freshGesture = now - this.lastInput > 220;
    if (now - this.lastInput > 200 || reversed) this.energy = 0;
    this.lastInput = now; this.lastDirection = direction;
    if (this.stage === 4 && this.target === .82 && direction > 0 && now < this.readingUntil) {
      if (freshGesture) this.readingIntent = 1;
      this.pending = 0; this.energy = 0; return;
    }
    this.energy += Math.abs(delta);
    if (this.energy < 16) return;
    this.energy = 0;
    this.pending = direction; this.pendingUntil = now + 950;
    if (reversed) { this.pending = 0; this.move(direction, now, true); }
    else if (!this.moving && now >= this.dwellUntil) this.consume(now);
  }
  consume(now) { const direction = this.pending; this.pending = 0; if (direction) this.move(direction, now); }
  move(direction, now, reversed = false) {
    const base = reversed ? this.position : this.target;
    const destination = direction > 0 ? this.stops.find(p => p > base + .001) : [...this.stops].reverse().find(p => p < base - .001);
    if (destination === undefined) return;
    if (!this.moving) this.lastFrame = now;
    this.from = this.position; this.target = destination;
    this.readingUntil = this.stage === 4 && destination === .82 ? Infinity : 0; this.readingIntent = 0;
    this.dwellUntil = now + (this.reducedMotion ? 100 : 520);
    // Preserve velocity when retargeting. Restarting an easing curve here was
    // responsible for the old stop/start feel on trackpads.
  }
  update(now) {
    const dt = clamp((now - this.lastFrame) / 1000, 0, .064); this.lastFrame = now;
    if (this.readingUntil === Infinity && Math.abs(this.position - this.target) < .012) {
      this.readingUntil = now + 850; this.pending = 0;
    }
    if (this.readingIntent && Number.isFinite(this.readingUntil) && now >= this.readingUntil) this.move(1, now);
    if (this.pending && now > this.pendingUntil) this.pending = 0;
    const distance = Math.abs(this.target - this.position);
    const nearBeat = distance < Math.max(.035, Math.abs(this.target - this.from) * .2);
    if (this.pending && now >= this.dwellUntil && (!this.moving || nearBeat)) this.consume(now);
    const omega = this.reducedMotion ? 30 : 8;
    const offset = this.position - this.target, spring = this.velocity + omega * offset, decay = Math.exp(-omega * dt);
    this.position = clamp(this.target + (offset + spring * dt) * decay, 0, 1);
    this.velocity = (this.velocity - omega * spring * dt) * decay;
    if (Math.abs(this.position - this.target) < .0006 && Math.abs(this.velocity) < .003) { this.position = this.target; this.velocity = 0; }
    return this.position;
  }
  pause(now) { this.lastFrame = now; this.pending = 0; this.readingIntent = 0; this.energy = 0; }
  get moving() { return Math.abs(this.target - this.position) > .0005 || Math.abs(this.velocity) > .002; }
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
