import GT3R from './data/porsche-gt3r.js';
// The engines on offer, per car. Each is a set of physical facts (firing order, which bank each
// cylinder breathes into, pipe lengths, what sits in the exhaust) plus a voicing. See
// engine-worklet.js for what the numbers drive.
//
//   cyl      [crank angle in the 720 degree cycle, bank, strength, header length (ms of travel)]
//   pulse    width: share of the cycle one exhaust pulse lasts; ms: the part of its length that is
//            fixed in time; rise/decay: its shape; jitter: cycle-to-cycle variation; noise: breath
//   ex       pipeMs: round trip of each bank's pipe; refl: how hard it rings; bal: how much of each
//            bank is heard; lp: [base, per throttle, per revs] Hz of smoothing (low = turbo, silencer);
//            drive: how hard it saturates; formants: [Hz, Q, level] fixed resonances
//   trans    teeth: driving gear's tooth count in each gear; finalTeeth: crown wheel; harm: tooth
//            harmonics (straight-cut teeth are rich in them); ripple: how deeply the engine's
//            firing pulses cut into the whine
//   turbo    whistle/rush: [Hz at rest, Hz at full boost]; held: boost kept up off throttle (MGU-H)
//   h        rasp: broadband tearing on each exhaust pulse, raspHz its band; flutter: slow breathing
//            of the level; drift: cycle-to-cycle wander of each cylinder; body: the low beat heard
//            through the car
//   rpmScale the engine turns this many times faster than the game's rev counter says

const HOUSE = { spread: 1.0, width: 1.0, lp: 0.36, noise: 0.25, jitter: 1.0, h: { nzK: 0.05, drift: 0.3, body: 2.2, bodyHz: 240, turb: 0.1 } };
// (cylinders differ from each other by a third of what is written below: enough to be alive, not enough to sound like half an engine)
const even = (n, banks, gains = [], runners = []) => Array.from({ length: n }, (_, i) => [i * 720 / n, banks[i % banks.length], 1 + ((gains[i] ?? 1) - 1) * HOUSE.spread, (runners[i] ?? 0) * 0.5]);

// --- cylinder layouts
const V6 = even(6, [0, 1], [1, 0.94, 1.05, 0.97, 1.02, 0.95]);                         // 120 degree intervals, banks alternate
const V6_ROUGH = even(6, [0, 1], [1, 0.86, 1.1, 0.92, 1.06, 0.84], [0, 0.5, 0.2, 0.9, 0.4, 0.1]);
const FLAT6 = even(6, [0, 1], [1, 0.93, 1.06, 0.96, 1.03, 0.9], [0, 0.25, 0.5, 0.1, 0.35, 0.6]); // 1-6-2-4-3-5
const FLAT6_UNEQUAL = even(6, [0, 1], [1, 0.84, 1.1, 0.9, 1.07, 0.8], [0, 0.3, 0.6, 0.1, 0.4, 0.7]);
const V8_FLAT = even(8, [0, 1], [1, 0.95, 1.04, 0.97, 1.02, 0.94, 1.05, 0.96]);        // flat-plane crank: banks alternate evenly
const V8_CROSS = even(8, [0, 1, 0, 0, 1, 0, 1, 1], [1, 0.92, 1.06, 0.95, 1.04, 0.9, 1.08, 0.94], [0, 0.4, 0.9, 0.2, 0.7, 0.3, 1.0, 0.5]); // cross-plane: each bank fires in a lope

// --- shared pieces
const POP_SOFT = { base: 0.07, rate: 0.1, level: 0.5, crackle: 0.06, from: 0.5, hold: 0.7 };
const POP_HARD = { base: 0.08, rate: 0.3, level: 1.1, crackle: 0.3, from: 0.4, hold: 1.3 };
const POP_NONE = { base: 0.06, rate: 0, level: 0, crackle: 0, from: 1, hold: 0.5 };

const GT_BOX = { teeth: [8, 9, 11, 12, 14, 15], finalTeeth: 23, harm: [1, 0.22, 0.06], harmCoast: [0.8, 0.3, 0.05], gear: 0.5, final: 0.2, ripple: 0.6, coast: 0.55, lash: 0.3, ecc: 0.003, gain: 0.13 };
const F1_BOX = { teeth: [5, 6, 7, 8, 9, 10, 11, 12], finalTeeth: 19, harm: [1, 0.2, 0.05], harmCoast: [0.7, 0.3], gear: 0.3, final: 0.15, ripple: 0.5, coast: 0.6, lash: 0.1, ecc: 0.002, gain: 0.1 };

