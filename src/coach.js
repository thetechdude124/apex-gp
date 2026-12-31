// Driving feedback for the race engineer: is the driver giving time away on the brakes?
// Every braking corner of the lap is found from the ideal speed profile (where the ideal car has
// to slow, its slowest point, where it is back on the power). Each time the driver goes through
// one cleanly, where he first braked and the slowest he got are compared with the ideal:
//   'brake_early'  on the brakes well before he had to be
//   'over_slow'    took off far more speed than the corner needs
//   'slow_exit'    fine to the apex, then well down on speed where the ideal car is back up to it
// The driver is also measured against himself: the time he takes through each corner is kept, and
// a pass a quarter of a second or more slower than he usually manages there is reported too, with
// the reason (braked earlier, slower at the apex, or slower out) and the time it cost (this.lost).
//   'too_hot'      braked later than the ideal car and ran off the road or crawled out of the corner
// With each verdict comes this.detail: which corner (turn number, counted over the braking corners
// of the lap), and how many metres later or earlier to brake, or how many km/h more to carry.
// A corner is reported as he leaves it, then not again until the lap after next.
// (calibrated on the game's own drivers: the best brake 10 to 50 m before the ideal point and reach
// the ideal minimum speed; a weak one gets down to about 0.8 of it)
// and are within a few percent of the ideal speed 150 m after the apex)
const EARLY_M = 75, SLOW = 0.8, EXIT = 0.91, EXIT_M = 140, LEAD_M = 140, OWN = 0.25;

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
  constructor(v, ds, turns = null) {
    this.v = v; this.N = v.length; this.ds = ds;
    this.corners = findCorners(v, ds);
    if (turns?.length) {
      for (const c of this.corners) {
        const s = c.a * ds;
        const idx = turns.findIndex(t => s >= (t.brakeAt ?? t.start) - 30 && s <= t.end + 30);
        if (idx >= 0) { c.turn = idx + 1; c.last = idx === turns.length - 1; }
      }
    }
    this.cur = null; this.pass = null; this.last = new Map(); this.told = new Map(); this.best = new Map(); this.lost = 0; this.detail = null;
  }
  // call every frame with the driver's track index, speed (m/s), brake (0..1), lap, and whether this is
  // representative running (dry, on the road, no car just ahead). Returns a verdict to voice, or null.
  feed(idx, speed, brake, lap, clean, time, off = false) {
    const N = this.N, lead = Math.round(LEAD_M / this.ds);
    if (!this.cur) {
      const c = this.corners.find((k) => { const d = (idx - (k.b - lead) + 2 * N) % N; return d < (k.a - k.b) + lead; });
      if (!c) return null;
      this.cur = c; this.pass = { on: brake > 0.2 ? -1 : null, vmin: Infinity, vx: 0, clean, from: idx, t0: time, off: false }; // (already braking for the corner before: no braking point to judge)
    }
    const c = this.cur, p = this.pass, toApex = ((c.a - idx + N + N / 2) % N) - N / 2; // indices still to go to the slowest point (negative after it)
    if (!clean) p.clean = false;
    if (off && toApex < (c.a - c.b) && toApex > -(c.x - c.a)) p.off = true; // ran off the road in the corner itself
    if (p.on == null && brake > 0.2 && toApex > 0) p.on = toApex * this.ds;
    if (toApex < (c.a - c.b) && toApex > -20 / this.ds) p.vmin = Math.min(p.vmin, speed); // (the minimum is judged up to just past the apex; after that it is the exit)
    if (toApex <= 0) p.vx = speed; // (the last reading before leaving the corner is the exit speed)
    if (toApex > -(c.x - c.a) && toApex < (c.a - c.b) + lead + 5) return null;       // still in it
    this.cur = null;
    if (((p.from - (c.b - lead) + 2 * N) % N) > 12) return null;                       // joined half way through
    const n = this.corners.indexOf(c);
    this.detail = { turn: c.turn ?? n + 1, last: c.last ?? n === this.corners.length - 1, later: 0, earlier: 0, kmh: 0 };
    // in too hot: on the brakes later than even the ideal car, and off the road or nowhere on the exit for it
    const late = p.on > 0 ? (c.a - c.b) * this.ds - p.on : 0;
    if (late > 3 && (p.off || p.vx < 0.8 * this.v[c.x % N]) && lap - (this.told.get(c) ?? -9) > 1) {
      this.lost = 0; this.detail.earlier = Math.max(10, Math.min(40, Math.round((late + 8) / 10) * 10));
      this.told.set(c, lap);
      return 'too_hot';
    }
    if (!p.clean) return null;                                                          // not a clean run
    const e = p.on > 0 ? p.on - (c.a - c.b) * this.ds : 0, m = p.vmin / c.va, x = (c.x - c.a) * this.ds >= EXIT_M ? p.vx / this.v[c.x % N] : 1;
    let verdict = e > EARLY_M ? 'brake_early' : m < SLOW ? 'over_slow' : x < EXIT && m > 0.88 ? 'slow_exit' : null;
    // how much there is to find (kept well inside what the ideal car does: advice he can actually use)
    if (verdict === 'brake_early') this.detail.later = Math.round((e - 30) / 10) * 10;
    if (verdict === 'over_slow') this.detail.kmh = Math.round((0.92 * c.va - p.vmin) * 3.6 / 5) * 5;
    // against his own usual time through here
    this.lost = 0;
    if (time != null && p.t0 != null) {
      const dur = time - p.t0, own = this.best.get(c);
      if (own && dur - own.dur > OWN) {
        this.lost = dur - own.dur;
        if (!verdict) {
          verdict = p.vmin < own.vmin * 0.94 ? 'over_slow' : p.on > 0 && own.on > 0 && p.on - own.on > 18 ? 'brake_early' : p.vx < own.vx * 0.97 ? 'slow_exit' : null;
          if (verdict === 'brake_early') this.detail.later = Math.round((p.on - own.on) / 10) * 10;
          if (verdict === 'over_slow') this.detail.kmh = Math.round((own.vmin - p.vmin) * 3.6 / 5) * 5;
        }
      } else if (!own || dur < own.dur) this.best.set(c, { dur, on: p.on, vmin: p.vmin, vx: p.vx });
      else own.dur += (dur - own.dur) * 0.1; // (the reference follows what he is doing now: tyres wear, fuel burns)
    }
    const again = verdict && lap - (this.told.get(c) ?? -9) > 1; // said when it happens; the same corner not again until the lap after next
    this.last.set(c, verdict);
    if (again) { this.told.set(c, lap); return verdict; }
    return null;
  }
}
