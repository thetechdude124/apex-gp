// Cylinder events in firing order. Angles are in crank degrees over two revolutions.
// The last two columns are relative cylinder pressure and runner travel time in ms.
// The acoustic tuning below is an approximation of the intended character.
const six = [0, 120, 240, 360, 480, 600];
const eight = [0, 90, 180, 270, 360, 450, 540, 630];
const alternate = [0, 1];
const cross = [0, 1, 0, 0, 1, 0, 1, 1];
const layout = (angles, banks, travel) => angles.map((angle, i) =>
  [angle, banks[i % banks.length], [1.08, .91, 1.03, 1.12, .88, .98, .94, 1.06][i], travel[i]]);

// A common-pin 90° V6 gives the Formula One cars their paired 90/150° cadence.
const f1 = layout([0, 90, 240, 330, 480, 570], alternate, [.12, .21, .05, .14, .28, .03]);
const f2 = layout(six, alternate, [.07, .24, .39, .12, .25, .49]);
const boxer = layout(six, alternate, [.08, .46, .23, .6, .37, .1]);
const shortV6 = layout(six, alternate, [.12, .02, .2, .17, .06, .25]);
const flatV8 = layout(eight, alternate, [.07, .28, .19, .02, .23, .37, .09, .15]);
const crossV8 = layout(eight, cross, [.04, .38, .26, .16, .54, .25, .09, .42]);

// Shared hardware. Keep the pitched gearbox and motor well below the combustion
// sounds, even in the cockpit. The prototype's seven ratios differ from the GTs.
const gt = [8, 9, 11, 12, 14, 15], proto = [7, 8, 10, 11, 12, 14, 15];
const formula = [5, 6, 7, 8, 9, 10, 11, 12];
const motor = { order: 9.5, idle: 0, drive: .007, regen: .016 };
const hybridMotor = { order: 11, idle: 0, drive: .012, regen: .026 };
const single = { type: 'bov', up: 3, down: 4.6, held: 0, rush: [720, 1910], blowGain: .27, flutterHz: 21 };
const twin = { ...single, type: 'flutter', up: 4.5, rush: [850, 2300], flutterHz: 26 };
const mguH = { ...single, type: 'held', up: 6, down: 2.2, held: .52, rush: [1060, 2680] };

const rb = { cyl: f1, teeth: formula, turbo: mguH, elec: motor, bodyHz: 205, width: .165, ms: .19 };
const mecachrome = { cyl: f2, teeth: gt, turbo: single, bodyHz: 169, width: .2, ms: .32 };
const prototype = { cyl: crossV8, teeth: proto, elec: hybridMotor, bodyHz: 159, width: .165, ms: .28 };
const r911 = { cyl: boxer, teeth: gt, bodyHz: 205, width: .16, ms: .17 };
const m720 = { cyl: flatV8, teeth: gt, turbo: twin, bodyHz: 192, width: .16, ms: .28 };
const f296 = { cyl: shortV6, teeth: gt, turbo: twin, bodyHz: 220, width: .17, ms: .24 };
const vantage = { cyl: crossV8, teeth: gt, turbo: twin, bodyHz: 141, width: .19, ms: .38 };

// Each tune changes the acoustic path, combustion envelope and off-throttle
// response together. Pipe lengths are round trips in ms. Peaks are broad
// exhaust resonances in Hz, independent of engine speed.
function tune(base, id, name, note, {
  pipes, bank, peaks, airbox, bite, body, rasp, lift, gain = 1,
  intake = .55, spread = 1, box = 1, boost = 1, ring = .44,
}) {
  const { cyl, teeth, elec, turbo, bodyHz, width, ms } = base;
  return {
    id, name, note, rpmScale: 1,
    cyl: cyl.map(([a, b, strength, travel]) => [a, b, strength, travel * spread]),
    pulse: { width, ms, rise: .105 - .047 * bite, decay: 4.8 + 3.8 * bite, jitter: .13 + .06 * rasp },
    ex: {
      pipeMs: pipes, refl: ring, bal: [bank, 1 - bank],
      lp: [1100 + 1300 * bite, 1550 + 3200 * bite, 950 + 1200 * bite],
      formants: peaks.map((f, i) => [f, [1.45, 1.9, 2.15, 2.5][i], [.86, .84, .73, .49][i]]),
      drive: 2.5 + bite * 1.4, gain, bodyHz, body, rasp,
    },
    intake: { hz: airbox, gain: intake },
    mech: { hz: airbox * 5.2, gain: .055 },
    trans: { teeth, finalTeeth: teeth === formula ? 19 : 23, gain: .018 * box },
    elec, turbo: turbo && { ...turbo, gain: boost },
    overrun: { rate: .009 + .042 * lift, level: .33 + .74 * lift, hold: .18 + .48 * lift },
  };
}