// House voicing, applied to every option: short hard pulses (a bright, harmonic-rich note), very
// little cycle-to-cycle scatter (a race engine at speed is smooth), and both banks heard nearly
// equally (the firing order leads, the half orders only colour it).
const mk = (o) => {
  const v = { rpmScale: 1, overrun: POP_SOFT, mech: { gain: 0.5, hz: 3200 }, ...o };
  v.pulse = { ...v.pulse, width: v.pulse.width * HOUSE.width, jitter: v.pulse.jitter * HOUSE.jitter, noise: v.pulse.noise * HOUSE.noise, timeJitter: 0.03 };
  v.h = { ...HOUSE.h, ...o.h };
  // (pipe resonances are kept broad: a narrow one rings like a whistle each time a harmonic crosses it)
  v.ex = { ...v.ex, bal: v.ex.bal.map((b) => 0.5 + (b - 0.5) * 0.4), lp: v.ex.lp.map((x) => x * HOUSE.lp), formants: v.ex.formants.map(([f, q, g]) => [f, Math.min(q, 1.4 + 0.25 * q), f > 1200 ? g * 0.45 : g]) };
  if (v.elec) v.elec = { ...v.elec, gain: v.elec.gain * 0.2 };
  if (v.turbo) v.turbo = { ...v.turbo, whistleGain: v.turbo.whistleGain * 0.3 };
  return v;
};

// ======================================================================= Formula One
const f1Base = {
  cyl: V6,
  pulse: { width: 0.2, ms: 0.25, rise: 0.1, decay: 5.5, jitter: 0.06, noise: 0.16 },
  ex: { pipeMs: [2.3, 2.42], pipeLp: 2400, refl: 0.5, bal: [0.5, 0.5], cross: 0.5, lp: [650, 1500, 900], drive: 2.2, dry: 0.55, hiss: 0.05, hissHz: 2000, gain: 1,
    formants: [[330, 2.2, 0.9], [760, 3, 0.75], [1500, 3.5, 0.4], [2600, 4, 0.15]] },
  intake: { hz: 520, q: 2.5, gain: 0.5, hiss: 0.3, dry: 0.3 },
  mech: { gain: 0.35, hz: 3600 },
  trans: F1_BOX,
  elec: { order: 9.5, idle: 0.02, drive: 0.1, regen: 0.26, gain: 0.5 },
  turbo: { type: 'none', from: 0.3, full: 0.7, up: 5, down: 1.2, held: 0.55, whistle: [3200, 7400], rush: [900, 2400], whistleGain: 0.09, rushGain: 0.5, blowGain: 0.3, flutterHz: 26, gain: 1 },
  overrun: POP_SOFT,
};
const F1 = [
  mk({ id: 'hybrid', name: 'V6 turbo hybrid, as broadcast', note: 'The current engine. The turbo swallows the bark, so the note is a low, hollow drone; the compressor whistle and the electric motor sit on top, and the motor sings under braking while it harvests.', ...f1Base }),
  mk({ id: 'raw', name: 'V6 turbo, raw exhaust', note: 'Same engine with the wastegate pipe open and less damping: more rasp, harder edges, louder pops on the overrun, a chirp of air when you lift.', ...f1Base,
    pulse: { ...f1Base.pulse, noise: 0.3, decay: 7, jitter: 0.09 },
    ex: { ...f1Base.ex, lp: [1100, 3400, 1500], drive: 3.4, cross: 0.25, bal: [0.56, 0.44], formants: [[380, 2.5, 0.8], [900, 3.5, 0.9], [1900, 4, 0.6], [3300, 4, 0.3]] },
    turbo: { ...f1Base.turbo, type: 'bov', held: 0.3, whistleGain: 0.07, rushGain: 0.8, blowGain: 0.6 },
    overrun: { ...POP_HARD, rate: 0.2, level: 0.9 } }),
  mk({ id: 'blown', name: 'V6 turbo with a hot-blown diffuser', note: 'Off the throttle the engine keeps firing late to feed the diffuser: a rough, stuttering blare into every braking zone that cleans up the moment you are back on the power.', ...f1Base,
    ex: { ...f1Base.ex, lp: [800, 2400, 1100], drive: 2.8 },
    blown: { level: 0.85, cut: 0.34, rough: 0.9, wide: 1.6, from: 0.4 },
    overrun: POP_NONE }),
  mk({ id: 'v8', name: '2.4 V8, 18,000 rpm, blown diffuser (2011)', note: 'No turbo. A flat-plane V8 screaming to 18,000, and off throttle the four-cylinder blowing mode: the hard, hollow bark the 2011 cars made into slow corners.',
    rpmScale: 1.44, cyl: V8_FLAT,
    // Voiced against an on-board recording of a 2010 2.4 V8 (spectrum balance, how much of the sound
    // is pure tone, how much the level flutters): a clean pulse train at these revs is a whine. What
    // makes it an engine is the rasp on every pulse and the two banks heard unequally. (The recording
    // also flutters a lot in level; copying that with random flutter sounded choppy, so it is kept low.)
    pulse: { width: 0.17, ms: 0.12, rise: 0.07, decay: 8, jitter: 0.08, noise: 0.2 },
    h: { rasp: 2.4, raspHz: [600, 4000], flutter: 0.06, drift: 0.35, body: 4 },
    ex: { pipeMs: [1.5, 1.56], pipeLp: 5200, refl: 0.62, bal: [0.75, 0.25], cross: 0.03, lp: [3890, 7780, 5560], drive: 3.6, dry: 0.5, hiss: 0.08, hissHz: 3600, gain: 0.76,
      formants: [[500, 2.8, 1.6], [1000, 3.2, 1.0], [2200, 4, 0.444], [4000, 4.8, 0.311]] },
    intake: { hz: 880, q: 3, gain: 0.9, hiss: 0.25, dry: 0.3 },
    mech: { gain: 0.5, hz: 4200 },
    trans: { ...F1_BOX, gear: 0.34 },
    blown: { level: 0.95, pattern: [1, 0, 1, 0, 0, 1, 0, 1], rough: 0.7, wide: 1.4, from: 0.35 },
    overrun: POP_NONE }),
];

