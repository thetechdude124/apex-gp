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

export const VOICES = {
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

export const CLOSED = { porsche: true, mclaren: true, ferrari: true, aston: true };
export const PICKS = Object.fromEntries(Object.entries(VOICES).map(([car, list]) => [car, list[0].id]));
export const PICK_KEY = 'apex-engine-picks-v2';
export function readPicks() {
  try {
    const picks = JSON.parse(localStorage.getItem(PICK_KEY));
    return Object.fromEntries(Object.keys(VOICES).filter(car => VOICES[car].some(v => v.id === picks?.[car]))
      .map(car => [car, picks[car]]));
  } catch { return {}; }
}
export function voiceFor(car, picks = readPicks()) {
  const list = Object.hasOwn(VOICES, car) ? VOICES[car] : VOICES.f1;
  return list.find(v => v.id === picks[car]) || list[0];
}
