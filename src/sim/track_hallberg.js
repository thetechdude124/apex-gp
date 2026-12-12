import { slim, wide, low, kerbContactHeight, antiCutHeight } from './kerbs.js';

export const hallberg = {
  id: 'hallberg',
  name: 'Hallberg Waldring',
  country: 'Central-European forest',
  blurb: 'Use DRS down the long forest straight, brake hard for the hairpin, then carry speed through the fast bends into a tight final sector.',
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
    [-292.302495, 1147.434165, 24],
    [-234.183133, 682.479272, 90],
    [-394.86832980505136, 481.62277660168377, 85],
    [-344.86832980505136, 211.6227766016838, 94],
    [-150, 425, 80],
    [80, 300, 39],
    [-190, 136.8, 36],
  ],
  elevMetres: [
    [0, 0], [425, -4], [850, 6], [1359, 20], [1784, 30], [2124, 14],
    [2699, 4], [3274, -8], [-1106, -6], [-875, -2], [-720, -8], [-595, -6],
  ],
  sectorMetres: [1416, 2982],
  drsMetres: [
    { detect: -404, start: -224, end: 434 }, // pit straight
    { detect: 1660, start: 1908, end: 2580 }, // T6 exit through the kink to T8 braking
  ],
  scenery: 'waldring',
  time: 'overcast',
};

// Inside and outside strips are independent. Keep the fast changes of
// direction flush. Only the backs of selected slow apexes have anti-cuts.
const flat = 5, exit = 4, sausage = 3, stepped = 2, standard = 1;
const left = 1, right = -1;
hallberg.kerbColors = ['#b7212c', '#eeeae0'];
hallberg.antiCuts = [
  { turn: 5, side: left, start: 1740, end: 1758, profile: slim },
  { turn: 13, side: right, start: 4098, end: 4122, profile: wide },
  { turn: 14, side: left, start: 4368, end: 4386, profile: low },
];
hallberg.finishRoad = T => {
  T.antiCutHeight = antiCutHeight;
  T.contactHeight = kerbContactHeight;
};
hallberg.kerbZones = [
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
  ...hallberg.antiCuts.map(k => [k.side, k.start, k.end, sausage]),
];

hallberg.pitSpec = {
  side: left, e0: -462, entryEnd: -392, e1: -370, lim0: -366, nose0: -356,
  nose1: 82, lim1: 96, x0: 96, x1: 242,
  laneD: 16.25, boxD: 21.75, garageD: 25.75,
  releaseAtLimit: true, followApron: true,
};

hallberg.stands = [
  { m: -52, side: right, len: 278 }, { m: 576, side: right, len: 110 },
  { m: 1436, side: right, len: 92 }, { m: 2800, side: right, len: 102 },
  { m: 4110, side: left, len: 76 },
];
hallberg.armcoZones = [
  [left, 416, 960], [right, 716, 1370], [left, 1180, 1660],
  [left, 1820, 2674], [right, 1890, 2536],
  [left, 2934, 3170], [right, 3024, 3550], [left, 3402, 3800],
  [right, 3890, 4260], [left, 4280, 4400],
];
