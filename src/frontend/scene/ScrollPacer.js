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

// One scroll gesture starts one guided beat. The scene then plays that beat
// to its stop at its own pace. Extra scrolling during the beat, or momentum
// from the same swipe, is ignored, so the story can never be rushed.
export class ScrollPacer {
  constructor({ reducedMotion = false } = {}) { this.reducedMotion = reducedMotion; this.reset(1, 0); }
  reset(stage, now) {
    this.stage = stage; this.readingUntil = 0; this.readingIntent = 0; this.stops = stops[stage] || stops[1]; this.position = 0; this.target = 0; this.velocity = 0;
    this.energy = 0; this.armed = false; this.lastInput = -Infinity;
    this.lastFrame = now; this.dwellUntil = now + (this.reducedMotion ? 0 : 120);
    this.from = 0;
  }
  input(delta, now) {
    if (!Number.isFinite(delta) || !delta || this.stops.length < 2) return;
    // Momentum tails slow down to 200+ ms gaps, so a new gesture needs a clear pause.
    const direction = Math.sign(delta), freshGesture = now - this.lastInput > 320;
    this.lastInput = now;
    if (freshGesture) { this.energy = 0; this.armed = true; }
    if (!this.armed) return;
    if (this.stage === 4 && this.target === .82 && direction > 0 && Number.isFinite(this.readingUntil) && now < this.readingUntil) {
      if (freshGesture) this.readingIntent = 1;
      this.armed = false; this.energy = 0; return;
    }
    // A scroll during a beat spends the gesture without queueing another beat.
    if (this.moving) { this.armed = false; this.energy = 0; return; }
    this.energy += Math.abs(delta);
    if (this.energy < 16) return;
    if (now < this.dwellUntil) return;
    this.energy = 0; this.armed = false; this.move(direction, now);
  }
  move(direction, now) {
    const destination = direction > 0 ? this.stops.find(p => p > this.target + .001) : [...this.stops].reverse().find(p => p < this.target - .001);
    if (destination === undefined) return;
    this.lastFrame = now; this.from = this.position; this.target = destination;
    this.readingUntil = this.stage === 4 && destination === .82 ? Infinity : 0; this.readingIntent = 0;
  }
  update(now) {
    const dt = clamp((now - this.lastFrame) / 1000, 0, .064); this.lastFrame = now;
    if (this.readingUntil === Infinity && Math.abs(this.position - this.target) < .012) this.readingUntil = now + 2200;
    if (this.readingIntent && Number.isFinite(this.readingUntil) && now >= this.readingUntil) { this.readingIntent = 0; this.move(1, now); }
    const omega = this.reducedMotion ? 30 : 6;
    const offset = this.position - this.target, spring = this.velocity + omega * offset, decay = Math.exp(-omega * dt);
    this.position = clamp(this.target + (offset + spring * dt) * decay, 0, 1);
    this.velocity = (this.velocity - omega * spring * dt) * decay;
    if (Math.abs(this.position - this.target) < .0006 && Math.abs(this.velocity) < .003) {
      if (this.position !== this.target) { this.position = this.target; this.dwellUntil = now + (this.reducedMotion ? 150 : 700); }
      this.velocity = 0;
    }
    return this.position;
  }
  pause(now) { this.lastFrame = now; this.armed = false; this.readingIntent = 0; this.energy = 0; }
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