export const ORIGINALS = {
  f1: [
    tune(rb, 'rb20', 'Red Bull · Honda', 'A gravelly bark on boost, with short, broken pulses under braking.', {
      pipes: [2.06, 2.49], bank: .56, peaks: [216, 620, 1390, 2770], airbox: 520,
      bite: .77, body: 1.34, rasp: 1.05, lift: .62, spread: 1.4 }),
    tune(rb, 'amr24', 'Aston Martin · Mercedes', 'A rounder growl with a smooth rise through the upper gears and a softer lift.', {
      pipes: [3.16, 3.42], bank: .42, peaks: [220, 520, 1020, 2190], airbox: 370,
      bite: .36, body: 1.65, rasp: .68, lift: .28, intake: .76, spread: .65, ring: .36 }),
    tune(rb, 'rb19', 'Red Bull · Short exhaust', 'A sharp exhaust edge that opens up at high revs and snaps on each shift.', {
      pipes: [1.61, 1.96], bank: .34, peaks: [375, 865, 1770, 3550], airbox: 605,
      bite: .97, body: .96, rasp: 1.21, lift: .82, spread: 1.45, gain: 1.12, ring: .53, intake: .4 }),
    tune(rb, 'amr25', 'Aston Martin · Airbox', 'A hollow intake roar over a low exhaust beat, with a hint of boost on lift.', {
      pipes: [2.54, 3.18], bank: .76, peaks: [180, 470, 1250, 2430], airbox: 625,
      bite: .51, body: 1.54, rasp: .81, lift: .44, intake: .93, spread: 1.65, boost: 1.5 }),
  ],
  f2: [
    tune(mecachrome, 'race24', 'Mecachrome · Race', 'A coarse midrange growl, then a short rush of air as the throttle closes.', {
      pipes: [3.21, 3.92], bank: .67, peaks: [194, 466, 1040, 2120], airbox: 410,
      bite: .48, body: 1.46, rasp: .98, lift: .58, intake: .62, spread: 1.31 }),
    tune(mecachrome, 'bark24', 'Short collector', 'Dry, close exhaust pulses with a harder crack on downshifts.', {
      pipes: [2.28, 2.61], bank: .41, peaks: [288, 714, 1420, 2980], airbox: 547,
      bite: .92, body: 1.08, rasp: 1.28, lift: .91, intake: .4, spread: .95, ring: .56 }),
    tune(mecachrome, 'deep24', 'Long headers', 'A heavy low note that rolls away slowly when you lift.', {
      pipes: [4.06, 4.94], bank: .79, peaks: [142, 337, 835, 1730], airbox: 310,
      bite: .24, body: 1.87, rasp: .77, lift: .72, intake: .68, spread: 1.64, gain: .8 }),
    tune({ ...mecachrome, turbo: { ...single, type: 'flutter' } }, 'intake24', 'Turbo inlet', 'Strong induction pulses, with compressor chatter after a full pull.', {
      pipes: [2.75, 3.35], bank: .54, peaks: [242, 605, 1210, 2390], airbox: 495,
      bite: .64, body: 1.27, rasp: .79, lift: .21, intake: 1.04, spread: .57, boost: 1.66 }),
  ],
  hybrid: [
    tune(prototype, 'v8-race', '5.5 L V8 · Cross-plane', 'An uneven, naturally aspirated rumble with a hard top end.', {
      pipes: [3.68, 4.31], bank: .74, peaks: [151, 388, 978, 2230], airbox: 388,
      bite: .76, body: 1.67, rasp: 1.04, lift: .76, intake: .73 }),
    tune({ ...prototype, cyl: shortV6, turbo: twin }, 'v6-boost', 'V6 · Twin turbo', 'Tight firing pulses, quick boost and a light electric note under braking.', {
      pipes: [2.51, 2.92], bank: .44, peaks: [312, 686, 1550, 2720], airbox: 534,
      bite: .62, body: 1.28, rasp: .82, lift: .4, spread: 1.54, gain: 1.33 }),
    tune({ ...prototype, cyl: flatV8, turbo: twin }, 'v8-boost', 'V8 · Twin turbo', 'Even banks build into a layered rasp, followed by turbo flutter.', {
      pipes: [2.75, 3.19], bank: .64, peaks: [245, 578, 1230, 2470], airbox: 490,
      bite: .53, body: 1.38, rasp: .99, lift: .63, spread: 1.36, boost: 1.43 }),
    tune({ ...prototype, cyl: flatV8 }, 'v8-sprint', 'V8 · Flat-plane', 'An open, high-revving V8 with a pronounced intake snarl.', {
      pipes: [1.9, 2.28], bank: .32, peaks: [355, 825, 1840, 3320], airbox: 670,
      bite: .99, body: 1.12, rasp: 1.18, lift: .85, intake: .93, gain: 1.19, ring: .53 }),
  ],
  porsche: [
    tune(r911, 'rsr', 'Boxer howl', 'A metallic flat-six that gets brighter as the throttle opens.', {
      pipes: [1.97, 2.38], bank: .68, peaks: [230, 769, 1570, 3280], airbox: 625,
      bite: .9, body: 1.4, rasp: .98, lift: .65, intake: .84, box: 1.34, ring: .54 }),
    tune(r911, 'trumpets', 'Intake trumpets', 'A resonant gulp on corner exit and a cleaner, sustained top end.', {
      pipes: [2.44, 2.66], bank: .49, peaks: [331, 926, 1820, 3740], airbox: 763,
      bite: .74, body: 1.13, rasp: .7, lift: .27, intake: 1.21, spread: .58, gain: 1.21 }),
    tune(r911, 'unequal', 'Unequal headers', 'A rough, offbeat bark with pronounced crackle on the overrun.', {
      pipes: [2.16, 3.59], bank: .79, peaks: [187, 553, 1220, 2690], airbox: 508,
      bite: .97, body: 1.59, rasp: 1.28, lift: 1, spread: 1.59, intake: .57 }),
    tune(r911, 'touring', 'Endurance', 'A mellow bass pulse with the sound of the transaxle just behind it.', {
      pipes: [3.12, 3.57], bank: .36, peaks: [164, 432, 1040, 2190], airbox: 391,
      bite: .44, body: 1.72, rasp: .81, lift: .38, intake: .68, box: 1.79, gain: 1.15, ring: .37 }),
  ],
  mclaren: [
    tune(m720, 'gt', 'Twin-turbo V8', 'A fast, even growl with a little flutter between bursts of throttle.', {
      pipes: [2.93, 3.39], bank: .67, peaks: [258, 614, 1300, 2590], airbox: 483,
      bite: .58, body: 1.41, rasp: .93, lift: .47, spread: 1.36 }),
    tune(m720, 'gate', 'Open wastegates', 'A hard rasp on boost that breaks into rapid chatter on lift.', {
      pipes: [2.12, 2.43], bank: .42, peaks: [319, 770, 1660, 3200], airbox: 568,
      bite: .96, body: 1.02, rasp: 1.29, lift: .82, gain: 1.11, boost: 1.58, ring: .55 }),
    tune(m720, 'bass', 'Long primaries', 'A deeper throb from one bank with a subdued turbine sound.', {
      pipes: [3.73, 4.41], bank: .8, peaks: [167, 410, 902, 1860], airbox: 320,
      bite: .28, body: 1.78, rasp: .81, lift: .66, spread: 1.72, boost: .62 }),
    tune({ ...m720, turbo: single }, 'plenum', 'Plenum roar', 'An airy, hollow intake with a short release of boost.', {
      pipes: [2.48, 2.95], bank: .53, peaks: [291, 518, 1140, 2280], airbox: 680,
      bite: .69, body: 1.27, rasp: .74, lift: .25, spread: .69, intake: 1.12, boost: 1.35 }),
  ],
  ferrari: [
    tune(f296, 'rosso', '120° V6', 'Quick, bright pulses with a metallic edge as the turbos spool.', {
      pipes: [2.12, 2.49], bank: .59, peaks: [327, 769, 1610, 3060], airbox: 670,
      bite: .73, body: 1.32, rasp: .92, lift: .53, intake: .8, spread: 2.37 }),
    tune(f296, 'corsa', 'Short pipes', 'A sharper exhaust crack and a bright, brassy top end.', {
      pipes: [1.91, 2.21], bank: .35, peaks: [397, 968, 2120, 3840], airbox: 745,
      bite: 1, body: 1.08, rasp: 1.2, lift: .89, intake: .51, ring: .55, spread: 1.8 }),
    tune(f296, 'bank', 'Split banks', 'A deeper, grainy pulse with a rough tail on downshifts.', {
      pipes: [2.84, 3.63], bank: .77, peaks: [173, 465, 1080, 2170], airbox: 423,
      bite: .48, body: 1.68, rasp: 1.1, lift: .76, spread: 2.18 }),
    tune(f296, 'boosted', 'Hot vee', 'A smooth intake swell with a distinct flutter as you come off boost.', {
      pipes: [2.39, 2.72], bank: .49, peaks: [237, 642, 1320, 2480], airbox: 512,
      bite: .43, body: 1.43, rasp: .69, lift: .23, intake: 1.04, boost: 1.78, spread: .81 }),
  ],
  aston: [
    tune(vantage, 'vantage', 'Cross-plane V8', 'A pronounced gallop low down that hardens into a heavy roar.', {
      pipes: [3.82, 4.46], bank: .72, peaks: [143, 345, 874, 1850], airbox: 375,
      bite: .51, body: 1.78, rasp: 1.03, lift: .74, gain: .9 }),
    tune(vantage, 'sides', 'Side exits', 'A dry, hammering beat with an emphatic crackle on downshifts.', {
      pipes: [2.57, 2.99], bank: .82, peaks: [190, 504, 1250, 2720], airbox: 451,
      bite: .92, body: 1.41, rasp: 1.27, lift: 1, spread: 1.42, ring: .54 }),
    tune(vantage, 'linked', 'Linked banks', 'An even, tighter growl with a more audible rush from the turbos.', {
      pipes: [3.13, 3.27], bank: .51, peaks: [258, 612, 1390, 2370], airbox: 545,
      bite: .67, body: 1.17, rasp: .79, lift: .39, spread: .55, boost: 1.48, gain: 1.25, intake: .83 }),
    tune(vantage, 'low', 'Endurance', 'A slow rolling bass note, softened exhaust and a quiet lift.', {
      pipes: [4.49, 5.16], bank: .31, peaks: [119, 279, 711, 1610], airbox: 286,
      bite: .22, body: 1.98, rasp: .76, lift: .24, spread: 1.63, intake: .76, ring: .37 }),
  ],
};