// ======================================================================= Formula Two
const f2Base = {
  cyl: V6_ROUGH,
  pulse: { width: 0.22, ms: 0.35, rise: 0.09, decay: 5, jitter: 0.1, noise: 0.24 },
  ex: { pipeMs: [3.1, 3.3], pipeLp: 2200, refl: 0.55, bal: [0.55, 0.45], cross: 0.35, lp: [700, 2100, 800], drive: 3.0, dry: 0.6, hiss: 0.06, hissHz: 1800, gain: 1,
    formants: [[240, 2, 1.0], [560, 3, 0.9], [1150, 3.5, 0.5], [2100, 4, 0.2]] },
  intake: { hz: 430, q: 2.4, gain: 0.5, hiss: 0.3, dry: 0.3 },
  mech: { gain: 0.5, hz: 3000 },
  trans: { ...GT_BOX, gear: 0.34, final: 0.22, lash: 0.3 },
  turbo: { type: 'bov', from: 0.38, full: 0.75, up: 2.6, down: 3.5, whistle: [2400, 6200], rush: [800, 2200], whistleGain: 0.07, rushGain: 0.9, blowGain: 0.8, flutterHz: 24, gain: 1 },
  overrun: { ...POP_SOFT, rate: 0.16, level: 0.7 },
};
const F2 = [
  mk({ id: 'v6t', name: '3.4 V6 single turbo, as raced', note: 'What the cars really run: a big gruff V6 that never revs past 8,750. Low, hoarse and loud, with a lot of turbo rush and a sigh of air on every lift.', ...f2Base }),
  mk({ id: 'v6bark', name: 'V6 turbo, open pipe', note: 'The same engine with a short open exhaust: harder bark low down, more crackle on the overrun, compressor flutter instead of a sigh.', ...f2Base,
    pulse: { ...f2Base.pulse, noise: 0.34, decay: 6.5 },
    ex: { ...f2Base.ex, lp: [1200, 3600, 1300], drive: 3.8, bal: [0.6, 0.4], cross: 0.15, formants: [[280, 2.4, 0.9], [680, 3.2, 1.0], [1500, 4, 0.7], [2800, 4, 0.3]] },
    turbo: { ...f2Base.turbo, type: 'flutter' }, overrun: POP_HARD }),
  mk({ id: 'v8na', name: '4.0 V8, naturally aspirated (GP2 era)', note: 'The engine the series used before the turbo: a 10,000 rpm V8 with a clean, hard howl and no turbo to soften it.',
    rpmScale: 1.15, cyl: V8_FLAT,
    pulse: { width: 0.18, ms: 0.2, rise: 0.08, decay: 7, jitter: 0.06, noise: 0.2 },
    ex: { pipeMs: [2.3, 2.4], pipeLp: 4200, refl: 0.6, bal: [0.53, 0.47], cross: 0.2, lp: [1900, 4200, 2400], drive: 3.3, dry: 0.5, hiss: 0.07, hissHz: 3000, gain: 1.4,
      formants: [[430, 3, 0.8], [950, 4, 1.0], [1900, 4.5, 0.8], [3300, 5, 0.4]] },
    intake: { hz: 640, q: 3, gain: 0.85, hiss: 0.25, dry: 0.3 }, mech: { gain: 0.5, hz: 3600 },
    trans: { ...GT_BOX, gear: 0.34, final: 0.22, lash: 0.3 }, overrun: { ...POP_SOFT, rate: 0.2, level: 0.8 } }),
];

