// Cylinder events in firing order. Angles are in crank degrees over two revolutions.
// The last two columns are relative cylinder pressure and runner travel time in ms.
// The acoustic tuning below is an approximation of the intended character.
const six = [0, 120, 240, 360, 480, 600];
const eight = [0, 90, 180, 270, 360, 450, 540, 630];
const alternate = [0, 1];
const cross = [0, 1, 0, 0, 1, 0, 1, 1];
const layout = (angles, banks, travel) => angles.map((angle, i) =>
  [angle, banks[i % banks.length], [1.08, .91, 1.03, 1.12, .88, .98, .94, 1.06][i], travel[i]]);

// A common-pin 90° V6 gives the Formula A cars their paired 90/150° cadence.
const formA = layout([0, 90, 240, 330, 480, 570], alternate, [.12, .21, .05, .14, .28, .03]);
const formB = layout(six, alternate, [.07, .24, .39, .12, .25, .49]);
const boxer = layout(six, alternate, [.08, .46, .23, .6, .37, .1]);
const shortV6 = layout(six, alternate, [.12, .02, .2, .17, .06, .25]);
const flatV8 = layout(eight, alternate, [.07, .28, .19, .02, .23, .37, .09, .15]);
const crossV8 = layout(eight, cross, [.04, .38, .26, .16, .54, .25, .09, .42]);

// Shared hardware. Keep the pitched gearbox and motor well below the combustion
// sounds, even in the cockpit.
const gt = [8, 9, 11, 12, 14, 15];
const formula = [5, 6, 7, 8, 9, 10, 11, 12];
const motor = { order: 9.5, idle: 0, drive: .007, regen: .016 };
const single = { type: 'bov', up: 3, down: 4.6, held: 0, rush: [720, 1910], blowGain: .27, flutterHz: 21 };
const twin = { ...single, type: 'flutter', up: 4.5, rush: [850, 2300], flutterHz: 26 };
const mguH = { ...single, type: 'held', up: 6, down: 2.2, held: .52, rush: [1060, 2680] };

const rb = { cyl: formA, teeth: formula, turbo: mguH, elec: motor, bodyHz: 205, width: .165, ms: .19 };
const fbEngine = { cyl: formB, teeth: gt, turbo: single, bodyHz: 169, width: .2, ms: .32 };
const prototype = { cyl: flatV8, teeth: gt, bodyHz: 159, width: .165, ms: .28 };
const hybrid = { ...prototype, cyl: crossV8, teeth: [7, 8, 10, 11, 12, 14, 15],
  elec: { order: 11, idle: 0, drive: .012, regen: .026 } };
