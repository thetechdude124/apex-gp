// Driving feedback for the race engineer: is the driver giving time away on the brakes?
// Every braking corner of the lap is found from the ideal speed profile (where the ideal car has
// to slow, its slowest point, where it is back on the power). Each time the driver goes through
// one cleanly, where he first braked and the slowest he got are compared with the ideal:
//   'brake_early'  on the brakes well before he had to be
//   'over_slow'    took off far more speed than the corner needs
// A corner is only reported when it gets the same verdict on two visits running, and then not
// again for a few laps: one bad corner is a mistake, the same one twice is a habit worth a word.
// (calibrated on the game's own drivers: the best brake 10 to 50 m before the ideal point and reach
// the ideal minimum speed; a weak one gets down to about 0.8 of it)
const EARLY_M = 75, SLOW = 0.8, LEAD_M = 140;

export function findCorners(v, ds) {
  const N = v.length, at = (i) => v[((i % N) + N) % N], top = Math.max(...v), out = [];
  for (let i = 0; i < N; i++) {
    if (!(at(i) < at(i - 1) && at(i) <= at(i + 1)) || at(i) > 0.9 * top) continue; // the slowest point of a corner
    let b = i; while (i - b < N / 2 && at(b - 1) > at(b)) b--;                      // back to where the ideal car starts to slow
    if (at(b) - at(i) < 6) continue;                                                // (a lift, not a braking corner)
    let x = i; while (x - i < 150 / ds && at(x + 1) >= at(x)) x++;                   // out to where it has its speed back
    if (out.length && i - out.at(-1).a < 40 / ds) continue;
    out.push({ a: i, b, x, va: at(i) });
  }
  return out;
}

export class Coach {
  constructor(v, ds) { this.N = v.length; this.ds = ds; this.corners = findCorners(v, ds); this.cur = null; this.pass = null; this.last = new Map(); this.told = new Map(); }
  // call every frame with the driver's track index, speed (m/s), brake (0..1), lap, and whether this is
  // representative running (dry, on the road, no car just ahead). Returns a verdict to voice, or null.
  feed(idx, speed, brake, lap, clean) {
    const N = this.N, lead = Math.round(LEAD_M / this.ds);
    if (!this.cur) {
      const c = this.corners.find((k) => { const d = (idx - (k.b - lead) + 2 * N) % N; return d < (k.a - k.b) + lead; });
      if (!c) return null;
      this.cur = c; this.pass = { on: brake > 0.2 ? -1 : null, vmin: Infinity, clean, from: idx }; // (already braking for the corner before: no braking point to judge)
    }
    const c = this.cur, p = this.pass, toApex = ((c.a - idx + N + N / 2) % N) - N / 2; // indices still to go to the slowest point (negative after it)
    if (!clean) p.clean = false;
    if (p.on == null && brake > 0.2 && toApex > 0) p.on = toApex * this.ds;
    if (toApex < (c.a - c.b)) p.vmin = Math.min(p.vmin, speed);
    if (toApex > -(c.x - c.a) && toApex < (c.a - c.b) + lead + 5) return null;       // still in it
    this.cur = null;
    if (!p.clean || ((p.from - (c.b - lead) + 2 * N) % N) > 12) return null;           // joined half way through, or not a clean run
    const early = p.on > 0 && p.on - (c.a - c.b) * this.ds > EARLY_M, slow = p.vmin < SLOW * c.va;
    const verdict = early ? 'brake_early' : slow ? 'over_slow' : null;
    const again = verdict && this.last.get(c) === verdict && lap - (this.told.get(c) ?? -9) > 3;
    this.last.set(c, verdict);
    if (again) { this.told.set(c, lap); return verdict; }
    return null;
  }
}