// ======================================================================= Hybrid prototype
const HYBRID = [
  mk({ id: 'v6tt', name: 'Twin-turbo V6 with front-axle hybrid', note: 'A 120 degree V6 with a turbo on each bank: a smooth, slightly nasal note with a strong electric whine layered over it when the hybrid deploys and when it harvests.',
    cyl: V6,
    pulse: { width: 0.2, ms: 0.3, rise: 0.1, decay: 5.5, jitter: 0.06, noise: 0.18 },
    ex: { pipeMs: [2.7, 2.95], pipeLp: 2600, refl: 0.52, bal: [0.5, 0.5], cross: 0.1, lp: [800, 2200, 1100], drive: 2.6, dry: 0.55, hiss: 0.05, hissHz: 2200, gain: 1,
      formants: [[300, 2.2, 0.9], [700, 3, 0.9], [1450, 3.5, 0.5], [2500, 4, 0.2]] },
    intake: { hz: 480, q: 2.5, gain: 0.5, hiss: 0.3, dry: 0.3 }, mech: { gain: 0.4, hz: 3400 },
    trans: { ...GT_BOX, teeth: [7, 8, 10, 11, 12, 14, 15], gear: 0.36, final: 0.24 },
    elec: { order: 11, idle: 0.02, drive: 0.16, regen: 0.3, gain: 0.5 },
    turbo: { type: 'bov', from: 0.35, full: 0.7, up: 3.5, down: 3, whistle: [2800, 7000], rush: [900, 2500], whistleGain: 0.08, rushGain: 0.7, blowGain: 0.6, flutterHz: 26, gain: 1 } }),
  mk({ id: 'v8na', name: '5.5 V8, naturally aspirated, cross-plane', note: 'The loud one. A big cross-plane V8 with no turbos: a deep, loping thunder low down that hardens into a roar at the top. Hybrid whine kept faint.',
    cyl: V8_CROSS,
    pulse: { width: 0.2, ms: 0.5, rise: 0.08, decay: 5.5, jitter: 0.09, noise: 0.24 },
    ex: { pipeMs: [3.6, 3.95], pipeLp: 3000, refl: 0.62, bal: [0.6, 0.4], cross: 0.05, lp: [1500, 3200, 1500], drive: 3.4, dry: 0.6, hiss: 0.07, hissHz: 2200, gain: 0.85,
      formants: [[150, 2, 1.1], [360, 2.6, 1.0], [820, 3.2, 0.8], [1700, 4, 0.5], [3000, 4, 0.25]] },
    intake: { hz: 380, q: 2.6, gain: 0.8, hiss: 0.25, dry: 0.35 }, mech: { gain: 0.5, hz: 3000 },
    trans: { ...GT_BOX, teeth: [7, 8, 10, 11, 12, 14, 15], gear: 0.36, final: 0.24 },
    elec: { order: 11, idle: 0.01, drive: 0.06, regen: 0.14, gain: 0.5 },
    overrun: { ...POP_HARD, rate: 0.22 } }),
  mk({ id: 'v8tt', name: '4.6 V8 twin-turbo, flat-plane', note: 'A flat-plane V8 behind two turbos: higher and smoother than the big V8, a busy rasp rather than a rumble, with turbo rush and flutter off throttle.',
    cyl: V8_FLAT,
    pulse: { width: 0.19, ms: 0.3, rise: 0.09, decay: 6, jitter: 0.07, noise: 0.2 },
    ex: { pipeMs: [2.9, 3.05], pipeLp: 2600, refl: 0.55, bal: [0.54, 0.46], cross: 0.1, lp: [900, 2600, 1200], drive: 3.0, dry: 0.55, hiss: 0.06, hissHz: 2400, gain: 0.95,
      formants: [[280, 2.2, 0.8], [640, 3, 1.0], [1350, 3.6, 0.7], [2500, 4, 0.3]] },
    intake: { hz: 520, q: 2.5, gain: 0.5, hiss: 0.3, dry: 0.3 }, mech: { gain: 0.45, hz: 3400 },
    trans: { ...GT_BOX, teeth: [7, 8, 10, 11, 12, 14, 15], gear: 0.38, final: 0.25 },
    elec: { order: 11, idle: 0.015, drive: 0.1, regen: 0.2, gain: 0.5 },
    turbo: { type: 'flutter', from: 0.35, full: 0.72, up: 3, down: 3.2, whistle: [2600, 6600], rush: [900, 2400], whistleGain: 0.07, rushGain: 0.85, blowGain: 0.8, flutterHz: 24, gain: 1 },
    overrun: { ...POP_SOFT, rate: 0.18, level: 0.8 } }),
];

