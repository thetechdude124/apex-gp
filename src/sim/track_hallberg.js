import { slim, wide, low, kerbContactHeight, antiCutHeight } from './kerbs.js';

export const hallberg = {
  id: 'hallberg',
  name: 'Hallberg Waldring',
  country: 'Central-European forest',
  blurb: 'Old-school and narrow. Big elevation, a downhill corkscrew, a slow hairpin and walls close to the road.',
  width: 12.5,
  startOffset: 340,
  wallBase: 14,
  runoff: 24,
  poly: [
    [0, 0, 60],
    [900, 0, 28],
    [980, 250, 130],
    [800, 520, 140],
    [950, 800, 55],
    [700, 1000, 26],
    [620, 900, 30],
    [300, 950, 250],
    [-150, 1100, 24],
    [-100, 700, 90],
    [-300, 450, 85],
    [-250, 180, 70],
  ],
  elev: [[0, 0], [0.1, -4], [0.2, 6], [0.32, 20], [0.42, 30], [0.5, 14], [0.6, 4], [0.72, -8], [0.86, -6]],
  scenery: 'forest',
  time: 'overcast',
};

// The comparison layouts share the first 100 m extension.
const { poly } = hallberg;
const dx = poly[8][0] - poly[7][0], dy = poly[8][1] - poly[7][1];
const scale = 100 / Math.hypot(dx, dy);
const shift = ([x, y, r]) => [x + dx * scale, y + dy * scale, r];
const throughT10 = [...poly.slice(0, 8), ...poly.slice(8, 11).map(shift)];
const [x11, y11] = shift(poly[11]);

function variant(letter, name, blurb, radius11, finish) {
  return {
    ...hallberg,
    id: 'hallberg-' + letter.toLowerCase(),
    name: `Hallberg ${letter} · ${name}`,
    blurb,
    // All three rejoin on the original tangent into the last turn at [0, 0].
    poly: [...throughT10, [x11, y11, radius11], ...finish],
    variantMetres: [3510, -420],
    // Keep the original crest and downhill run in place. Only the new
    // section undulates between the fast bends and the pit approach.
    elevMetres: [
      [0, 0], [425, -4], [850, 6], [1359, 20], [1784, 30], [2124, 14],
      [2649, 4], [3159, -8], [3753, -6], [-875, -2], [-720, -8], [-595, -6],
    ],
    sectorMetres: [1416, 2932],
    drsMetres: [
      { detect: -404, start: -224, end: 434 }, // Original pit straight
      { detect: 1660, start: 1908, end: 2530 }, // T6 exit, through the kink to T8 braking
    ],
  };
}

const infield = variant('C', 'Infield',
  'An extra 50 m of DRS before the hairpin. Carry speed through the forest, then brake twice on the run back to the pits.',
  94, [[-150, 425, 80], [80, 300, 39], [-190, 136.8, 36]]);

// Move T8 another 50 m along the straight. T9 is the intersection of the
// translated T8 exit and the original T10 approach. This keeps every turn's
// radius and angle, and leaves T1–7 and T10 through the finish in place.
infield.poly[8] = [-292.302495, 1147.434165, 24];
infield.poly[9] = [-234.183133, 682.479272, 90];
infield.drsMetres[1].end += 50;
infield.sectorMetres[1] += 50;
infield.variantMetres[0] = 3563;
infield.elevMetres = [
  ...infield.elevMetres.slice(0, 6), [2699, 4], [3274, -8], [-1106, -6],
  ...infield.elevMetres.slice(-3),
];

// Inside and outside strips are independent. Keep the fast changes of
// direction flush. Only the backs of selected slow apexes have anti-cuts.
const flat = 5, exit = 4, sausage = 3, stepped = 2, standard = 1;
const left = 1, right = -1;
infield.kerbColors = ['#b7212c', '#eeeae0'];
infield.antiCuts = [
  { turn: 5, side: left, start: 1740, end: 1758, profile: slim },
  { turn: 13, side: right, start: 4098, end: 4122, profile: wide },
  { turn: 14, side: left, start: 4368, end: 4386, profile: low },
];
infield.finishRoad = T => {
  T.antiCutHeight = antiCutHeight;
  T.contactHeight = kerbContactHeight;
};
infield.kerbZones = [
  [right, 434, 535, flat], [left, 548, 608, stepped], [right, 601, 704, exit],
  [left, 768, 906, flat], [right, 879, 997, exit],
  [right, 1060, 1224, flat], [left, 1192, 1316, exit],
  [right, 1324, 1390, flat], [left, 1404, 1482, standard], [right, 1470, 1556, exit],
  [right, 1600, 1712, flat], [left, 1718, 1782, standard],
  [right, 1838, 1894, standard], [left, 1880, 1984, exit],
  [right, 2146, 2230, flat], [left, 2228, 2294, flat],
  [right, 2640, 2756, flat], [left, 2766, 2836, stepped], [right, 2828, 2940, exit],
  [right, 3200, 3308, flat], [left, 3296, 3384, flat],
  [left, 3452, 3556, flat], [right, 3538, 3600, flat],
  [left, 3590, 3764, standard], [right, 3824, 3950, standard], [left, 3932, 4048, exit],
  [right, 4060, 4166, standard], [left, 4156, 4234, exit],
  [right, 4252, 4324, flat], [left, 4336, 4420, standard],
  [right, 4408, 4478, exit], [right, 4610, 4700, exit], // clear the left for pit entry
  ...infield.antiCuts.map(k => [k.side, k.start, k.end, sausage]),
];

infield.pitSpec = {
  side: left, e0: -462, entryEnd: -392, e1: -370, lim0: -366, nose0: -356,
  nose1: 82, lim1: 96, x0: 96, x1: 242,
  laneD: 16.25, boxD: 21.75, garageD: 25.75,
  releaseAtLimit: true, followApron: true,
};

infield.scenery = 'waldring';
infield.stands = [
  { m: -52, side: right, len: 278 }, { m: 576, side: right, len: 110 },
  { m: 1436, side: right, len: 92 }, { m: 2800, side: right, len: 102 },
  { m: 4110, side: left, len: 76 },
];
infield.armcoZones = [
  [left, 416, 960], [right, 716, 1370], [left, 1180, 1660],
  [left, 1820, 2674], [right, 1890, 2536],
  [left, 2934, 3170], [right, 3024, 3550], [left, 3402, 3800],
  [right, 3890, 4260], [left, 4280, 4400],
];

export const hallbergVariants = [
  variant('A', 'Chicane',
    'Brake hard after the fast esses. Clip the right-left chicane, then hold the long left over the crest.',
    30, [[-456, 220, 34], [-545, -70, 78], [-230, 165.6, 65]]),
  variant('B', 'West Loop',
    'A sweeping right leads to a second hairpin. Get on the power early for the fast run back through the forest.',
    86, [[-700, 300, 26], [-450, 40, 105], [-235, 169.2, 86]]),
  infield,
];
