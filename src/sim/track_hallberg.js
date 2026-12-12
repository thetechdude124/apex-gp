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

// Move T8 and the fast right-left together along the T7 exit tangent.
// This adds exactly 100 m of straight without changing either end's radius.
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

export const hallbergVariants = [
  variant('A', 'Chicane',
    'Brake hard after the fast esses. Clip the right-left chicane, then hold the long left over the crest.',
    30, [[-456, 220, 34], [-545, -70, 78], [-230, 165.6, 65]]),
  variant('B', 'West Loop',
    'A sweeping right leads to a second hairpin. Get on the power early for the fast run back through the forest.',
    86, [[-700, 300, 26], [-450, 40, 105], [-235, 169.2, 86]]),
  variant('C', 'Infield',
    'Carry speed through two medium bends, then brake twice for a tight right and a left onto the pit approach.',
    94, [[-150, 425, 80], [80, 300, 39], [-190, 136.8, 36]]),
];