// ======================================================================= Porsche 911 GT3 R
// 4.2 litre flat-six, naturally aspirated, individual throttle bodies, six-speed sequential with
// straight-cut gears. Each bank of three fires evenly, so each tailpipe carries the 1.5 order and
// its odd multiples: together they give the metallic howl. Inside the car the gearbox is at least
// as loud as the engine.
const porscheBase = {
  cyl: FLAT6,
  pulse: { width: 0.2, ms: 0.25, rise: 0.07, decay: 9, jitter: 0.07, noise: 0.22 },
  ex: { pipeMs: [1.9, 2.15], pipeLp: 5200, refl: 0.62, bal: [0.57, 0.43], cross: 0.08, lp: [2200, 5200, 3200], drive: 3.8, dry: 0.4, hiss: 0.07, hissHz: 3200, gain: 0.9,
    formants: [[410, 3.2, 0.7], [840, 4.5, 1.2], [1620, 5.5, 1.5], [2750, 6, 1.3], [4100, 6, 0.8]] },
  intake: { hz: 610, q: 3.4, gain: 1.7, hiss: 0.22, dry: 0.3 },
  mech: { gain: 0.6, hz: 3400 },
  trans: { ...GT_BOX, gain: 0.2 },
  overrun: { base: 0.09, rate: 0.2, level: 0.9, crackle: 0.2, from: 0.42, hold: 1.1 },
};
const PORSCHE = [
  // measured voices: played from a table of order, whine and noise levels taken off a real GT3 R onboard (see orders-worklet.js)
  { id: 'measured', name: 'Measured from a real GT3 R onboard', note: 'Not designed: measured. Every engine order, the transmission whine and the cabin noise are set to the levels found in a real 911 GT3 R onboard at each engine speed. Cockpit is the position it was measured in.', measured: true, data: GT3R, gain: 2.6, noise: 1, live: 0.3, ripple: 0.3, shake: 0.35, rpmScale: 1.06, trans: { teeth: [20, 20, 20, 20, 20, 20], finalTeeth: 20.7 } },
  { id: 'measured-quiet', name: 'Measured, with the cabin noise turned down', note: 'The same measured engine and whine, with the noise of the cabin (tyres, wind, machinery) at a third of its real level, so the engine and gearbox stand clear.', measured: true, data: GT3R, gain: 3.0, noise: 0.33, live: 0.3, ripple: 0.3, shake: 0.35, rpmScale: 1.06, trans: { teeth: [20, 20, 20, 20, 20, 20], finalTeeth: 20.7 } },
  mk({ id: 'onboard', name: 'Onboard: gearbox forward', note: 'How it sounds strapped into the car. The straight-cut gears scream over everything, stepping down in pitch on every upshift, and the flat-six pulses through the whine. Each gear has its own pitch against the engine.', ...porscheBase,
    trans: { ...GT_BOX, gain: 0.2, gear: 0.74, final: 0.46, ripple: 0.6, lash: 0.7 } }),
  mk({ id: 'howl', name: 'Flat-six howl forward', note: 'The engine leads: the hard metallic wail of the 4.2 with the intake trumpets roaring under load. The gear whine is still there in every gear, sitting underneath.', ...porscheBase,
    ex: { ...porscheBase.ex, gain: 1.05 }, intake: { ...porscheBase.intake, gain: 2.0 },
    trans: { ...GT_BOX, gain: 0.2, gear: 0.4, final: 0.26, ripple: 0.7 } }),
  mk({ id: 'rasp', name: 'Raw: unequal headers, hard overrun', note: 'Rougher and angrier. One bank shouts over the other, so the half-order rasp comes through, and lifting off sets off a volley of bangs and crackle from the side exits.', ...porscheBase,
    cyl: FLAT6_UNEQUAL,
    pulse: { ...porscheBase.pulse, noise: 0.34, jitter: 0.11, decay: 9 },
    ex: { ...porscheBase.ex, bal: [0.78, 0.22], cross: 0, drive: 4.6, lp: [2100, 5200, 3000], formants: [[380, 3, 0.9], [760, 4, 1.0], [1500, 5, 1.1], [2600, 5.5, 0.9], [4300, 5, 0.5]] },
    trans: { ...GT_BOX, gain: 0.2, gear: 0.52, final: 0.32, ripple: 0.7, lash: 0.9 },
    overrun: POP_HARD }),
  mk({ id: 'scream', name: 'High scream to 9,400', note: 'The engine let off the leash: revs a tenth higher than the rev counter shows, shorter pipes, a thinner and more piercing wail at the top, with a finer, higher gear whine to match.', ...porscheBase,
    rpmScale: 1.105,
    pulse: { ...porscheBase.pulse, width: 0.18, ms: 0.18, decay: 10 },
    ex: { ...porscheBase.ex, pipeMs: [2.0, 2.3], lp: [2200, 5200, 3400], drive: 3.9, formants: [[520, 3.2, 0.7], [1050, 4.5, 1.0], [2000, 5.5, 1.1], [3300, 6, 0.9], [4800, 6, 0.5]] },
    intake: { ...porscheBase.intake, hz: 720, gain: 1.9 },
    trans: { ...GT_BOX, gain: 0.2, teeth: [9, 11, 12, 14, 16, 17], finalTeeth: 25, gear: 0.4, final: 0.2, ripple: 0.6, harm: [1, 0.2, 0.05] } }),
];

