import { kerbContactHeight } from './kerbs.js';

// Four identical quarter circles. Practise one turn and the other three
// need the same steering input, with a straight to settle the car each time.
const radius = 195, straight = 470, short = 155;
const x = straight + 2 * radius, y = short + 2 * radius;
const arcLength = Math.PI * radius / 2;
const halfLap = straight + short + 2 * arcLength;
const first = straight - 282; // room for the grid and pit entry after turn four
const second = first + arcLength + short;
const turns = [first, second, first + halfLap, second + halfLap];

export const meadow = {
  id: 'meadow',
  name: 'Meadow Loop',
  country: 'Driving school',
  blurb: 'Four gentle right turns, all the same. Follow the yellow signs and let the wheel straighten between turns.',
  poly: [[0, 0, radius], [x, 0, radius], [x, -y, radius], [0, -y, radius]],
  startOffset: arcLength + straight - first,
  turns, arcLength,
  width: 24,
  lineMargin: 8, // keep the guide and solo racing line well inside both edges
  trialRollBack: 250, // a straight run to the line, clear of the pit entrance
  practiceKmh: 150,
  // Keep the merge on the straight. Leave room for a car to pull out
  // alongside a neighbour that is still being serviced.
  pitScale: .75,
  pitSpec: {
    e0: -242, e1: -192, nose0: -201, lim0: -186,
    boxes: Array.from({ length: 10 }, (_, k) => -144 + 24 * k),
    lim1: 96, x0: 100, nose1: 110, x1: 171,
  },
  drsZones: 0,
  time: 'midday',
  scenery: 'meadow',
  stands: [{ m: -50, side: 1, len: 200 }, { m: first + arcLength / 2, side: 1, len: 100 }],
  // Flush kerbs mark the extent of each turn. Paved shoulders on both
  // sides let the driver steer back on without crossing grass or gravel.
  kerbColors: ['#ecac13', '#faf9f0'],
  kerbZones: turns.flatMap(m => [1, -1].map(side => [side, m, m + arcLength, 5])),
  runoffColors: ['#137667', '#258876'],
  runoffZones: [[1, 0, 2 * halfLap, 3, 40], [-1, 0, 2 * halfLap, 3, 30]],
  finishRoad(T) { T.contactHeight = kerbContactHeight; },
};
