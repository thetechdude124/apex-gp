// Session recording for the replay viewer: 30 samples a second of every car's pose and controls.
import { project } from './sim/trackgen.js';
import { bankPose } from './sim/banking.js';

const F = 13; // values per car per sample: X Y h psi v delta idx d grade rpm throttle brake flags
// flags: bit 0 DRS, 1-2 compound, 4 in the pits, 5-8 gear + 1, 9 front locked, 10 rear spinning, 11-12 and 13-14 front and rear slide (0-3)
const q3 = (v) => Math.round(Math.max(0, Math.min(1, v || 0)) * 3);
const WEATHER = 4; // wetness, rain intensity, cloud cover and unwrapped time of day
const CHUNK = 30 * 60; // samples per block (one minute)
const CODES = ['S', 'M', 'H', 'W'];

export class Recorder {
  constructor(n) { this.n = n; this.blocks = []; this.wx = []; this.dmg = []; /* damage per car per sample, one byte: 0-200 = 0-100 %, 255 = wrecked */ this.board = []; this.count = 0; this.times = []; this.acc = 0; this.maxSamples = 30 * 60 * 25; }

  // call once per frame with the frame time; samples at 30 Hz
  sample(race, dt) {
    this.acc += dt;
    if (this.acc < 1 / 30 || this.count >= this.maxSamples) return;
    this.acc = 0;
    const bi = Math.floor(this.count / CHUNK), off = (this.count % CHUNK) * this.n * F;
    if (!this.blocks[bi]) this.blocks[bi] = new Float32Array(CHUNK * this.n * F);
    const a = this.blocks[bi];
    const dm = this.dmg[bi] || (this.dmg[bi] = new Uint8Array(CHUNK * this.n)), dOff = (this.count % CHUNK) * this.n;
    const wx = this.wx[bi] || (this.wx[bi] = new Float32Array(CHUNK * WEATHER)), wOff = (this.count % CHUNK) * WEATHER;
    wx[wOff] = race.wetness || 0; wx[wOff + 1] = race.rain || 0;
    wx[wOff + 2] = race.clouds || 0; wx[wOff + 3] = race.dayPhase || 0;
    race.entries.forEach((e, k) => {
      const b = e.body, o = off + k * F;
      dm[dOff + k] = e.crashed ? 255 : Math.round(Math.min(1, e.dmg || 0) * 200);
      a[o] = e.rX ?? b.X; a[o + 1] = e.rY ?? b.Y; a[o + 2] = e.rH ?? e.h ?? 0; a[o + 3] = e.rPsi ?? b.psi;
      a[o + 4] = b.vx; a[o + 5] = b.delta; a[o + 6] = e.idx; a[o + 7] = e.d; a[o + 8] = e.grade || 0;
      a[o + 9] = b.rpm; a[o + 10] = e.input?.throttle || 0; a[o + 11] = e.input?.brake || 0;
      // Bits 0–4 hold DRS, compound and pit status. Encode reverse as zero.
      a[o + 12] = (b.drsOpen ? 1 : 0) + 2 * Math.max(0, CODES.indexOf(b.compound)) + (e.pit ? 16 : 0) + ((b.gear + 1) << 5)
        + (b.lockF ? 512 : 0) + (b.spinR ? 1024 : 0) + (q3(b.slideF) << 11) + (q3(b.slideR) << 13); // (what the tyre smoke and squeal are made from)
    });
    const ord = race.order;
    if (ord?.length) {
      const lap = ord[0].lap ?? 0, scOut = !!race.scOut;
      const prev = this.board.at(-1);
      const same = prev && prev.lap === lap && prev.scOut === scOut && prev.order.length === ord.length
        && prev.order.every((id, j) => id === ord[j].id);
      if (!same) this.board.push({ t: race.time, lap, scOut, order: Uint8Array.from(ord, e => e.id) });
    }
    this.times[this.count++] = race.time;
  }

  // drop everything after race time t (used when the player rewinds)
  truncate(t) {
    while (this.count > 0 && this.times[this.count - 1] > t) this.count--;
    this.times.length = this.count;
    while (this.board.length > 0 && this.board[this.board.length - 1].t > t) this.board.pop();
  }

  get duration() { return this.count ? this.times[this.count - 1] - this.times[0] : 0; }
  get start() { return this.count ? this.times[0] : 0; }

