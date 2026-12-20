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

// Continuous position and rotation through the tunnel entrance, including the
// old camera-flip boundary. Both position segments meet at the same velocity.
export function tunnelPose(progress) {
  const p = clamp(progress), turn = smooth((p - .23) / .24);
  const t = clamp((p - .35) / .65), slope = (1.81 / .35) * .65 / 90;
  const travel = (-2 * t * t * t + 3 * t * t) + slope * (t * t * t - 2 * t * t + t);
  return {
    z: p < .35 ? .19 + p / .35 * 1.81 : 2 + 90 * travel,
    rotationX: Math.PI * turn,
    rotationZ: Math.PI / 2 * (smooth(p / .35) + turn),
  };
}

export const realitySceneBlend = progress => smooth((progress - .46) / .12);