// ======================================================================= McLaren 720S GT3
// 4.0 V8 twin-turbo, flat-plane crank.
const mclarenBase = {
  cyl: V8_FLAT,
  pulse: { width: 0.19, ms: 0.35, rise: 0.09, decay: 6, jitter: 0.07, noise: 0.2 },
  ex: { pipeMs: [3.0, 3.15], pipeLp: 2500, refl: 0.54, bal: [0.54, 0.46], cross: 0.1, lp: [850, 2500, 1100], drive: 2.9, dry: 0.55, hiss: 0.06, hissHz: 2300, gain: 0.95,
    formants: [[260, 2.2, 0.9], [600, 3, 1.0], [1250, 3.6, 0.7], [2300, 4, 0.3]] },
  intake: { hz: 470, q: 2.5, gain: 0.5, hiss: 0.3, dry: 0.3 },
  mech: { gain: 0.5, hz: 3200 },
  trans: { ...GT_BOX, gear: 0.42, final: 0.27 },
  turbo: { type: 'bov', from: 0.36, full: 0.72, up: 3, down: 3.2, whistle: [2600, 6400], rush: [850, 2300], whistleGain: 0.07, rushGain: 0.9, blowGain: 0.7, flutterHz: 24, gain: 1 },
  overrun: { ...POP_SOFT, rate: 0.16, level: 0.75 },
};
const MCLAREN = [
  mk({ id: 'smooth', name: 'Flat-plane V8 twin-turbo, as raced', note: 'Smooth and busy rather than rumbly: an even, mid-pitched blare with a lot of turbo rush on the way up and a sigh of air on the lift.', ...mclarenBase }),
  mk({ id: 'flutter', name: 'Open wastegates, turbo flutter', note: 'Harder-edged and raspier, the turbos much more present: a rising whistle under boost and a fluttering chatter every time you come off the throttle.', ...mclarenBase,
    pulse: { ...mclarenBase.pulse, noise: 0.3, decay: 7 },
    ex: { ...mclarenBase.ex, lp: [1300, 3500, 1500], drive: 3.6, formants: [[300, 2.4, 0.8], [720, 3.2, 1.0], [1500, 4, 0.8], [2700, 4, 0.4]] },
    turbo: { ...mclarenBase.turbo, type: 'flutter', whistleGain: 0.11, rushGain: 1.1, blowGain: 1.0 }, overrun: POP_HARD }),
  mk({ id: 'onboard', name: 'Onboard: gearbox forward', note: 'The cabin version: straight-cut gear whine on top, the V8 a muffled blare behind your shoulders, turbo rush through the bulkhead.', ...mclarenBase,
    trans: { ...GT_BOX, gear: 0.72, final: 0.44, ripple: 0.5, lash: 0.7 } }),
];

