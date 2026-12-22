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

// One scroll starts one guided beat. The scene plays that beat to its stop at
// its own even pace (slow start, slow finish). Scrolls during the beat are
// ignored. When the beat finishes, continued scrolling moves to the next one.
const GLIDE_SECONDS = 1.9;            // full beat travel, scaled a little by distance
const SETTLE_MS = 280;                // beat stop before another scroll counts
const READING_PAUSE_MS = 4200;        // time the "We can help" line stays before advancing
const easeInOutCubic = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export class ScrollPacer {
  constructor({ reducedMotion = false } = {}) { this.reducedMotion = reducedMotion; this.reset(1, 0); }
  reset(stage, now) {
    this.stage = stage; this.readingUntil = 0; this.stops = stops[stage] || stops[1]; this.position = 0; this.target = 0;
    this.energy = 0; this.elapsed = 0; this.glide = 0; this.from = 0;
    this.lastFrame = now; this.dwellUntil = now + (this.reducedMotion ? 0 : 150);
  }
  input(delta, now) {
    if (!Number.isFinite(delta) || !delta || this.stops.length < 2) return;
    const direction = Math.sign(delta);
    if (this.moving) { this.energy = 0; return; }
    if (this.stage === 4 && this.target === .82 && direction > 0 && now < this.readingUntil) return;
    if (now < this.dwellUntil) return;
    this.energy += Math.abs(delta);
    if (this.energy < 16) return;
    this.energy = 0; this.move(direction, now);
  }
  move(direction, now) {
    const destination = direction > 0 ? this.stops.find(p => p > this.target + .001) : [...this.stops].reverse().find(p => p < this.target - .001);
    if (destination === undefined) return;
    this.from = this.position; this.target = destination; this.elapsed = 0;
    this.glide = (this.reducedMotion ? .35 : GLIDE_SECONDS) * (.72 + .28 * Math.sqrt(Math.abs(destination - this.from)));
    this.lastFrame = now;
  }
  update(now) {
    const dt = clamp((now - this.lastFrame) / 1000, 0, .064); this.lastFrame = now;
    if (this.position !== this.target) {
      this.elapsed = Math.min(this.glide, this.elapsed + dt);
      const t = this.elapsed / this.glide;
      this.position = t >= 1 ? this.target : this.from + (this.target - this.from) * easeInOutCubic(t);
      if (t >= 1) {
        this.dwellUntil = now + (this.reducedMotion ? 80 : SETTLE_MS);
        if (this.stage === 4 && this.target === .82) this.readingUntil = now + (this.reducedMotion ? 1200 : READING_PAUSE_MS);
      }
    }
    return this.position;
  }
  pause(now) { this.lastFrame = now; this.energy = 0; }
  get moving() { return this.position !== this.target; }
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
