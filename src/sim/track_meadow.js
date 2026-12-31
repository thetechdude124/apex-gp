import { kerbContactHeight } from './kerbs.js';

// Metres from the timing line on the smoothed centreline. The signs, kerbs
// and driving prompts share these limits. Only two turns need the brakes.
const turns = [
  { start: 213, end: 485 },
  { start: 1067, end: 1133, brakeAt: 972, targetKmh: 90 },
  { start: 1297, end: 1493 },
  { start: 1645, end: 1709, left: true, brakeAt: 1550, targetKmh: 100 },
  { start: 2039, end: 2289 },
  { start: 2353, end: 2617 },
];

export const meadow = {
  id: 'meadow',
  name: 'Meadow Loop',
  country: 'Driving school',
  blurb: 'Six turns. Brake for the tight right at 2 and the left at 4. Follow the yellow arrows through the sweeping bends.',
  poly: [
    [0, 0, 170], [840, 0, 175], [840, -806, 36],
    [532, -698, 160], [532, -392, 42], [0, -392, 160],
  ],
  startOffset: Math.PI * 170 / 2 + 282, // leave room for the grid after turn six
  turns,
  width: 24,
  lineMargin: 8, // keep the guide and solo racing line well inside both edges
  trialRollBack: 250, // a straight run to the line, clear of the pit entrance
  practiceKmh: 180,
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
  stands: [{ m: -50, side: 1, len: 200 }, { m: 349, side: 1, len: 100 }],
  // Flush kerbs mark the extent of each turn. Paved shoulders on both
  // sides let the driver steer back on without crossing grass or gravel.
  kerbColors: ['#ecac13', '#faf9f0'],
  kerbZones: turns.flatMap(({ start, end }) => [1, -1].map(side => [side, start, end, 5])),
  runoffColors: ['#137667', '#258876'],
  runoffZones: [[1, 0, 2902, 3, 40], [-1, 0, 2902, 3, 40]],
  finishRoad(T) {
    T.contactHeight = kerbContactHeight;
    // Ease the inside barrier around Turn 2's 35 m radius so it stays clear of the centre of curvature.
    for (let i = 0; i < T.N; i++) {
      const t = Math.max(0, 1 - Math.abs(i * T.ds - 1100) / 110);
      if (t > 0) T.wallR[i] = Math.min(T.wallR[i], 40 - 11.5 * t * t * (3 - 2 * t));
    }
  },
};
