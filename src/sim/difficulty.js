// What AI difficulty means. One slider (0..110) drives several human-like traits, so a lower
// level is a less skilled DRIVER rather than a slower car:
//   commitment   how much of the grip they dare use in corners that are actually hard
//                (easy flat-out kinks stay flat for everyone, see computeProfile)
//   braking      how late / hard they brake (low levels brake early and gently)
//   aggression   how readily they attack, dive for the inside and defend
//   consistency  how often they overcook a corner; lap-to-lap pace variation
//   racecraft    slipstream use, late-braking when attacking, smart ERS, tight wheel-to-wheel
//   reactions    time to get away when the lights go out
// Draw each rival's ability and preferences once for the whole event.
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function aiParams(diff, teamPace = 1, driverIdx = 0, rnd = Math.random) {
  // Centre both the team advantage and the personal draw on the slider.
  // Narrow the spread at the ends so the whole field remains competitive at 110.
  const base = clamp(Number.isFinite(+diff) ? +diff : 50, 0, 110); // (a missing or garbled setting must not make every trait NaN)
  const team = (5.5 - teamPace) * 0.5 + (0.5 - driverIdx) * 0.5;
  const offset = team + (rnd() - 0.5) * 11; // -8..8 points, including team
  const lo = Math.max(0, base - 8), hi = Math.min(110, base + 8);
  const level = lo + (hi - lo) * (offset + 8) / 16;
  const d = Math.min(level, 100) / 100;
  const expert = Math.max(0, level - 100) / 10;
  return {
    level,
    // Keep some cornering and braking headroom for the final ten clicks.
    skill: 0.44 + 0.56 * Math.pow(d, 0.85) - 0.02 * d ** 3 + expert * 0.038,
    brake: clamp(0.34 + 0.6 * d + expert * 0.06 + (rnd() - 0.5) * 0.09, 0.3, 1),
    aggression: clamp(0.14 + 0.6 * d + (rnd() - 0.5) * 0.46, 0.05, 1),
    consistency: clamp(0.90 + 0.095 * d + (rnd() - 0.5) * 0.01, 0.88, 0.998),
    racecraft: clamp(d + (rnd() - 0.5) * 0.2, 0, 1),
    startDelay: 0.13 + (1 - d) * 0.4 + rnd() * (0.27 - 0.13 * d),
    lineBias: (rnd() - 0.5) * (0.72 - 0.42 * d), // metres left/right of the ideal line
  };
}