const frs = { cyl: boxer, teeth: gt, bodyHz: 205, width: .16, ms: .17 };
const m720 = { cyl: flatV8, teeth: gt, turbo: twin, bodyHz: 192, width: .16, ms: .28 };
const f296 = { cyl: shortV6, teeth: gt, turbo: twin, bodyHz: 220, width: .17, ms: .24 };
const m159 = { cyl: crossV8, teeth: gt, bodyHz: 155, width: .181, ms: .31 };
const vanguard = { cyl: crossV8, teeth: gt, turbo: twin, bodyHz: 141, width: .19, ms: .38 };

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
  mercedes: [
    tune(m159, 'm159-banks', 'Side pipes', 'Unequal exhaust paths bring out the cross-plane beat.', {
      pipes: [3.1, 4.42], bank: .22, peaks: [156, 376, 654, 1620], airbox: 426, bite: .63, body: 1.42, rasp: .92, lift: .65 }),
    tune(m159, 'm159-short', 'Short primaries', 'A sharp bark at throttle opening and a hard top end.', {
      pipes: [2.64, 3.13], bank: .58, peaks: [185, 548, 1125, 2750], airbox: 580, bite: .91, body: 1.08, rasp: 1.11, lift: .78 }),
    tune(m159, 'm159-tract', 'Intake', 'Open throttles with a pronounced induction growl.', {
      pipes: [3.51, 4.07], bank: .62, peaks: [172, 490, 772, 2140], airbox: 476, bite: .79, body: 1.23, rasp: .88, lift: .53, intake: 1.1 }),
    tune(m159, 'm159-low', 'Long primaries', 'A deep pulse with gentler harmonics under power.', {
      pipes: [4.16, 5.17], bank: .31, peaks: [138, 335, 746, 1850], airbox: 317, bite: .47, body: 1.78, rasp: .73, lift: .42 }),
  ],
  formA: [
    tune(rb, 'wk20', 'Works V6 · Gravel', 'A gravelly bark on boost, with short, broken pulses under braking.', {
      pipes: [2.06, 2.49], bank: .56, peaks: [216, 620, 1390, 2770], airbox: 520,
      bite: .77, body: 1.34, rasp: 1.05, lift: .62, spread: 1.4 }),
    tune(rb, 'cu24', 'Customer V6 · Round', 'A rounder growl with a smooth rise through the upper gears and a softer lift.', {
      pipes: [3.16, 3.42], bank: .42, peaks: [220, 520, 1020, 2190], airbox: 370,
      bite: .36, body: 1.65, rasp: .68, lift: .28, intake: .76, spread: .65, ring: .36 }),
    tune(rb, 'wk19', 'Works V6 · Short exhaust', 'A sharp exhaust edge that opens up at high revs and snaps on each shift.', {
      pipes: [1.61, 1.96], bank: .34, peaks: [375, 865, 1770, 3550], airbox: 605,
      bite: .97, body: .96, rasp: 1.21, lift: .82, spread: 1.45, gain: 1.12, ring: .53, intake: .4 }),
    tune(rb, 'cu25', 'Customer V6 · Airbox', 'A hollow intake roar over a low exhaust beat, with a hint of boost on lift.', {
      pipes: [2.54, 3.18], bank: .76, peaks: [180, 470, 1250, 2430], airbox: 625,
      bite: .51, body: 1.54, rasp: .81, lift: .44, intake: .93, spread: 1.65, boost: 1.5 }),
  ],
  formB: [
    tune(fbEngine, 'race24', 'Cadet · Race', 'A coarse midrange growl, then a short rush of air as the throttle closes.', {
      pipes: [3.21, 3.92], bank: .67, peaks: [194, 466, 1040, 2120], airbox: 410,
      bite: .48, body: 1.46, rasp: .98, lift: .58, intake: .62, spread: 1.31 }),
    tune(fbEngine, 'bark24', 'Short collector', 'Dry, close exhaust pulses with a harder crack on downshifts.', {
      pipes: [2.28, 2.61], bank: .41, peaks: [288, 714, 1420, 2980], airbox: 547,
      bite: .92, body: 1.08, rasp: 1.28, lift: .91, intake: .4, spread: .95, ring: .56 }),
    tune(fbEngine, 'deep24', 'Long headers', 'A heavy low note that rolls away slowly when you lift.', {
      pipes: [4.06, 4.94], bank: .79, peaks: [142, 337, 835, 1730], airbox: 310,
      bite: .24, body: 1.87, rasp: .77, lift: .72, intake: .68, spread: 1.64, gain: .8 }),
    tune({ ...fbEngine, turbo: { ...single, type: 'flutter' } }, 'intake24', 'Turbo inlet', 'Strong induction pulses, with compressor chatter after a full pull.', {
      pipes: [2.75, 3.35], bank: .54, peaks: [242, 605, 1210, 2390], airbox: 495,
      bite: .64, body: 1.27, rasp: .79, lift: .21, intake: 1.04, spread: .57, boost: 1.66 }),
  ],
  proto1: [
    tune(hybrid, 'v8-race', '5.5 L V8 · Cross-plane', 'An uneven, naturally aspirated rumble with a hard top end.', {
      pipes: [3.68, 4.31], bank: .74, peaks: [151, 388, 978, 2230], airbox: 388,
      bite: .76, body: 1.67, rasp: 1.04, lift: .76, intake: .73 }),
    tune({ ...hybrid, cyl: shortV6, turbo: twin }, 'v6-boost', 'V6 · Twin turbo', 'Tight firing pulses, quick boost and a light electric note under braking.', {
      pipes: [2.51, 2.92], bank: .44, peaks: [312, 686, 1550, 2720], airbox: 534,
      bite: .62, body: 1.28, rasp: .82, lift: .4, spread: 1.54, gain: 1.33 }),
    tune({ ...hybrid, cyl: flatV8, turbo: twin }, 'v8-boost', 'V8 · Twin turbo', 'Even banks build into a layered rasp, followed by turbo flutter.', {
      pipes: [2.75, 3.19], bank: .64, peaks: [245, 578, 1230, 2470], airbox: 490,
      bite: .53, body: 1.38, rasp: .99, lift: .63, spread: 1.36, boost: 1.43 }),
    tune({ ...hybrid, cyl: flatV8 }, 'v8-sprint', 'V8 · Flat-plane', 'An open, high-revving V8 with a pronounced intake snarl.', {
      pipes: [1.9, 2.28], bank: .32, peaks: [355, 825, 1840, 3320], airbox: 670,
      bite: .99, body: 1.12, rasp: 1.18, lift: .85, intake: .93, gain: 1.19, ring: .53 }),
  ],
  // Keep the original prototype IDs across all three rounds for saved P2 choices.
  proto2: [
    tune(prototype, 'v8-race', 'V8 · Race', 'A deep, naturally aspirated rumble with a hard top end.', {
      pipes: [3.68, 4.31], bank: .74, peaks: [151, 388, 978, 2230], airbox: 388,
      bite: .76, body: 1.67, rasp: 1.04, lift: .76, intake: .73 }),
    tune(prototype, 'v6-boost', 'V8 · Short headers', 'Short pipes sharpen the exhaust pulses as the revs climb.', {
      pipes: [2.51, 2.92], bank: .44, peaks: [312, 686, 1550, 2720], airbox: 534,
      bite: .62, body: 1.28, rasp: .82, lift: .4, gain: 1.33 }),
    tune(prototype, 'v8-boost', 'V8 · Rasp', 'Even banks build into a layered rasp under load.', {
      pipes: [2.75, 3.19], bank: .64, peaks: [245, 578, 1230, 2470], airbox: 490,
      bite: .53, body: 1.38, rasp: .99, lift: .63 }),
    tune(prototype, 'v8-sprint', 'V8 · Flat-plane', 'An open, high-revving V8 with a pronounced intake snarl.', {
      pipes: [1.9, 2.28], bank: .32, peaks: [355, 825, 1840, 3320], airbox: 670,
      bite: .99, body: 1.12, rasp: 1.18, lift: .85, intake: .93, gain: 1.19, ring: .53 }),
  ],
  falke: [
    tune(frs, 'rsr', 'Boxer howl', 'A metallic flat-six that gets brighter as the throttle opens.', {
      pipes: [1.97, 2.38], bank: .68, peaks: [230, 769, 1570, 3280], airbox: 625,
      bite: .9, body: 1.4, rasp: .98, lift: .65, intake: .84, box: 1.34, ring: .54 }),
    tune(frs, 'trumpets', 'Intake trumpets', 'A resonant gulp on corner exit and a cleaner, sustained top end.', {
      pipes: [2.44, 2.66], bank: .49, peaks: [331, 926, 1820, 3740], airbox: 763,
      bite: .74, body: 1.13, rasp: .7, lift: .27, intake: 1.21, spread: .58, gain: 1.21 }),
    tune(frs, 'unequal', 'Unequal headers', 'A rough, offbeat bark with pronounced crackle on the overrun.', {
      pipes: [2.16, 3.59], bank: .79, peaks: [187, 553, 1220, 2690], airbox: 508,
      bite: .97, body: 1.59, rasp: 1.28, lift: 1, spread: 1.59, intake: .57 }),
    tune(frs, 'touring', 'Endurance', 'A mellow bass pulse with the sound of the transaxle just behind it.', {
      pipes: [3.12, 3.57], bank: .36, peaks: [164, 432, 1040, 2190], airbox: 391,
      bite: .44, body: 1.72, rasp: .81, lift: .38, intake: .68, box: 1.79, gain: 1.15, ring: .37 }),
  ],
  marlow: [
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
  volante: [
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
  ashford: [
    tune(vanguard, 'vanguard', 'Cross-plane V8', 'A pronounced gallop low down that hardens into a heavy roar.', {
      pipes: [3.82, 4.46], bank: .72, peaks: [143, 345, 874, 1850], airbox: 375,
      bite: .51, body: 1.78, rasp: 1.03, lift: .74, gain: .9 }),
    tune(vanguard, 'sides', 'Side exits', 'A dry, hammering beat with an emphatic crackle on downshifts.', {
      pipes: [2.57, 2.99], bank: .82, peaks: [190, 504, 1250, 2720], airbox: 451,
      bite: .92, body: 1.41, rasp: 1.27, lift: 1, spread: 1.42, ring: .54 }),
    tune(vanguard, 'linked', 'Linked banks', 'An even, tighter growl with a more audible rush from the turbos.', {
      pipes: [3.13, 3.27], bank: .51, peaks: [258, 612, 1390, 2370], airbox: 545,
      bite: .67, body: 1.17, rasp: .79, lift: .39, spread: .55, boost: 1.48, gain: 1.25, intake: .83 }),
    tune(vanguard, 'low', 'Endurance', 'A slow rolling bass note, softened exhaust and a quiet lift.', {
      pipes: [4.49, 5.16], bank: .31, peaks: [119, 279, 711, 1610], airbox: 286,
      bite: .22, body: 1.98, rasp: .76, lift: .24, spread: 1.63, intake: .76, ring: .37 }),
  ],
};

// Keys are 1-based within each round. Keep A/B tied to the exact parent
// sounds even when a listener subsequently changes their own rankings.
export const RANKINGS = {
  1: {
    formA: [4, 2], formB: [4, 3], proto1: [2, 3], proto2: [2, 3], falke: [4, 2],
    marlow: [3], volante: [3], ashford: [4, 1], mercedes: [1, 2],
  },
  2: {
    formA: [3, 2], formB: [3, 4], proto1: [2, 3], proto2: [2, 3], falke: [4, 1],
    marlow: [1, 2], volante: [1, 2], ashford: [2, 4], mercedes: [1, 3],
  },
};
function references(round, profiles) {
  return Object.fromEntries(Object.entries(RANKINGS[round]).map(([car, keys]) =>
    [car, keys.map(key => profiles[car][key - 1])]));
}
const firstPicks = references(1, ORIGINALS);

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

const [air, mercedes] = firstPicks.formA;
const [inlet, headers] = firstPicks.formB;
const [proto6, proto8] = firstPicks.proto1;
const [shortHeaders, raspV8] = firstPicks.proto2;
const [touring, trumpets] = firstPicks.falke;
const [primaries] = firstPicks.marlow;
const [split] = firstPicks.volante;
const [low, gallop] = firstPicks.ashford;

const [banks, shortPipes] = firstPicks.mercedes;
const roundTwo = {
  mercedes: [
    revise(banks, 'm159-pulse', 'Side pipes · Pulse', 'More low-order energy on the way out of corners.', {
      returnMs: 3.35, fullness: .81, response: .94, bank: .18, peaks: [150, 423, 678, 1330] }),
    revise(banks, 'm159-brake', 'Side pipes · Coast', 'A more prominent exhaust note under engine braking.', {
      returnMs: 3.74, fullness: .67, response: .74, length: 1.06, lift: 1.35, body: 1.12 }),
    revise(shortPipes, 'm159-hard', 'Short primaries · Attack', 'Resonances near 560 Hz and 1.2 kHz sharpen the bark.', {
      returnMs: 2.63, fullness: .82, response: 1.12, peaks: [164, 560, 1220, 2470], bank: .29 }),
    revise(shortPipes, 'm159-open', 'Short primaries · Intake', 'A louder induction note as the throttles open.', {
      returnMs: 2.8, fullness: .94, response: .83, airbox: 530, intake: 1.38, rasp: .85 }),
  ],
  formA: [
    revise(air, 'cu-plenum', 'Customer V6 · Plenum', 'A deeper intake pulse as the throttle opens, with a soft puff on lift.', {
      returnMs: 1.28, fullness: .74, response: .62, pipes: [2.31, 3.45], airbox: 563, boost: .78, rasp: .91, level: .96 }),
    revise(air, 'cu-paired', 'Customer V6 · Paired pulses', 'One bank comes forward under load. Listen for the double beat after each shift.', {
      returnMs: 2.78, fullness: .67, response: 1, pipes: [2.89, 3.76], bank: .82,
      peaks: [205, 535, 1130, 2250], airbox: 480, intake: .83, length: .92, lift: 1.28, boost: .66 }),
    revise(air, 'cu-flow', 'Customer V6 · Long inlet', 'The airbox builds more gradually over the softer exhaust.', {
      returnMs: 3.68, fullness: .92, response: .32, pipes: mercedes.ex.pipeMs, peaks: [210, 500, 1090, 2110],
      bank: .54, airbox: 414, length: 1.08, rasp: .81, lift: .73, level: .89 }),
    revise(mercedes, 'cu-torque', 'Customer V6 · Low growl', 'A rounded low growl with a clearer bark as power returns.', {
      returnMs: 3.56, fullness: .58, response: .86, pipes: [2.94, 3.81], bank: .48,
      airbox: 398, body: 1.11, intake: .92, length: 1.03, mesh: .72, level: .92 }),
  ],
  formB: [
    revise(inlet, 'fb-pulse', 'Cadet · Induction', 'A stronger intake beat and short, distinct flutter when you lift.', {
      returnMs: 2.26, fullness: .85, response: .71, pipes: [2.97, 3.67], airbox: 452, body: 1.08, boost: .83, level: .96 }),
    revise(inlet, 'fb-pull', 'Cadet · Midrange', 'A quicker bark out of slow corners and less air noise on a long straight.', {
      returnMs: 1.61, fullness: .66, response: 1.12, pipes: [3.19, 3.74], bank: .68,
      peaks: [214, 530, 1160, 2140], airbox: 572, boost: .57, lift: 1.38, length: .91 }),
    revise(inlet, 'fb-long', 'Cadet · Long inlet', 'Inlet chatter over the longer, lower exhaust of the second pick.', {
      returnMs: 3.52, fullness: 1.12, response: .57, pipes: headers.ex.pipeMs, bank: .71,
      peaks: [166, 398, 865, 1740], airbox: 372, rasp: .89, body: 1.22, length: 1.08, level: .84 }),
    revise(headers, 'fb-roll', 'Cadet · Overrun', 'A broad low growl with spaced-out burbles under braking.', {
      returnMs: 2.91, fullness: .74, response: .85, pipes: [4.34, 5.19], airbox: 344,
      bank: .69, lift: 1.18, intake: 1.18, length: .96, boost: .77 }),
  ],
  proto1: [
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
  proto2: [
    revise(shortHeaders, 'proto6-charge', 'V8 · Pickup', 'A full intake pulse on corner exit and a short lift between gears.', {
      returnMs: 1.94, fullness: 1.08, response: 1.04, pipes: [2.28, 3.18], airbox: 496, intake: 1.21, bank: .38, level: .95 }),
    revise(shortHeaders, 'proto6-distance', 'V8 · Endurance', 'Longer pipes pull the V8 down into a smoother, bassier register.', {
      returnMs: 3.16, fullness: .85, response: .45, pipes: [3.28, 3.96], bank: .68,
      peaks: [199, 517, 1110, 2180], airbox: 383, rasp: .84, body: 1.21, length: 1.09, mesh: .7, level: .89 }),
    revise(raspV8, 'proto8-pull', 'V8 · Low end', 'The flat-plane V8 with more low-end punch and a deeper intake note.', {
      returnMs: 2.44, fullness: .92, response: .81, pipes: [3.05, 3.65],
      airbox: 428, bank: .73, intake: 1.25, body: 1.09, level: .94 }),
    revise(raspV8, 'proto8-inlet', 'V8 · Induction', 'A fast, even pulse with a brassy intake note at the top of each gear.', {
      returnMs: 1.47, fullness: .75, response: 1.1, pipes: [2.34, 2.91], bank: .55,
      peaks: [280, 733, 1510, 2910], airbox: 586, intake: 1.52, level: 1.09, length: .92, lift: .82 }),
  ],
  falke: [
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
  marlow: [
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
  volante: [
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
  ashford: [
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

export const REFERENCES = { 1: firstPicks, 2: references(2, roundTwo) };
const [longInlet, paired] = REFERENCES[2].formA;
const [longFb, overrun] = REFERENCES[2].formB;
const [endurance6, lowBoost8] = REFERENCES[2].proto1;
const [enduranceV8, lowEndV8] = REFERENCES[2].proto2;
const [howl, boxerBass] = REFERENCES[2].falke;
const [pulse8, bass8] = REFERENCES[2].marlow;
const [pulse6, bass6] = REFERENCES[2].volante;
const [longPipes, torque8] = REFERENCES[2].ashford;

// Each outlet has a return time, high frequency loss, reflection strength
// and sensitivity to the front of a pulse when the driver gets on the gas.
function evolve(parent, id, name, note, { outlet, straight, ...changes }) {
  const v = revise(parent, id, name, note, {
    returnMs: parent.intake.returnMs, fullness: parent.intake.fullness,
    response: parent.response, ...changes,
  });
  const [ms, hz, amount, bite] = outlet;
  v.ex.collector = { ms, hz, amount, bite };
  if (straight) {
    // Approximate output gear counts and final drive for the game's six
    // speeds. Preserve the same gear train across the four Porsche takes.
    const { gain, ...character } = straight;
    v.trans = { teeth: [38, 34, 30, 27, 24, 22], finalTeeth: 37, gain,
      straight: { ratio: 37 / 11, ...character } };
  }
  return v;
}

const [amgPulse, hard8] = REFERENCES[2].mercedes;

// Keep the original selectable by its saved ID and as the no-bank fallback.
const sweep = evolve(longInlet, 'cu-sweep', 'Customer V6 · Long sweep', 'A soft V6 beat that opens into a fuller roar through the upper gears.', {
  outlet: [4.27, 1670, .51, .62], pipes: [2.86, 3.34], bank: .61, airbox: 451, response: .56, boost: .72,
});

export const VOICES = {
  mercedes: [
    evolve(amgPulse, 'm159-deep', 'V8 · Deep', 'Longer side pipes with a bass-heavy exhaust note.', {
      outlet: [4.72, 1460, .61, .79], pipes: [4.09, 4.94], body: 1.16, length: 1.09 }),
    evolve(hard8, 'm159-bite', 'V8 · Sprint', 'Short side pipes and brighter upper harmonics.', {
      outlet: [3.01, 2930, .54, .97], intake: 1.14, response: 1.16, length: .94 }),
    evolve(hard8, 'm159-overrun', 'V8 · Overrun', 'A pronounced burble when you come off the throttle.', {
      outlet: [4.03, 2190, .73, .83], bank: .69, lift: 1.31, mesh: 1.33 }),
    { onboard: { engine: 'm159' }, ...evolve(amgPulse, 'm159-onboard', 'Toll · Onboard', 'Stereo V8 cycles under power and on overrun, with the six-speed transaxle.', {
      outlet: [3.63, 1970, .56, .82], peaks: [163, 553, 1180, 2370], bank: .23, intake: 1.19,
      straight: { gain: .049, caseHz: 1150, edge: .3, coast: .72, final: .75 } }) },
  ],
  formA: [
    { ...sweep, id:'sf21-onboard', name:'Cinderlark Redshift · Onboard',
      note:'Recorded V6 firing cycles, a short ignition cut and a rising final drive that continues across shifts.',
      trans:{ ...sweep.trans, finalTeeth:6.2 }, onboard:{ model:'sf21', cyclesAtLimit:12500/120 } },
    evolve(longInlet, 'cu-swell', 'Customer V6 · Deep inlet', 'Longer intake pulses, with the low exhaust note lingering as you lift.', {
      outlet: [5.45, 1150, .65, .39], pipes: [3.45, 4.09], bank: .4, airbox: 354, returnMs: 4.15,
      body: 1.18, intake: 1.26, peaks: [172, 431, 957, 1920], level: .91 }),
    evolve(paired, 'cu-sync', 'Customer V6 · Bank pulse', 'Each pair of firings stands out as the throttle comes back in.', {
      outlet: [3.37, 2150, .39, .94], pipes: [2.49, 3.54], bank: .74, airbox: 522, returnMs: 2.41,
      length: .96, rasp: .91, response: 1.15, lift: .88, level: .95 }),
    evolve(paired, 'cu-trail', 'Customer V6 · Lift', 'A smoother pull with an uneven, trailing burble under braking.', {
      outlet: [4.88, 1430, .62, .42], pipes: [3.23, 4.08], bank: .66, airbox: 421, returnMs: 3.61,
      peaks: [184, 476, 1020, 2010], body: 1.12, lift: 1.4, length: 1.13, level: .92 }),
  ],
  formB: [
    evolve(longFb, 'fb-valley', 'Cadet · Long pull', 'Low, even exhaust pulses with more intake chatter as the turbo spools.', {
      outlet: [4.53, 1510, .48, .71], pipes: [3.61, 4.86], bank: .64, airbox: 418, intake: 1.18, boost: .83 }),
    // Upgrade the existing race pick in place. Its V6 synth is the offline fallback.
    { onboard: { model: 'f2', cyclesAtLimit: 8750 / 120 },
      ...evolve(longFb, 'fb-punch', 'Cadet · Onboard', 'Stereo V6 cycles, turbo release and six-speed gearbox whine.', {
      outlet: [3.56, 2190, .57, 1.1], pipes: [3.12, 4.06], bank: .78, response: 1.1, returnMs: 2.61,
      peaks: [201, 516, 1140, 2200], airbox: 483, length: .9, boost: .66 }),
      // Effective mesh ratios, estimated from the onboard. Use shaft speed
      // during rev matching so this line can move independently of the V6.
      trans: { teeth: [46, 39, 34, 29, 25, 23], finalTeeth: 23, gain: .018, straight: { ratio: 1.72, caseHz: 1490, coast: .64, edge: .23, final: .46 } } },
    evolve(overrun, 'fb-drum', 'Cadet · Low drum', 'A deep rolling note that breaks up into separate pops on lift.', {
      outlet: [6.21, 1080, .64, .4], pipes: [4.62, 5.54], bank: .57, body: 1.16, intake: .8,
      returnMs: 3.8, rasp: .85, lift: 1.12, level: .91 }),
    evolve(overrun, 'fb-blip', 'Cadet · Downshift', 'A brassy midrange and sharp blips with a short, rough tail.', {
      outlet: [3.74, 1950, .52, .93], pipes: [3.61, 4.69], bank: .83, response: 1.25, airbox: 457,
      peaks: [204, 477, 1220, 2320], length: .9, lift: .78, level: 1.04 }),
  ],
  proto1: [
    evolve(endurance6, 'proto6-stint', 'V6 · Long stint', 'A broad low note that builds through the gears with a soft lift.', {
      outlet: [4.16, 1680, .53, .65], pipes: [3.07, 4.21], bank: .59, returnMs: 3.38, intake: 1.12, lift: .74, boost: .7 }),
    evolve(endurance6, 'proto6-exit', 'V6 · Corner exit', 'A harder pulse as the boost returns, with a higher intake note.', {
      outlet: [3.22, 2370, .44, 1.1], pipes: [2.53, 3.29], bank: .77, returnMs: 2.42, airbox: 485,
      peaks: [252, 624, 1320, 2630], length: .91, response: 1.08, boost: .86 }),
    evolve(lowBoost8, 'proto8-bank', 'V8 · Twin outlets', 'Two distinct banks give the flat-plane V8 a grainy midrange.', {
      outlet: [3.57, 2080, .55, .8], pipes: [2.68, 3.93], bank: .86, airbox: 475, response: .96, lift: 1.27, level: .96 }),
    evolve(lowBoost8, 'proto8-stint', 'V8 · Endurance', 'Long pipes pull the V8 down into a round, continuous growl.', {
      outlet: [5.27, 1270, .65, .46], pipes: [3.63, 4.28], bank: .55, airbox: 358, returnMs: 3.41,
      peaks: [161, 382, 853, 1830], body: 1.21, length: 1.1, boost: .68, level: .89 }),
    // A dedicated cross-plane fallback keeps the old twelve Lab choices intact.
    { onboard: { bank: 'cadillac', cyclesAtLimit: 8770 / 120 },
      ...evolve(ORIGINALS.proto1[0], 'lmc55r', 'Pike · V8 onboard',
        'Stereo cockpit and exhaust, with separate transaxle and hybrid tones.', {
          outlet: [3.75, 2760, .56, .92], pipes: [2.84, 3.52], bank: .61, airbox: 465,
          peaks: [126, 205, 545, 1320], returnMs: 2.27, fullness: .93, response: .81,
          length: .87, intake: 1.2, lift: .8, level: .96 }) },
  ],
  proto2: [
    evolve(enduranceV8, 'proto6-stint', 'V8 · Long stint', 'A broad low note that builds through the gears with a soft lift.', {
      outlet: [4.16, 1680, .53, .65], pipes: [3.07, 4.21], bank: .59, returnMs: 3.38, intake: 1.12, lift: .74 }),
    evolve(enduranceV8, 'proto6-exit', 'V8 · Corner exit', 'A harder pulse as the throttle opens, with a higher intake note.', {
      outlet: [3.22, 2370, .44, 1.1], pipes: [2.53, 3.29], bank: .77, returnMs: 2.42, airbox: 485,
      peaks: [252, 624, 1320, 2630], length: .91, response: 1.08 }),
    evolve(lowEndV8, 'proto8-bank', 'V8 · Twin outlets', 'Two distinct banks give the flat-plane V8 a grainy midrange.', {
      outlet: [3.57, 2080, .55, .8], pipes: [2.68, 3.93], bank: .86, airbox: 475, response: .96, lift: 1.27, level: .96 }),
    evolve(lowEndV8, 'proto8-stint', 'V8 · Endurance', 'Long pipes pull the V8 down into a round, continuous growl.', {
      outlet: [5.27, 1270, .65, .46], pipes: [3.63, 4.28], bank: .55, airbox: 358, returnMs: 3.41,
      peaks: [161, 382, 853, 1830], body: 1.21, length: 1.1, level: .89 }),
    // Append the onboard so existing Lab links, rankings and saved voices
    // still refer to the same takes. A procedural NA V8 backs up the bank.
    { onboard: { model: 'gibson' }, ...evolve(enduranceV8, 'gk428-onboard', 'Rillstone Dart · Onboard',
      'Stereo 4.2 L V8 with distinct lift, part-load and full-power cycles and a six-speed transaxle.', {
        straight: { gain: .045, caseHz: 1790, edge: .26, coast: 1.18, final: .54 },
        outlet: [3.85, 2740, .52, .95], pipes: [2.82, 3.41], bank: .7, airbox: 544,
        peaks: [259, 661, 1240, 1850], returnMs: 2.62, intake: 1.32, lift: .91, level: 1.07 }) },
  ],
  falke: [
    evolve(howl, 'boxer-sequential', 'Straight-cut · Six-speed', 'Long trumpets over a clear gear whine that steps down on every upshift.', {
      straight: { gain: .074, caseHz: 1960, edge: .24, coast: 1.04, final: .45 },
      outlet: [3.22, 2570, .5, .73], pipes: [2.51, 3.23], bank: .59, airbox: 656, rasp: .91, level: .97 }),
    evolve(howl, 'boxer-sprint', 'Straight-cut · Sprint', 'The loudest gear whine on power, with a sharper flat-six howl near redline.', {
      straight: { gain: .089, caseHz: 2360, edge: .39, coast: .88, final: .32 },
      outlet: [2.87, 3160, .57, 1.04], pipes: [2.13, 2.83], bank: .71, airbox: 739, returnMs: 1.78,
      peaks: [283, 892, 1930, 3560], response: .97, length: .93, intake: 1.12, level: .95 }),
    evolve(boxerBass, 'boxer-coast', 'Straight-cut · Overrun', 'A deep boxer beat on power. The gears sing loudest when you lift.', {
      straight: { gain: .065, caseHz: 1720, edge: .21, coast: 1.8, final: .6 },
      outlet: [4.49, 2070, .56, .79], pipes: [3.21, 4.16], bank: .28, response: 1.04,
      lift: 1.24, airbox: 476, intake: 1.34, returnMs: 2.49 }),
    { onboard: { cyclesAtLimit: 80 }, ...evolve(boxerBass, 'boxer-crown', 'Quill · Onboard', 'Stereo flat-six under power and on lift, with a rising final drive and short ignition cuts.', {
      straight: { gain: .062, caseHz: 1570, edge: .19, coast: 1.18, final: 1.17 },
      outlet: [3.62, 2320, .46, .88], pipes: [2.62, 3.47], bank: .45, returnMs: 2.2, airbox: 593,
      peaks: [213, 596, 1320, 2710], length: .93, intake: 1.52, level: 1.04 }) },
  ],
  marlow: [
    { onboard: { bank: 'marlow', cyclesAtLimit: 7950/120 },
      ...evolve(pulse8, 'long-beat', 'Sablewick Swift · Onboard', 'Stereo twin-turbo V8 with a deep bank pulse, a harder edge on boost and continuous final-drive whine.', {
        outlet: [4.83, 1540, .52, .72], pipes: [3.76, 4.55], response: .92, boost: .72, bank: .69, airbox: 376 }) },
    evolve(pulse8, 'long-edge', 'Long primaries · Edge', 'The same low V8 with a dry crack at the start of each gear.', {
      outlet: [3.46, 2210, .45, 1.15], pipes: [3.19, 4.14], bank: .8, length: .92, response: 1.17,
      peaks: [183, 481, 1030, 2130], airbox: 424, rasp: 1.15, lift: 1.33 }),
    evolve(bass8, 'low-cylinder', 'Deep V8 · Unequal pipes', 'A loping bass pulse that rolls through the braking zone.', {
      outlet: [5.89, 1140, .66, .42], pipes: [4.02, 5.47], bank: .78, returnMs: 4.06, lift: 1.48, response: .77, boost: .66 }),
    evolve(bass8, 'low-inlet', 'Deep V8 · Intake', 'More airbox growl above the bass, then a soft flutter on lift.', {
      outlet: [4.36, 1760, .5, .86], pipes: [3.71, 4.48], bank: .62, airbox: 411, returnMs: 2.68,
      length: .94, intake: 1.58, peaks: [165, 412, 945, 1950], level: 1.04 }),
  ],
  volante: [
    evolve(pulse6, 'split-beat', 'Split banks · Rhythm', 'A rounded V6 pulse with a more distinct beat from each exhaust.', {
      outlet: [3.66, 1840, .48, .77], pipes: [2.83, 3.65], bank: .79, response: .85, boost: .76, airbox: 427 }),
    evolve(pulse6, 'split-torque', 'Split banks · Pickup', 'An urgent edge above the low pulse as the twin turbos come in.', {
      outlet: [2.96, 2490, .55, 1.11], pipes: [2.44, 3.16], bank: .64, airbox: 531, returnMs: 2.09,
      peaks: [217, 571, 1260, 2470], response: 1.14, length: .9, intake: 1.14 }),
    evolve(bass6, 'split-resonance', 'Low V6 · Long pipes', 'A fuller low note through the upper gears with very little turbo rush.', {
      outlet: [4.83, 1260, .68, .49], pipes: [3.78, 4.66], bank: .73, body: 1.08, boost: .57, rasp: .85, returnMs: 3.79 }),
    { onboard: { model: '296', cyclesAtLimit: 68 }, ...evolve(bass6, 'split-lift', 'Emberfin Rondo · Onboard', 'Twin-turbo V6 under load, on trailing throttle and through the six-speed sequential gearbox.', {
      straight: { gain: .031, caseHz: 1360, edge: .19, coast: 1.45, final: .98 },
      outlet: [4.19, 1770, .58, .91], pipes: [3.07, 4.48], bank: .89, length: .92, lift: 1.81,
      response: 1.24, airbox: 421, peaks: [179, 447, 1070, 2070], level: 1.06 }) },
  ],
  ashford: [
    evolve(longPipes, 'vanguard-roll', 'Long pipes · Low roll', 'A slow, deep V8 roll with a gentle intake swell on power.', {
      outlet: [6.31, 1120, .56, .58], pipes: [4.49, 5.83], bank: .31, airbox: 298, intake: 1.24, boost: .68, response: .53 }),
    { onboard: { model: 'vantage', cyclesAtLimit: 60, finalTeeth: 39 }, ...evolve(longPipes, 'vanguard-bank', 'Alderrook Gale · Onboard', 'Stereo twin-turbo V8 with separate overrun, part throttle and full-load cycles and a speed-driven transaxle.', {
      outlet: [5.49, 1470, .65, .77], pipes: [4.03, 5.35], bank: .16, response: .89,
      peaks: [132, 334, 786, 1680], airbox: 327, returnMs: 3.92, length: .94, level: 1.05 }) },
    evolve(torque8, 'vanguard-thump', 'Cross-plane · Punch', 'The short, heavy V8 hit just after a shift with a quieter top end.', {
      outlet: [4.23, 1670, .48, 1.03], pipes: [3.38, 4.26], bank: .83, airbox: 356, response: 1.24, rasp: .86, boost: .59, level: .94 }),
    evolve(torque8, 'vanguard-lift', 'Cross-plane · Overrun', 'A rolling bass note followed by a long, uneven rumble on the brakes.', {
      outlet: [5.89, 1210, .62, .54], pipes: [4.19, 5.28], bank: .63, length: 1.12, lift: 1.29,
      peaks: [127, 312, 726, 1630], airbox: 304, returnMs: 3.85, level: .89 }),
  ],
};

// The settings of a race voice, applied over the profile it grew from. The crank and firing order stay the
// profile's. `press` is the relative pressure of each cylinder in firing order (the pattern decides how strong the
// orders below the firing frequency are), `travel` scales the differences between runner lengths and `bank` the
// difference between the two exhaust banks (1 leaves them as the profile has them, 0 removes them). `open` is how
// much of the exhaust's brightness under load is kept on a closed throttle (a microphone in the car hears far more
// of it than the tailpipe model lets through), `pops` scales the afterfire on a closed throttle and `mesh` the gear
// whine. The other groups replace single values of the same name.
export function tuned(v, t) {
  const { bank = 1, open = 0 } = t, [l0, l1, l2] = v.ex.lp;
  return {
    ...v,
    press: t.press ?? v.press, travel: t.travel ?? v.travel, lump: t.lump ?? v.lump,
    pulse: { ...v.pulse, ...t.pulse },
    ex: { ...v.ex, bal: [.5 + (v.ex.bal[0] - .5) * bank, .5 + (v.ex.bal[1] - .5) * bank],
      lp: [l0 + open * l1, (1 - open) * l1, l2], ...t.ex },
    intake: { ...v.intake, ...t.intake }, mech: { ...v.mech, ...t.mech },
    overrun: { ...v.overrun, level: v.overrun.level * (t.pops ?? 1), ...t.overrun },
    turbo: v.turbo && { ...v.turbo, ...t.turbo },
    trans: { ...v.trans, gain: v.trans.gain * (t.mesh ?? 1), ...t.trans, straight: v.trans.straight && { ...v.trans.straight, ...t.trans?.straight } },
    response: t.response ?? v.response, tone: t.tone ?? v.tone, shift: t.shift ?? v.shift,
    flatSix: t.flatSix ?? v.flatSix,
  };
}

// The nine race voices. Each began as the profile above it and was then set against measurements of an onboard
// microphone in a car of its kind: the level of each octave at three engine speeds on and off the throttle, how
// strong the orders below the firing frequency are, how deep and how long the ignition cut of an upshift is and
// how far the blip of a downshift stands out of the overrun. What is kept from the measurements is these settings,
// a few dozen numbers a car: no recorded sound and no waveform taken from one is in the game. `tone` is read by
// the rig (the correction in dB of each TONE_HZ band at each TONE_RF engine speed, throttle open and shut; `fill`
// is what is left of the engine in an upshift's ignition cut), `shift` by its gear changes, the rest by tuned().
const RACE = {
  'sf21-onboard': {
    pulse: { scatter: 0.15, drift: 0.2, jitter: 0.05, wobble: 0.4, coast: 0.5, cut: 0.368, rebound: 0.3, snap: 3 }, ex: { churn: 0.3 }, overrun: { skip: 0.12 }, travel: 0.3, bank: 0.3, lump: 0.25, response: 0.3, pops: 0.5, open: 0.7, mesh: 4,
    press: [1.4, 0.571, 1.06, 1.45, 0.536, 0.984], shift: { blip: 1.6, clack: 1, thud: 0.6 },
    tone: {
      pull: [
        [2.3, -6.5, -9.6, 7.6, -17.8, -0.8, -3.3, -11.2],
        [-1.9, -11, -6.9, 3.9, -8.3, -4.9, -3.4, -10.9],
        [0.4, -4.7, -9.6, 11, -17.7, 6, 1.8, -4.3],
      ],
      coast: [
        [5.5, 2.3, -7.6, 10.3, -15.5, 1.1, 3.1, -6.3],
        [-0.6, 1.2, -10.8, 6.1, -9.1, -1.3, -3, -6.9],
        [1, -3.7, 3.5, -2.1, -7.1, 0.3, 3, -6.2],
      ],
    },
  },
  'fb-punch': {
    pulse: { scatter: 0.15, drift: 0.2, jitter: 0.05, wobble: 0.4, coast: 0.5, cut: 0.3, rebound: 0.3, snap: 1, width: 0.11, ms: 0.2 }, ex: { churn: 0.3, pipeMs: [1.6, 1.66], collector: { ms: 1.5, hz: 2190, amount: 0.3, bite: 1.1 } }, overrun: { skip: 0.12 }, travel: 0.3, bank: 0, lump: 0.25, response: 0.35, pops: 0.5, open: 0.7, mesh: 0.8,
    press: [1.03, 0.98, 1, 1.02, 0.97, 1], shift: { blip: 2.9, clack: 0.83, thud: 0.6 },
    tone: {
      fill: 1.2,
      pull: [
        [-1.3, 4.4, 10.4, -14.2, -15.5, -18, -12, -18],
        [0.6, 5.2, 15.8, -8.4, -13.5, -7.3, -14.4, -11],
        [4.3, 18, 2.2, 16, -17.2, -8.4, -10, -12.5],
      ],
      coast: [
        [2.3, 5.5, 9.5, -14.6, -17.6, -18, -11.2, -13.6],
        [3.2, 16.8, 7.1, -2.7, -15.5, -15.9, -11.4, -6.9],
        [17.4, 21, 13.1, -4.7, -10.5, -13.4, -11.5, -15],
      ],
    },
  },
  'lmc55r': {
    pulse: { scatter: 0.15, drift: 0.2, jitter: 0.05, wobble: 0.4, coast: 0.5, cut: 0.3, rebound: 0.3, snap: 1 }, ex: { churn: 0.3 }, overrun: { skip: 0.12 }, travel: 0.3, bank: 0.3, lump: 0.25, pops: 0.5, open: 0.7, intake: { cut: 0.15 }, mesh: 1.2,
    press: [2.101, 0.231, 1.139, 2.342, 0.231, 0.231, 0.231, 1.494], shift: { blip: -0.8, clack: 0.64, thud: 0.6 },
    tone: {
      fill: 2.5,
      pull: [
        [-3.6, 4.8, -18, 0, -5.3, -2.8, -3.4, -18],
        [-6.1, -6.2, -2.1, -1.4, -1.2, -5.5, -3.1, -13.7],
        [1.5, -9.1, 2.3, -0.9, 2.1, -0.7, -1.4, -12.2],
      ],
      coast: [
        [-0.1, 3.8, -18, -2.4, -6.9, 0.8, -0.2, -12.1],
        [-7.6, -7.2, -0.5, -6.6, -2.8, -1.5, 2.9, -6.7],
        [1, -6.9, 0.8, -5.2, -1.7, -0.1, 4.4, -3.8],
      ],
    },
  },
  'gk428-onboard': {
    pulse: { scatter: 0.15, drift: 0.2, jitter: 0.05, wobble: 0.4, coast: 0.5, cut: 0.331, rebound: 0.3, snap: 3 }, ex: { churn: 0.3 }, overrun: { skip: 0.12 }, travel: 0.3, bank: 0.3, lump: 0.25, pops: 0.5, open: 0.7, mesh: 0.45,
    press: [0.752, 1.666, 0.689, 1.679, 0.249, 0.955, 0.249, 1.76], shift: { blip: 1.9, clack: 0.46, thud: 0.6 },
    tone: {
      pull: [
        [9.4, -16.5, 7.8, -4.8, -6.4, 0, 1.9, 3.8],
        [6.2, 2.2, 4, -10.2, -11.5, -4.2, -0.6, -1.7],
        [11.7, -3.5, 13.9, -4.2, -5.6, -6.1, -1.9, -4.9],
      ],
      coast: [
        [4.1, -5.5, -1.2, -6.8, -14.3, 0.3, 4.4, 1.1],
        [3.5, -1.5, 8.7, -16.2, -9.5, -2, 4.6, 4.7],
        [9.2, -6.3, 15.5, -8.2, -9, -3.1, 0.4, 8.2],
      ],
    },
  },
  'boxer-crown': {
    flatSix: true,
    pulse: { scatter: 0.12, drift: 0.18, jitter: 0.04, wobble: 0.25, coast: 0.54, cut: 0.16, rebound: 0.82, snap: 2.5 },
    ex: { churn: 0.2, pipeMs: [1.88, 2.24], collector: { ms: 3.35, hz: 2650, amount: 0.26, bite: 0.72 } },
    overrun: { skip: 0.22, rate: 0.06, level: 0.52, hold: 0.48 },
    travel: 0.2, bank: 0.25, lump: 0.2, response: 0.55, pops: 0.78, open: 0.45,
    intake: { cut: 0.18 },
    mesh: 0.82,
    trans: { straight: { caseHz: 1420, edge: 0.38, coast: 1.05, final: 0.88 } },
    press: [1.03, 0.97, 1.01, 0.99, 1.02, 0.98],
    shift: { blip: 5.2, clack: 0.72, thud: 0.88 },
    tone: {
      curve: 0.55,
      fill: 0,
      mix: [0.88, 0.68, 0.28, 0],
      pull: [
        [-2.0, 1.0, 2.0, 0.8, 0.5, 0.0, -1.0, -3.5],
        [-2.0, 0.8, 1.8, 1.2, 1.6, 1.6, 0.0, -2.5],
        [-2.0, 1.0, 1.8, 1.2, 2.4, 2.8, 0.5, -2.0],
      ],
      coast: [
        [-2.0, 1.0, 1.0, -0.5, -1.5, -2.5, -3.5, -5.0],
        [-2.5, 1.0, 2.0, 0.5, -1.0, -2.0, -3.0, -4.5],
        [-3.0, 0.5, 2.0, 1.0, -0.5, -1.5, -2.5, -4.0],
      ],
    },
  },
  'long-beat': {
    pulse: { scatter: 0.15, drift: 0.2, jitter: 0.05, wobble: 0.4, coast: 0.5, cut: 0.3, rebound: 0.3, snap: 3 }, ex: { churn: 0.3 }, overrun: { skip: 0.12 }, travel: 0.3, bank: 0.3, lump: 0.25, pops: 0.5, open: 0.7, intake: { cut: 0.15 }, mesh: 1.2,
    press: [0.287, 1.323, 0.241, 2.752, 0.241, 0.736, 0.241, 2.179], shift: { blip: 1.7, clack: 0.99, thud: 0.6 },
    tone: {
      fill: 7,
      pull: [
        [-4.8, -10, -5.7, -4.8, -0.4, 2.4, 7.7, 6.5],
        [-8.4, -11.5, 3.1, -9, -3.3, 1, 5.9, 5.4],
        [-4.4, -10.6, 7.3, -2.9, -3, 6.1, 3.8, 6],
      ],
      coast: [
        [2.8, -9.5, 2.5, -4.1, -0.7, 2.4, 8.2, 10.5],
        [2.3, -10.4, 15.5, -9, -2, 0.7, 8.3, 9.4],
        [-1.5, -9.6, 10.9, -0.5, -2.6, 10.9, 7.2, 14.1],
      ],
    },
  },
  'split-lift': {
    pulse: { scatter: 0.15, drift: 0.2, jitter: 0.05, wobble: 0.4, coast: 0.5, cut: 0.21, rebound: 0.3, snap: 1 }, ex: { churn: 0.3 }, overrun: { skip: 0.12 }, travel: 0.3, bank: 0.3, lump: 0.25, pops: 0.5, open: 0.7, mesh: 0.4,
    press: [1.227, 0.507, 1.666, 2.052, 0.249, 0.298], shift: { blip: 0.8, clack: 2, thud: 0.6 },
    tone: {
      pull: [
        [4.1, -12.7, 7.5, -13.5, 0, -2.1, 6.7, -5.3],
        [16.6, -17.7, 7.8, -2, 3.5, -0.4, 5.6, -3.6],
        [8, -3.6, 2.2, -6.4, 3.2, 5.2, 7.1, -0.7],
      ],
      coast: [
        [6, -0.5, -3.6, -6.3, -4.4, 5.7, 10.4, 0.9],
        [17.9, -13, 8, -2.5, 0.5, -1, 9.5, 2.9],
        [6.7, -4.8, 6.8, -4.1, 2.5, -2.8, 13, 5.2],
      ],
    },
  },
  'vanguard-bank': {
    pulse: { scatter: 0.15, drift: 0.2, jitter: 0.05, wobble: 0.4, coast: 0.5, cut: 0.3, rebound: 0.3, snap: 1 }, ex: { churn: 0.3 }, overrun: { skip: 0.12 }, travel: 0.3, bank: 0.3, lump: 0.25, pops: 0.5, open: 0.7, intake: { cut: 0.15 }, mesh: 1.6,
    press: [2.091, 0.233, 0.967, 2.514, 0.233, 0.821, 0.233, 0.909], shift: { blip: -0.2, clack: 0.73, thud: 0.6 },
    tone: {
      fill: 2.6,
      pull: [
        [2.9, -10.1, 2.8, -0.5, 4.4, 11.1, 12, 0.2],
        [1.5, -10, -3.4, 10.2, -3, 8.7, 12.8, 1],
        [3.2, -10.5, 9.6, -3.3, 4.1, 6.3, 15.5, 8],
      ],
      coast: [
        [-2.1, 2.3, 0.4, 0.8, 9, 12.2, 15.4, 3.8],
        [0.5, -1, 6.9, -1, 5.9, 10.5, 18, 11.5],
        [-1.9, -6, 14.4, -9, 3.9, 11.2, 18, 12.6],
      ],
    },
  },
  'm159-onboard': {
    pulse: { scatter: 0.15, drift: 0.2, jitter: 0.05, wobble: 0.4, coast: 0.5, cut: 0.127, rebound: 0.3, snap: 1 }, ex: { churn: 0.3 }, overrun: { skip: 0.12 }, travel: 0.3, bank: 0.3, lump: 0.25, pops: 0.5, open: 0.7, mesh: 0.4,
    press: [1.968, 0.525, 1.447, 1.425, 0.248, 1.046, 0.472, 0.87], shift: { blip: 0.1, clack: 2, thud: 0.6 },
    tone: {
      pull: [
        [12.1, -4.3, 3, -0.8, -3.4, -6.2, -2.3, -12.4],
        [13, 1, -3.1, 6, -5.5, -3.3, 1.8, -9.8],
        [15.2, -8.2, -0.6, -3.2, -0.9, 4.1, 5, -5.3],
      ],
      coast: [
        [11.3, 0.1, -2.8, -7.1, -8.5, -7.7, -2.2, -7.8],
        [11.5, -0.8, 1, -5.6, -2.5, -6.2, 2.1, -5.1],
        [9, -6.4, 4.1, -10, -8.2, -2.5, 6.1, -0.7],
      ],
    },
  },
};
for (const set of Object.values(VOICES)) for (const [i, v] of set.entries()) if (RACE[v.id]) set[i] = tuned(v, RACE[v.id]);

export const ROUNDS = { 1: ORIGINALS, 2: roundTwo, 3: VOICES };
// Race selections. Use stable profile IDs so reordering the lab or
// adding a round won't change the sound of an existing car.
export const PICKS = {
  formA: 'sf21-onboard',
  formB: 'fb-punch',
  proto1: 'lmc55r',
  proto2: 'gk428-onboard',
  falke: 'boxer-crown',
  marlow: 'long-beat',
  volante: 'split-lift',
  ashford: 'vanguard-bank',
  mercedes: 'm159-onboard',
};

export const CLOSED = { proto1: true, proto2: true, falke: true, marlow: true, volante: true, ashford: true, mercedes: true };
const available = Object.fromEntries(Object.keys(VOICES).map(car =>
  [car, Object.values(ROUNDS).flatMap(set => set[car])]));
available.formA.push(sweep);
export const PICK_KEY = 'apex-engine-picks-v2';
export function readPicks() {
  try {
    const picks = JSON.parse(localStorage.getItem(PICK_KEY));
    if (picks?.hybrid && !picks.proto1) picks.proto1 = picks.hybrid;
    // picks saved under the cars' and engines' earlier ids
    const cars = { f1: 'formA', f2: 'formB', lmp1: 'proto1', lmp2: 'proto2', porsche: 'falke', mclaren: 'marlow', ferrari: 'volante', aston: 'ashford' };
    const voice = (v) => String(v).replace(/^rb(?=\d)/, 'wk').replace(/^amr(?=\d)/, 'cu').replace(/^am-/, 'cu-').replace(/^meca-/, 'fb-').replace(/^vantage(?=$|-)/, 'vanguard');
    if (picks) for (const [old, now] of Object.entries(cars)) if (picks[old] && !picks[now]) picks[now] = voice(picks[old]);
    return Object.fromEntries(Object.keys(available).filter(car => available[car].some(v => v.id === picks?.[car]))
      .map(car => [car, picks[car]]));
  } catch { return {}; }
}
export function voiceFor(car, picks = readPicks()) {
  if (!Object.hasOwn(available, car)) car = 'formA';
  return available[car].find(v => v.id === picks[car]) || available[car].find(v => v.id === PICKS[car]);
}
