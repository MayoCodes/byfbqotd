const clamp = n => Math.max(0, Math.min(1, n));
const smooth = n => { const t = clamp(n); return t * t * (3 - 2 * t); };

// Measured from Zero: the held gesture retracts; the completed gesture launches.
export function commitmentMotion(hold, travel = 0, travelling = false, reducedMotion = false) {
  const h = travelling ? 1 : smooth(hold), p = travelling ? smooth(travel) : 0;
  return {
    cameraOffset: -1.5 * h + (travelling ? p * 10 : 0),
    spinRate: travelling && !reducedMotion ? 2.5 * p * p : 0,
    pulseFrequency: (1 + .3 * h) / 10,
    pulseSpeed: 6 * (1 + 2 * h),
    pulseGain: 3 * (1 + 3 * h),
    bandStrength: 1 - p,
    glowStrength: travelling ? 1 + 9 * p : .9,
    glowWidth: travelling ? 2 * (1 + 3 * p) : 2,
    glowMix: p,
    reveal: travelling ? Math.max(0, (p - .85) / .15) * 7 : 0,
    planeCompensation: travelling ? 0 : h * 1.5,
  };
}
