// The same eight-spoke silhouette is used in the wordmark and tunnel walls.
export function friprepStarPoints(radius = 1) {
  const points = [], tips = 8, halfTip = Math.PI / 90;
  for (let i = 0; i < tips; i++) {
    const angle = -Math.PI / 2 + i * Math.PI * 2 / tips;
    for (const [a, r] of [[angle - halfTip, radius], [angle + halfTip, radius], [angle + Math.PI / tips, radius * .23]]) {
      points.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }
  return points;
}

export function friprepStarPath() {
  return friprepStarPoints().map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(5)} ${y.toFixed(5)}`).join(' ') + ' Z';
}
