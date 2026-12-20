export const DEFAULT_SCORE = 1500;
export function validScore(value) {
  const score = Number(value);
  return Number.isInteger(score) && score >= 400 && score <= 1600 && score % 10 === 0;
}
export function normalizeScore(value) { return validScore(value) ? Number(value) : DEFAULT_SCORE; }

// Centerline guides, not an OCR guess: the student chooses and traces their goal.
export const digitPaths = {
  0: 'M38 9 C7 9 7 108 38 108 C69 108 69 9 38 9',
  1: 'M17 29 L38 10 L38 108',
  2: 'M12 31 C15 0 65 0 65 31 C65 53 15 77 12 107 L66 107',
  3: 'M13 19 C42 -3 77 16 57 45 L36 56 C81 48 77 117 14 103',
  4: 'M53 109 L53 9 L10 76 L69 76',
  5: 'M65 10 L15 10 L12 57 C71 35 82 114 14 105',
  6: 'M59 10 C17 8 6 65 14 94 C25 124 75 106 63 75 C54 51 17 57 13 80',
  7: 'M10 10 L68 10 L27 108',
  8: 'M37 55 C-2 42 10 7 37 8 C72 7 78 43 37 55 C-5 69 7 108 38 108 C76 108 79 70 37 55',
  9: 'M61 41 C58 1 8 1 12 39 C17 70 60 62 61 37 C67 79 51 106 20 109',
};

export function touchGuide(samples, point, visited, radius = 16) {
  const next = new Set(visited);
  samples.forEach(([x, y], index) => { if (Math.hypot(point[0] - x, point[1] - y) <= radius) next.add(index); });
  return next;
}

export function guideComplete(visited, sampleCount, inkLength) {
  return sampleCount > 0 && visited.size / sampleCount >= .4 && inkLength >= 35;
}

// Fast strokes must cover the line between pointer events, not just its ends.
export function interpolateStroke(from, to, step = 4) {
  if (!from) return [to];
  const count = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / step));
  return Array.from({ length: count }, (_, i) => { const t = (i + 1) / count; return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]; });
}

function bounds(points) {
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const [x, y] of points) { left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y); }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function traceDigitComplete({ digit, guide, visited, inkLength, strokes }) {
  if (inkLength < 32) return false;
  const points = strokes.flat();
  if (points.length < 4 || !guide.length) return false;
  const box = bounds(points);
  if (String(digit) === '1' && box.h >= 34 && box.w < 35) return true;
  if (box.h < 28 || box.w < 12) return false;
  if (guideComplete(visited, guide.length, inkLength)) return true;
  // A zero is an outline, not a shape to fill. Open, shifted or smaller ovals
  // count once enough of the perimeter has been drawn, including separate arcs.
  if (String(digit) === '0' && inkLength >= 50) {
    const bins = new Set(); let outer = 0;
    for (const [x, y] of points) {
      const dx = (x - box.x - box.w / 2) / (box.w / 2), dy = (y - box.y - box.h / 2) / (box.h / 2);
      if (Math.hypot(dx, dy) >= .6) { outer++; bins.add(Math.min(11, Math.floor((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI) * 12))); }
    }
    return bins.size >= 8 && outer / points.length >= .5;
  }
  // Compare shape independently of exact placement/size for other handwriting.
  const target = bounds(guide), stride = Math.max(1, Math.ceil(points.length / 300));
  const normalized = points.filter((_, i) => i % stride === 0).map(([x, y]) => [(x - box.x) / box.w, (y - box.y) / box.h]);
  let matched = 0;
  for (const [x, y] of guide) {
    const gx = (x - target.x) / Math.max(1, target.w), gy = (y - target.y) / Math.max(1, target.h);
    if (normalized.some(([px, py]) => Math.hypot(px - gx, py - gy) < .23)) matched++;
  }
  return inkLength >= 45 && matched / guide.length >= .6;
}
