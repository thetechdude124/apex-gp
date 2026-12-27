// Apply the same driving aids on launch and after a live settings change.
// The driver still has to brake. Leave their saved setup untouched.
export const practiceAids = {
  manual: false, tc: true, abs: true, steerAssist: true, steerSensitivity: .75,
  brakeAssist: false, line: true,
};

// The racing line normally shows how late this particular car can brake.
// In the marked zones, guide a steady slowdown from the sign to turn-in.
// Squared speed changes linearly with distance under constant deceleration.
export function markPracticeBraking(T, speeds) {
  const top = T.def.practiceKmh / 3.6;
  for (const { brakeAt, start, end, targetKmh } of T.def.turns) {
    if (brakeAt == null) continue;
    const target = targetKmh / 3.6;
    for (let i = Math.ceil(brakeAt / T.ds); i * T.ds < end; i++) {
      const remaining = Math.max(0, start - i * T.ds) / (start - brakeAt);
      speeds[i] = Math.sqrt(target ** 2 + (top ** 2 - target ** 2) * remaining);
    }
  }
}

export const PRACTICE_RIVALS = 5;

export function practiceSettings(settings, opps = 0) {
  return {
    ...settings, ...practiceAids, practice: true, mode: opps ? 'race' : 'trial',
    opps, mixed: false, rivalCounts: null, grid: 'mid', diff: 8, laps: 3,
    weather: 'sunny', time: 'midday', timeSteps: [], weatherSteps: [],
    damage: 'off', limits: 'off', pits: 'off', safetyCar: 'off',
  };
}