// Numbers refer to the original lab keys. Preserve both the exact reference
// sounds and their order. A single pick deliberately has no second reference.
export const RANKINGS = {
  f1: [4, 2], f2: [4, 3], hybrid: [2, 3], porsche: [4, 2],
  mclaren: [3], ferrari: [3], aston: [4, 1],
};
export const REFERENCES = Object.fromEntries(Object.entries(RANKINGS).map(([car, keys]) =>
  [car, keys.map(key => ORIGINALS[car][key - 1])]));
export const PICKS = Object.fromEntries(Object.entries(REFERENCES).map(([car, refs]) => [car, refs[0].id]));

// Keep the donor's crank, boost system and gearing. Unless explicitly replaced,
// its pipe balance, valve timing and exhaust resonances also carry through.
// Scale factors are relative to that particular reference, never to a generic car.
function revise(source, id, name, note, {
  pipes, bank, peaks, airbox, returnMs, fullness, response, level = 1,
  intake = 1, rasp = 1, body = 1, length = 1, lift = 1, boost = 1, mesh = 1,
}) {
  const { ex, pulse, overrun, turbo, trans } = source;
  return {
    ...source, id, name, note, sourceId: source.id,
    pulse: { ...pulse, width: pulse.width * length, ms: pulse.ms * length },
    ex: {
      ...ex, gain: ex.gain * level, body: ex.body * body, rasp: ex.rasp * rasp,
      pipeMs: pipes ?? ex.pipeMs, bal: bank === undefined ? ex.bal : [bank, 1 - bank],
      formants: ex.formants.map(([f, q, amount], i) => [peaks?.[i] ?? f, q, amount]),
    },
    intake: { hz: airbox ?? source.intake.hz, gain: source.intake.gain * intake, returnMs, fullness },
    response,
    overrun: { rate: overrun.rate * lift, level: overrun.level * Math.sqrt(lift), hold: overrun.hold * lift },
    trans: { ...trans, gain: trans.gain * mesh },
    turbo: turbo && { ...turbo, gain: turbo.gain * boost },
  };
}

