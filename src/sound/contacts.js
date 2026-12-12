import { SURF, SURF_WET } from '../sim/physics.js';

// Use the same materials as the tyre model, including the surveyed circuits.
// The averaged axle grip loses both the side and the identity of a surface.
const materials = new Map();
for (const table of [SURF, SURF_WET]) {
  for (const [name, value] of Object.entries(table)) materials.set(value, name);
}

export function tyreContacts(race, e, camera, distance, pan = 0) {
  const T = race.T, b = e.body, speed = b.speed();
  if (speed <= 1 || e.pit || e.replayPit || e.hallbergRun?.waiting) return null;
  const heading = b.psi - Math.atan2(T.ty[e.idx], T.tx[e.idx]);
  const along = Math.cos(heading), across = Math.sin(heading);
  const wheels = [];
  function axle(offset, slip) {
    const station = ((e.s + offset * along) / T.ds + T.N) % T.N;
    const i = Math.floor(station), fraction = station - i;
    const d = e.d + offset * across;
    for (const lat of [d + 0.8, d - 0.8]) {
      const surface = race.surfaceAt(i, lat, fraction);
      if (surface === race.surf.track) { wheels.push(null); continue; }
      // The shoulders of a raised kerb give a lighter strike than the crown.
      const lift = surface === race.surf.sausage ? T.contactHeight?.(T, i, fraction, lat) : undefined;
      const load = lift == null ? 1 : 0.23 + Math.min(1.12, Math.max(0, lift) * 7);
      const pitch = surface.kerb === 1 ? T.kerbPitch?.(lat > 0 ? T.kerbL[i] : T.kerbR[i]) : undefined;
      wheels.push({ material: materials.get(surface), pitch, load: load * (1 + 0.22 * Math.min(1, slip || 0)) });
    }
  }
  axle(b.p.a, b.slideF);
  axle(-b.p.b, b.slideR);
  if (!wheels.some(Boolean)) return null;
  const outside = camera === 'TRACKSIDE';
  const gain = outside ? 0.8 / (1 + (distance ?? 0) / 22)
    : camera === 'FAR CHASE' ? 0.52 : camera === 'CHASE' ? 0.74 : 1;
  return {
    wheels, speed, wet: race.wetness, gain,
    pan: outside ? pan : 0, spread: outside ? 0.05 : camera === 'COCKPIT' ? 0.58 : 0.42,
  };
}
