// Thresholds measured from zero-gesture in source-forensics.json.
export function recognizeZero(points) {
  if (points.length < 20) return { complete: false, near: false };
  const center = points.reduce((c, p) => [c[0] + p[0] / points.length, c[1] + p[1] / points.length], [0, 0]);
  const radii = points.map(p => Math.hypot(p[0] - center[0], p[1] - center[1]));
  const radius = radii.reduce((a, b) => a + b, 0) / radii.length;
  const deviation = Math.sqrt(radii.reduce((a, b) => a + b * b, 0) / radii.length - radius * radius);
  if (radius < .02 || deviation / radius > .35) return { complete: false, near: false };
  let winding = 0;
  for (let i = 1; i < points.length; i++) {
    let delta = Math.atan2(points[i][1] - center[1], points[i][0] - center[0]) - Math.atan2(points[i - 1][1] - center[1], points[i - 1][0] - center[0]);
    if (delta > Math.PI) delta -= 2 * Math.PI;
    if (delta < -Math.PI) delta += 2 * Math.PI;
    winding += delta;
  }
  const closed = Math.hypot(points.at(-1)[0] - points[0][0], points.at(-1)[1] - points[0][1]) <= radius;
  return { near: Math.abs(winding) >= 5.184, complete: Math.abs(winding) >= 5.76 && closed, center, radius };
}

export const smoothProgress = (position, target, dt) => position + (target - position) * (1 - Math.exp(Math.log(1 - .075) * 60 * dt));
export const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
export const range = (n, a, b) => clamp((n - a) / (b - a));
