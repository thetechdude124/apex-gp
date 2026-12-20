// Positive yaw looks left, like the car's heading in the simulation.
const DEG = Math.PI / 180;
function fade(from, to, value) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

export function apexYaw(T, car) {
  const { body, idx, frac, d } = car;
  if (car.pit || car.bypassU != null || car.exitLane || body.vx <= 3) return 0;
  const half = T.halfWidth?.[idx] ?? T.width / 2;
  const x = Math.cos(body.psi), y = Math.sin(body.psi);
  const alignment = x * T.tx[idx] + y * T.ty[idx];
  const confidence = fade(3, 13, body.vx) * fade(.65, .94, alignment)
    * (1 - fade(half, half + 2, Math.abs(d)));
  if (!confidence) return 0;

  // Estimate the apex from the next bend in the actual racing line. Weight
  // its tightest, innermost samples most, tapering both ends of the preview
  // so the target moves through long sweepers and fades away on exit.
  const line = T.rl, reach = Math.min(125, 25 + body.vx * 1.3);
  let side = 0, turn = 0, weight = 0, station = 0;
  for (let step = 1; step * T.ds <= reach; step++) {
    const i = (idx + step) % T.N, ahead = (step - frac) * T.ds;
    const k = line.kappa[i];
    if (ahead < 5 || Math.abs(k) < .0012) continue;
    if (!side) side = Math.sign(k);
    if (side * k < 0) break; // don't aim across the second half of a chicane
    const bend = Math.abs(k) * line.ds[i] * fade(5, 16, ahead) * fade(reach, reach * .65, ahead);
    const w = bend * (1 + 2 * Math.max(0, side * line.alpha[i] / half));
    turn += bend;
    weight += w;
    station += step * w;
  }
  if (turn < .06) return 0;

  // Interpolate along the line itself so the target stays on the tarmac
  // even when the preview spans a whole hairpin.
  const at = station / weight, i = (idx + Math.floor(at)) % T.N, j = (i + 1) % T.N;
  const f = at - Math.floor(at);
  const dx = line.x[i] + f * (line.x[j] - line.x[i]) - body.X;
  const dy = line.y[i] + f * (line.y[j] - line.y[i]) - body.Y;
  const forward = x * dx + y * dy;
  if (forward <= 0) return 0;
  const angle = Math.atan2(side * (x * dy - y * dx), forward);
  return side * Math.max(0, Math.min(22 * DEG, angle)) * confidence * fade(.06, .32, turn);
}

export class CameraLook {
  constructor() { this.reset(); }
  reset() { this.manual = this.auto = 0; }

  update(dt, T, car, side, strength) {
    if (strength) this.auto += (apexYaw(T, car) * strength / 100 - this.auto) * (1 - Math.exp(-9 * dt));
    else this.auto = 0;
    this.manual += (side - this.manual) * (1 - Math.exp(-19 * dt));
    // Keep tracking the corner during a glance so release returns to the
    // current driving view, even if the car has passed the apex meanwhile.
    return this.manual * 80 * DEG + (1 - Math.abs(this.manual)) * this.auto;
  }
}
