import { SURF, SURF_WET } from '../sim/physics.js';
import { rampHeight, stripWidths } from '../sim/kerbs.js';

// Use the same materials as the tyre model, including the surveyed circuits.
// The averaged axle grip loses both the side and the identity of a surface.
const materials = new Map();
for (const table of [SURF, SURF_WET]) {
  for (const [name, value] of Object.entries(table)) materials.set(value, name);
}

// Follow the taper and the wheel's path up the kerb. At Vallmar
// the ramp is drawn but doesn't move the suspension in the tyre model.
function kerbLoad(T, surface, i, fraction, d) {
  const height = T.contactHeight ? T.contactHeight(T, i, fraction, d)
    : rampHeight((Math.abs(d) - T.width / 2 + .05) / (stripWidths[1] + .05));
  const lift = Math.max(0, height);
  if (surface.kerb === 2) return .23 + Math.min(1.12, lift * 7);
  return .28 + .72 * Math.min(1.25, Math.sqrt(lift / surface.h));
}

export function tyreContacts(race, e, camera, distance, pan = 0) {
  const T = race.T, b = e.body, speed = b.speed();
  if (speed <= 1 || e.pit || e.replayPit) return null;
  const lane = e.bypassU != null && e.pr?.pavedL != null ? e.pr : null;
  const heading = b.psi - (lane ? Math.atan2(lane.ty, lane.tx) : Math.atan2(T.ty[e.idx], T.tx[e.idx]));
  const along = Math.cos(heading), across = Math.sin(heading);
  const wheels = [];
  function axle(offset, slip) {
    const station = ((e.s + offset * along) / T.ds + T.N) % T.N;
    const i = Math.floor(station), fraction = station - i;
    const d = e.d + offset * across;
    for (const lat of [d + 0.8, d - 0.8]) {
      const surface = race.surfaceAt(i, lat, fraction, lane);
      if (surface === race.surf.track) { wheels.push(null); continue; }
      const load = surface.kerb ? kerbLoad(T, surface, i, fraction, lat) : 1;
      const pitch = surface.kerb === 1 ? T.kerbPitch?.(lat > 0 ? T.kerbL[i] : T.kerbR[i], i, fraction, lat) : undefined;
      wheels.push({ material: surface.name ?? materials.get(surface), pitch, load: load * (1 + 0.22 * Math.min(1, slip || 0)) });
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
    // Inside the car the suspension reaches the listener through the chassis.
    chassisGain: outside ? .55 : camera === 'COCKPIT' ? 1.2 : camera === 'TV POD' ? 1 : .8,
    pan: outside ? pan : 0, spread: outside ? 0.05 : camera === 'COCKPIT' ? 0.58 : 0.42,
  };
}