// ======================================================================= Ferrari 296 GT3
// 3.0 V6 twin-turbo, 120 degree vee with the turbos inside it. Even firing and equal-length
// pipes: the high, clean note that earned it the "little V12" name.
const ferrariBase = {
  cyl: V6,
  pulse: { width: 0.18, ms: 0.25, rise: 0.08, decay: 7, jitter: 0.05, noise: 0.16 },
  ex: { pipeMs: [2.1, 2.16], pipeLp: 3400, refl: 0.6, bal: [0.5, 0.5], cross: 0.3, lp: [1200, 3000, 1900], drive: 2.8, dry: 0.5, hiss: 0.05, hissHz: 2800, gain: 1,
    formants: [[450, 3, 0.7], [930, 4.5, 1.0], [1850, 5.5, 1.0], [3100, 6, 0.6]] },
  intake: { hz: 560, q: 2.6, gain: 0.55, hiss: 0.3, dry: 0.3 },
  mech: { gain: 0.45, hz: 3600 },
  trans: { ...GT_BOX, gear: 0.42, final: 0.27 },
  turbo: { type: 'bov', from: 0.36, full: 0.72, up: 3.4, down: 3.2, whistle: [3000, 7200], rush: [950, 2600], whistleGain: 0.08, rushGain: 0.75, blowGain: 0.6, flutterHz: 27, gain: 1 },
  overrun: { ...POP_SOFT, rate: 0.14, level: 0.7 },
};
const FERRARI = [
  mk({ id: 'sweet', name: '120 degree V6 twin-turbo, as raced', note: 'High and clean for a turbo engine: an even, singing note that climbs smoothly, with a light whistle and little rumble.', ...ferrariBase }),
  mk({ id: 'open', name: 'Open pipes: the little V12', note: 'Less turbo, more exhaust. The upper harmonics are let through, so the top end turns into a thin, hard wail; crackle on the overrun.', ...ferrariBase,
    pulse: { ...ferrariBase.pulse, decay: 9, noise: 0.22 },
    ex: { ...ferrariBase.ex, lp: [2000, 4600, 2800], drive: 3.5, refl: 0.66, formants: [[520, 3, 0.6], [1080, 4.5, 1.0], [2150, 5.5, 1.1], [3600, 6, 0.8]] },
    turbo: { ...ferrariBase.turbo, rushGain: 0.5, whistleGain: 0.06 }, overrun: { ...POP_HARD, rate: 0.24 } }),
  mk({ id: 'boost', name: 'Boost forward', note: 'The turbos lead: a deeper, fuller engine note under a strong whistle and rush of air, and a sharp flutter each time you lift.', ...ferrariBase,
    ex: { ...ferrariBase.ex, lp: [800, 2200, 1100], formants: [[360, 2.6, 0.9], [780, 3.5, 1.0], [1500, 4, 0.6], [2600, 4, 0.2]] },
    turbo: { ...ferrariBase.turbo, type: 'flutter', whistleGain: 0.13, rushGain: 1.2, blowGain: 1.0 } }),
  mk({ id: 'onboard', name: 'Onboard: gearbox forward', note: 'From the seat: gear whine first, the V6 singing behind it.', ...ferrariBase,
    trans: { ...GT_BOX, gear: 0.72, final: 0.44, ripple: 0.5, lash: 0.7 } }),
];