const [air, mercedes] = REFERENCES.f1;
const [inlet, headers] = REFERENCES.f2;
const [proto6, proto8] = REFERENCES.hybrid;
const [touring, trumpets] = REFERENCES.porsche;
const [primaries] = REFERENCES.mclaren;
const [split] = REFERENCES.ferrari;
const [low, gallop] = REFERENCES.aston;

export const VOICES = {
  f1: [
    revise(air, 'am-plenum', 'Aston Martin · Plenum', 'A deeper intake pulse as the throttle opens, with a soft puff on lift.', {
      returnMs: 1.28, fullness: .74, response: .62, pipes: [2.31, 3.45], airbox: 563, boost: .78, rasp: .91, level: .96 }),
    revise(air, 'am-paired', 'Aston Martin · Paired pulses', 'One bank comes forward under load. Listen for the double beat after each shift.', {
      returnMs: 2.78, fullness: .67, response: 1, pipes: [2.89, 3.76], bank: .82,
      peaks: [205, 535, 1130, 2250], airbox: 480, intake: .83, length: .92, lift: 1.28, boost: .66 }),
    revise(air, 'am-flow', 'Aston Martin · Long inlet', 'The airbox builds more gradually over the softer Mercedes exhaust.', {
      returnMs: 3.68, fullness: .92, response: .32, pipes: mercedes.ex.pipeMs, peaks: [210, 500, 1090, 2110],
      bank: .54, airbox: 414, length: 1.08, rasp: .81, lift: .73, level: .89 }),
    revise(mercedes, 'am-torque', 'Aston Martin · Low growl', 'A rounded low growl with a clearer bark as power returns.', {
      returnMs: 3.56, fullness: .58, response: .86, pipes: [2.94, 3.81], bank: .48,
      airbox: 398, body: 1.11, intake: .92, length: 1.03, mesh: .72, level: .92 }),
  ],
  f2: [
    revise(inlet, 'meca-pulse', 'Mecachrome · Induction', 'A stronger intake beat and short, distinct flutter when you lift.', {
      returnMs: 2.26, fullness: .85, response: .71, pipes: [2.97, 3.67], airbox: 452, body: 1.08, boost: .83, level: .96 }),
    revise(inlet, 'meca-pull', 'Mecachrome · Midrange', 'A quicker bark out of slow corners and less air noise on a long straight.', {
      returnMs: 1.61, fullness: .66, response: 1.12, pipes: [3.19, 3.74], bank: .68,
      peaks: [214, 530, 1160, 2140], airbox: 572, boost: .57, lift: 1.38, length: .91 }),
    revise(inlet, 'meca-long', 'Mecachrome · Long inlet', 'Inlet chatter over the longer, lower exhaust of the second pick.', {
      returnMs: 3.52, fullness: 1.12, response: .57, pipes: headers.ex.pipeMs, bank: .71,
      peaks: [166, 398, 865, 1740], airbox: 372, rasp: .89, body: 1.22, length: 1.08, level: .84 }),
    revise(headers, 'meca-roll', 'Mecachrome · Overrun', 'A broad low growl with spaced-out burbles under braking.', {
      returnMs: 2.91, fullness: .74, response: .85, pipes: [4.34, 5.19], airbox: 344,
      bank: .69, lift: 1.18, intake: 1.18, length: .96, boost: .77 }),
  ],
  hybrid: [
    revise(proto6, 'proto6-charge', 'V6 · Fast boost', 'A full intake pulse on corner exit and a short lift between gears.', {
      returnMs: 1.94, fullness: 1.08, response: 1.04, pipes: [2.28, 3.18], airbox: 496, intake: 1.21, bank: .38, boost: .86, level: .95 }),
    revise(proto6, 'proto6-distance', 'V6 · Endurance', 'Longer pipes pull the V6 down into a smoother, bassier register.', {
      returnMs: 3.16, fullness: .85, response: .45, pipes: [3.28, 3.96], bank: .68,
      peaks: [199, 517, 1110, 2180], airbox: 383, rasp: .84, body: 1.21, length: 1.09, mesh: .7, level: .89 }),
    revise(proto8, 'proto8-pull', 'V8 · Low boost', 'The flat-plane V8 with more low-end punch and less turbine rush.', {
      returnMs: 2.44, fullness: .92, response: .81, pipes: [3.05, 3.65],
      airbox: 428, bank: .73, intake: 1.25, boost: .66, body: 1.09, level: .94 }),
    revise(proto8, 'proto8-inlet', 'V8 · Induction', 'A fast, even pulse with a brassy intake note at the top of each gear.', {
      returnMs: 1.47, fullness: .75, response: 1.1, pipes: [2.34, 2.91], bank: .55,
      peaks: [280, 733, 1510, 2910], airbox: 586, intake: 1.52, level: 1.09, length: .92, lift: .82 }),
  ],
  porsche: [
    revise(touring, 'boxer-road', 'Endurance · Flat-six', 'A fuller boxer throb with the transaxle tucked farther behind it.', {
      returnMs: 2.89, fullness: .87, response: .59, pipes: [2.94, 3.91], airbox: 420, mesh: .58, length: 1.05, level: .93 }),
    revise(touring, 'boxer-pipes', 'Endurance · Twin exits', 'Unequal pipes emphasize the bass pulse and the bark on downshifts.', {
      returnMs: 3.46, fullness: .69, response: .93, pipes: [3.35, 4.26], bank: .23,
      peaks: [170, 489, 1190, 2300], airbox: 361, lift: 1.36, mesh: .68, level: 1.03 }),
    revise(touring, 'boxer-six', 'Endurance · Six throttles', 'The endurance exhaust with a brighter rush from the intake trumpets.', {
      returnMs: 1.72, fullness: 1.18, response: .83, airbox: trumpets.intake.hz,
      intake: 1.58, bank: .46, rasp: .89, mesh: .65, length: .95 }),
    revise(trumpets, 'boxer-resonance', 'Long trumpets', 'A lower intake resonance that rises to a clear metallic howl.', {
      returnMs: 2.21, fullness: .8, response: .68, pipes: [2.77, 3.06], bank: .65,
      peaks: [249, 780, 1610, 3140], airbox: 626, body: 1.27, intake: .91, level: .97 }),
  ],
  mclaren: [
    revise(primaries, 'long-pulse', 'Long primaries · Pulse', 'A denser V8 beat with a soft turbine sound and a short lift.', {
      returnMs: 2.75, fullness: .82, response: .69, pipes: [3.97, 4.18], airbox: 355, rasp: .92, lift: .74, level: .95 }),
    revise(primaries, 'long-depth', 'Long primaries · Bass', 'A longer, rolling bass note that holds through the upper gears.', {
      returnMs: 3.72, fullness: 1.05, response: .37, pipes: [4.39, 4.93], bank: .85,
      peaks: [134, 349, 764, 1580], airbox: 287, body: 1.08, length: 1.11, level: .84 }),
    revise(primaries, 'long-air', 'Long primaries · Inlet', 'More intake growl on power, with the same muted turbos.', {
      returnMs: 1.89, fullness: 1.13, response: .9, airbox: 489, intake: 1.54,
      pipes: [3.47, 4.11], bank: .64, length: .96, lift: .69 }),
    revise(primaries, 'long-snap', 'Long primaries · Overrun', 'A tighter exhaust hit on upshifts and a broken burble on lift.', {
      returnMs: 2.32, fullness: .56, response: 1.2, pipes: [3.23, 4.52], bank: .74,
      peaks: [201, 507, 1070, 2090], airbox: 390, rasp: 1.14, length: .89, lift: 1.23 }),
  ],
  ferrari: [
    revise(split, 'split-pulse', 'Split banks · Pulse', 'The uneven exhaust texture with a more rounded edge at full load.', {
      returnMs: 2.49, fullness: .8, response: .7, pipes: [3.13, 3.46], airbox: 398, rasp: .85, length: 1.05, level: .94 }),
    revise(split, 'split-depth', 'Split banks · Low growl', 'A deeper V6 beat from longer pipes and a softer lift.', {
      returnMs: 3.41, fullness: .97, response: .45, pipes: [3.35, 4.17], bank: .83,
      peaks: [155, 393, 917, 1835], airbox: 339, body: 1.13, rasp: .79, length: 1.09, lift: .61, level: .85 }),
    revise(split, 'split-inlet', 'Split banks · Airbox', 'A hollow intake swell above the low note from the two banks.', {
      returnMs: 1.71, fullness: 1.16, response: .93, pipes: [2.69, 3.28], bank: .66,
      airbox: 543, intake: 1.57, boost: .73, length: .96, lift: .82 }),
    revise(split, 'split-braking', 'Split banks · Downshift', 'A harder bark on the blip followed by a rough, short tail.', {
      returnMs: 2.07, fullness: .64, response: 1.22, pipes: [2.47, 3.74], bank: .72,
      peaks: [208, 561, 1260, 2370], airbox: 471, length: .88, lift: 1.09, boost: .62 }),
  ],
  aston: [
    revise(low, 'low-roll', 'Endurance · Bass', 'A slow bass roll with a stronger pulse as you pick up the throttle.', {
      returnMs: 3.73, fullness: .93, response: .72, pipes: [4.17, 5.48], airbox: 311, mesh: .69, level: .94 }),
    revise(low, 'low-cruise', 'Endurance · Long pipes', 'The quietest lift, with a deep, uneven beat under power.', {
      returnMs: 4.64, fullness: .74, response: .35, pipes: [4.91, 5.72], bank: .21,
      airbox: 265, length: 1.09, rasp: .82, lift: .62, level: .88 }),
    revise(low, 'low-crossover', 'Endurance · Cross-plane', 'The softer exhaust with the stronger gallop of the second pick.', {
      returnMs: 2.97, fullness: 1.02, response: .82, pipes: gallop.ex.pipeMs, bank: .61,
      peaks: [141, 332, 832, 1850], airbox: 373, length: .95, lift: 1.51, level: .93 }),
    revise(gallop, 'low-bark', 'Cross-plane · Torque', 'A heavier hit between gears and a longer low burble on lift.', {
      returnMs: 2.45, fullness: .82, response: 1.12, pipes: [3.65, 4.72], bank: .73,
      airbox: 405, intake: 1.26, length: .93, lift: 1.14, boost: .74 }),
  ],
};

export const CLOSED = { porsche: true, mclaren: true, ferrari: true, aston: true };
const available = Object.fromEntries(Object.keys(VOICES).map(car => [car, [...ORIGINALS[car], ...VOICES[car]]]));
export const PICK_KEY = 'apex-engine-picks-v2';
export function readPicks() {
  try {
    const picks = JSON.parse(localStorage.getItem(PICK_KEY));
    return Object.fromEntries(Object.keys(available).filter(car => available[car].some(v => v.id === picks?.[car]))
      .map(car => [car, picks[car]]));
  } catch { return {}; }
}
export function voiceFor(car, picks = readPicks()) {
  if (!Object.hasOwn(available, car)) car = 'f1';
  return available[car].find(v => v.id === picks[car]) || REFERENCES[car][0];
}