  // write the state at race time t into the race's entries (pose, speed, controls), interpolated
  apply(race, t, dt) {
    if (this.count < 2) return;
    let lo = 0, hi = this.count - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.times[m] <= t) lo = m; else hi = m; }
    const f = Math.max(0, Math.min(1, (t - this.times[lo]) / Math.max(1e-6, this.times[hi] - this.times[lo])));
    const A = this.blocks[Math.floor(lo / CHUNK)], ao = (lo % CHUNK) * this.n * F;
    const B = this.blocks[Math.floor(hi / CHUNK)], bo = (hi % CHUNK) * this.n * F;
    // the weather of that moment (the caller's snapshot puts the present back, as it does the cars)
    const wa = this.wx[Math.floor(lo / CHUNK)], wb = this.wx[Math.floor(hi / CHUNK)], wi = (lo % CHUNK) * WEATHER, wj = (hi % CHUNK) * WEATHER;
    const reading = k => wa[wi + k] + (wb[wj + k] - wa[wi + k]) * f;
    race.time = t;
    if (this.board.length) {
      let bLo = 0, bHi = this.board.length - 1;
      while (bLo < bHi) { const m = (bLo + bHi + 1) >> 1; if (this.board[m].t <= t) bLo = m; else bHi = m - 1; }
      const snap = this.board[bLo];
      race.scOut = snap.scOut;
      race.order = Array.from(snap.order, id => race.entries[id]).filter(Boolean);
      if (race.order[0]) race.order[0].lap = snap.lap;
    }
    race.wetness = reading(0); race.rain = reading(1);
    race.clouds = reading(2); race.dayPhase = reading(3);
    race.updateSurface?.();
    race.entries.forEach((e, k) => {
      const b = e.body, p = ao + k * F, q = bo + k * F;
      const L = (i) => A[p + i] + (B[q + i] - A[p + i]) * f;
      let dpsi = B[q + 3] - A[p + 3]; dpsi = Math.atan2(Math.sin(dpsi), Math.cos(dpsi));
      b.X = e.rX = L(0); b.Y = e.rY = L(1); e.h = e.rH = L(2); b.psi = e.rPsi = A[p + 3] + dpsi * f;
      b.vx = L(4); b.vy = 0; b.r = 0; b.delta = L(5); e.idx = Math.round(A[p + 6]); e.d = L(7); e.grade = L(8);
      b.rpm = L(9); b.axS = 0; b.ayS = 0; b.harvest = 0; b.lockF = false; b.spinR = false; b.slideF = 0; b.slideR = 0;
      e.input = { throttle: L(10), brake: L(11), steer: 0 };
      const fl = Math.round(f === 1 ? B[q + 12] : A[p + 12]);
      b.gear = ((fl >> 5) & 15) - 1;
      b.lockF = !!(fl & 512); b.spinR = !!(fl & 1024); b.slideF = ((fl >> 11) & 3) / 3; b.slideR = ((fl >> 13) & 3) / 3;
      b.drsOpen = !!(fl & 1); e.replayCompound = CODES[(fl >> 1) & 3]; e.replayPit = !!(fl & 16);
      // Recover the bank from the recorded lane, including a replay straddling
      // the timing line. No change to the size or format of a replay sample.
      if (race.T.bankHeight) {
        e.bypassU = null;
        if (e.replayPit) e.camber = 0;
        else {
          const road = bankPose(race.T, project(race.T, b.X, b.Y, e.idx));
          e.idx = road.i; e.frac = road.f; e.camber = road.camber;
        }
      }
      b.wheelAng += (b.vx / b.p.wheelR) * dt; b.frontWheelAng = (b.frontWheelAng || 0) + (b.vx / b.p.wheelR) * dt;
      e.ghost = 0; e.pit = null; e.s = e.idx * race.T.ds;
      // the car looks as damaged as it was then, not as it is now (the caller's snapshot puts the present back);
      // from the same sample as the flags, so the last sample's damage or wreck is shown at the end
      const s = f === 1 ? hi : lo, dv = this.dmg[Math.floor(s / CHUNK)]?.[(s % CHUNK) * this.n + k] ?? 0, wreck = dv === 255;
      // (a car classified out without crashing, past the cut-off at the flag, stays out: only crashes are recorded)
      const out = !!e.dnf && !e.crashed;
      e.dmg = wreck ? 1 : dv / 200; e.crashed = wreck; e.dnf = wreck || out;
      if (!wreck) e.wreckT = undefined; else if (e.wreckT == null) e.wreckT = this.wreckTime(k, s);
      // the surfaces under the car are not recorded: without this the dust and the sound of wherever the
      // car stood when the replay began (gravel, say) played all the way round
      if (race.surf) e.surfF = e.surfR = race.surf.track;
    });
  }

  // race time at which car k's wreck was first recorded, given that it is wrecked at sample s
  wreckTime(k, s) {
    let lo = 0, hi = s;
    while (lo < hi) { const m = (lo + hi) >> 1; if (this.dmg[Math.floor(m / CHUNK)][(m % CHUNK) * this.n + k] === 255) hi = m; else lo = m + 1; }
    return this.times[lo];
  }
}