// ======================================================================= Aston Martin Vantage GT3
// 4.0 V8 twin-turbo, cross-plane crank: each bank fires unevenly, which is the lope and rumble.
const astonBase = {
  cyl: V8_CROSS,
  pulse: { width: 0.21, ms: 0.55, rise: 0.09, decay: 5, jitter: 0.09, noise: 0.24 },
  ex: { pipeMs: [3.9, 4.3], pipeLp: 2200, refl: 0.6, bal: [0.62, 0.38], cross: 0.05, lp: [800, 2300, 900], drive: 3.2, dry: 0.65, hiss: 0.06, hissHz: 1900, gain: 0.7,
    formants: [[130, 1.8, 1.2], [300, 2.4, 1.1], [680, 3, 0.8], [1400, 3.6, 0.45], [2500, 4, 0.2]] },
  intake: { hz: 380, q: 2.4, gain: 0.5, hiss: 0.3, dry: 0.35 },
  mech: { gain: 0.5, hz: 2900 },
  trans: { ...GT_BOX, gear: 0.4, final: 0.26 },
  turbo: { type: 'bov', from: 0.36, full: 0.72, up: 2.8, down: 3, whistle: [2300, 5600], rush: [750, 2000], whistleGain: 0.06, rushGain: 0.8, blowGain: 0.7, flutterHz: 22, gain: 1 },
  overrun: { ...POP_HARD, rate: 0.2, level: 1.0 },
};
const ASTON = [
  mk({ id: 'thunder', name: 'Cross-plane V8 twin-turbo, as raced', note: 'The deepest car on the grid: a loping, chest-level thunder that never really screams, with heavy bangs when you lift.', ...astonBase }),
  mk({ id: 'bark', name: 'Side exits, hard bark', note: 'Shorter, open pipes: the rumble gets a hard, hammering edge, one bank louder than the other, and the overrun crackles like gunfire.', ...astonBase,
    pulse: { ...astonBase.pulse, noise: 0.34, decay: 6.5 },
    ex: { ...astonBase.ex, pipeMs: [3.1, 3.5], lp: [1300, 3600, 1300], drive: 4.2, bal: [0.75, 0.25], cross: 0, formants: [[160, 2, 1.1], [380, 2.6, 1.1], [860, 3.2, 1.0], [1800, 4, 0.7], [3000, 4, 0.3]] },
    overrun: { ...POP_HARD, rate: 0.34, crackle: 0.4, level: 1.2 } }),
  mk({ id: 'smooth', name: 'Linked banks: smoother and higher', note: 'With the two banks joined before the tailpipes the lope evens out: less rumble, a tighter and more urgent V8 note, more turbo whistle.', ...astonBase,
    ex: { ...astonBase.ex, bal: [0.5, 0.5], cross: 0.7, pipeMs: [3.3, 3.4], formants: [[190, 2, 0.9], [440, 2.6, 1.0], [950, 3.2, 0.9], [1900, 4, 0.5]] },
    turbo: { ...astonBase.turbo, whistleGain: 0.1 }, overrun: { ...POP_SOFT, rate: 0.16, level: 0.8 } }),
  mk({ id: 'onboard', name: 'Onboard: gearbox forward', note: 'From the seat: the gear whine rides on top of the thunder.', ...astonBase,
    trans: { ...GT_BOX, gear: 0.72, final: 0.44, ripple: 0.55, lash: 0.7 } }),
];

export const VOICES = { f1: F1, f2: F2, hybrid: HYBRID, porsche: PORSCHE, mclaren: MCLAREN, ferrari: FERRARI, aston: ASTON };
// The voice each car uses in the game (picked in the sound showroom, sound/).
export const PICKS = { f1: 'v8', f2: 'v6t', hybrid: 'v8na', porsche: 'measured-quiet', mclaren: 'smooth', ferrari: 'sweet', aston: 'thunder' };
export const voiceFor = (car) => VOICES[car]?.find((v) => v.id === PICKS[car]) || VOICES[car]?.[0] || VOICES.f1[0];
export const CLOSED = { porsche: true, mclaren: true, ferrari: true, aston: true }; // closed cockpit
