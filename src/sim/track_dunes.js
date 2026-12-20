// Dunes GP. Origin at the timing line, +y down the pit straight.
// Reprojected from https://github.com/bacinger/f1-circuits/blob/master/circuits/bh-2002.geojson
// Local metric projection, aligned the two ends of the straight, rounded the
// hairpin control polygons and scaled to 5,412 m after centreline smoothing.
/*
Copyright (c) 2019-2025 Tomislav Bacinger

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import { shapeRoad, finishRoad } from './dunes_surface.js';

const path = [
  [0, 0], [0, 338.61], [0, 560.47], [4.53, 568.33], [13.1, 571.35],
  [22.67, 569.03], [29.68, 565.4], [77.56, 521], [90.25, 516.84], [103.91, 518.41],
  [182.76, 547.51], [201.83, 550.42], [219.21, 550.03], [747.66, 470.85], [765.82, 466.34],
  [775.81, 456.81], [778.66, 444.19], [777.35, 432.06], [771.97, 418.21], [761.25, 404.01],
  [748.61, 392.42], [731.24, 377.95], [669.99, 328.56], [621.38, 273.9], [609.39, 261.21],
  [600.04, 243.49], [579.48, 191.45], [572.19, 180.08], [560.52, 171.77], [548.89, 164.92],
  [529.93, 162], [472.19, 169.11], [456.69, 167.9], [440.8, 164.11], [427.88, 156.75],
  [412.47, 141.36], [302.17, -10.22], [291.3, -20.73], [275.28, -23.96], [264.88, -16.58],
  [260.58, -0.88], [260.19, 23.25], [281.29, 190.67], [293.09, 295.45], [294.65, 316.09],
  [290.85, 334.93], [286.12, 348.93], [277.17, 362.75], [231.77, 398.43], [221.69, 402.06],
  [213.63, 399.44], [209.29, 388.96], [198.12, 265.68], [196.94, 179.79], [194.98, 25.34],
  [195.74, -135.92], [195.79, -282.9], [199.22, -306.91], [209.38, -320.79], [224.62, -327.98],
  [245.66, -331.35], [267.06, -328.89], [293.65, -322.54], [320.62, -308.23], [343.12, -290.98],
  [364.84, -266.93], [377.7, -243.71], [400.54, -176.36], [413.69, -147.87], [426.72, -131.01],
  [444.05, -115.53], [464.97, -101.47], [494.5, -92.87], [527.23, -90.95], [550.72, -95.34],
  [582.38, -108.78], [665.79, -145.77], [683.03, -157.24], [697.93, -170.81], [707.39, -183.4],
  [715.12, -198.04], [715.66, -211.21], [709.07, -225.11], [695.33, -239.44], [676.29, -254.98],
  [71.43, -625.76], [60.39, -632.02], [42.47, -633.32], [34.41, -626.29], [4.58, -569.52],
  [1.21, -546.51], [0, -502.86], [0, -263.19],
];

// Metres along the lap. Heights and crossfalls are modelled, not survey data.
// Keep the garage slab level. Crest on the climb to 4, dip at the hairpin,
// fall away under braking for 10, climb again through the long left at 11.
const keys = rows => rows.map(([m, value]) => [m / 5412, value]);
const elev = keys([
  [0, 2.2], [105, 2.2], [278, 1.3], [465, 0], [565, 0.45], [655, 1.4],
  [810, 3.8], [990, 8.3], [1230, 14.2], [1370, 15.6], [1490, 14.7],
  [1630, 11.8], [1735, 10.4], [1855, 8.1], [2020, 4.25], [2115, 3.8],
  [2250, 6.3], [2400, 11.9], [2460, 12.9], [2500, 11.4], [2540, 8.1],
  [2580, 5.2], [2655, 4.05], [2850, 3.4], [3060, 3.85], [3220, 5.15],
  [3300, 6.2], [3410, 9.8], [3580, 16.85], [3670, 18.1], [3770, 17.2],
  [3920, 13.55], [4000, 12.75], [4250, 11.6], [4510, 7], [4700, 3.35],
  [4780, 2.65], [4890, 2.2], [5050, 2.2], [5260, 2.2],
]);
const camber = keys([
  [0, 0], [265, 0], [410, 0.55], [535, 1.75], [576, 2.25], [617, 0],
  [663, -1.45], [713, 0.1], [785, 1.1], [900, 0.45], [1210, 0.45],
  [1310, 1.4], [1380, 2.25], [1460, 0.9], [1560, -0.8], [1630, -1.35],
  [1680, 0.4], [1730, 1.85], [1790, 0.1], [1860, -1.9], [1970, -0.35],
  [2060, 0.85], [2110, 2.35], [2180, 1.2], [2300, 0.4], [2450, -0.9],
  [2500, -0.5], [2540, 1.2], [2576, 2.05], [2630, 0.6], [2770, 0.3],
  [3050, 0.35], [3210, -0.65], [3300, -2.3], [3420, -1.6], [3560, -0.55],
  [3640, 1.55], [3690, 2.3], [3800, 1], [3950, 2], [4020, 1.25],
  [4250, 0.35], [4600, 0.4], [4730, 1.8], [4780, 2.4], [4850, 1.2],
  [4930, 0], [5040, 0], [5260, 0],
]);

// Left, right. Each row follows a corner complex from braking to track-out.
// 1 sawtooth, 2 double rise, 3 anti-cut, 4 ribbed exit, 5 flush approach.
const L = 1, R = -1;
const kerbZones = [
  [L, 390, 542, 5], [R, 544, 598, 1], [L, 602, 636, 4],
  [L, 638, 704, 2], [R, 702, 734, 4], [R, 736, 820, 1], [L, 798, 922, 4],
  [L, 1190, 1334, 5], [R, 1330, 1414, 2], [L, 1398, 1432, 4],
  [L, 1434, 1450, 3], [L, 1452, 1500, 4],
  [L, 1520, 1570, 1], [R, 1560, 1612, 5], [L, 1608, 1664, 3],
  [R, 1682, 1760, 2], [L, 1764, 1808, 4], [L, 1822, 1900, 1], [R, 1890, 1962, 4],
  [L, 1994, 2084, 5], [R, 2080, 2144, 2], [L, 2148, 2230, 4],
  [R, 2380, 2460, 5], [L, 2454, 2518, 1], [R, 2506, 2552, 5],
  [L, 2554, 2600, 1], [R, 2600, 2706, 4],
  [R, 3120, 3266, 5], [L, 3260, 3350, 2], [R, 3336, 3460, 4],
  [L, 3540, 3612, 5], [R, 3614, 3732, 1], [L, 3716, 3830, 4],
  [L, 3850, 3944, 5], [R, 3928, 4006, 2], [L, 4008, 4140, 4],
  [L, 4590, 4746, 5], [R, 4734, 4800, 2], [L, 4796, 4888, 4],
  [R, 4824, 4876, 1], [L, 4890, 4978, 5],
];

// Dry corner targets in lap metres. T7 and T12 feed short runs to the
// next braking point. Taper earlier for Grand Formula and Hypercar here.
const attack = { formA: .08, formB: .08, proto1: .06, proto2: .05 };
const corners = [
  [630, 645, 665, 690, { formA: .08, formB: .08, proto1: .08, proto2: .08, gtc: .08 }], // T2
  [1670, 1705, 1740, 1770, { ...attack, gtc: .03 }], // T6
  [1810, 1835, 1845, 1880, { formA: .08, proto1: .06 }], // T7
  [1810, 1835, 1860, 1890, { formB: .08, proto2: .05, gtc: .03 }],
  [3220, 3255, 3295, 3330, attack], // T11
  [3630, 3650, 3655, 3675, { formA: .06, proto1: .06 }], // T12
  [3630, 3655, 3670, 3700, { formB: .08, proto2: .05, gtc: .05 }],
  [3900, 3935, 3960, 4000, attack], // T13
];

function aiCornerPace(s, classId) {
  for (const [start, turn, apex, end, gain] of corners) {
    if (s <= start) break;
    if (s >= end || !gain[classId]) continue;
    const t = Math.min(1, (s - start) / (turn - start), (end - s) / (end - apex));
    return gain[classId] * t * t * (3 - 2 * t);
  }
  return 0;
}

export const dunes = {
  id: 'dunes', name: 'Saffron Shelf', country: 'Saffron Dunes',
  blurb: '5.412 km across the Saffron Dunes desert. Brake downhill through Turns 9 and 10, then climb back to the fast sweep over the crest at 12.',
  path, width: 14, lineMargin: 1.7, smooth: 190, wallCurvCap: true,
  trialRollBack: 760, // approach to T14 and T15
  elev, elevSmooth: 42, camber, kerbZones, shapeRoad, finishRoad,
  pitSpec: {
    side: R, e0: -478, e1: -350, nose0: -364, lim0: -314, lim1: 76,
    nose1: 116, x0: 128, x1: 294,
    boxes: Array.from({ length: 10 }, (_, i) => -245 + i * 30),
  },
  sectorMetres: [1480, 3810],
  aiCornerPace,
  drsMetres: [
    { detect: 4660, start: 5014, end: 454 },
    { detect: 518, start: 796, end: 1248 },
    { detect: 2564, start: 2624, end: 3184 },
  ],
  palms: [[110, 440], [950, 1140], [2730, 3120], [4950, 5300]],
  scenery: 'sakhir', stands: [], floodlit: true, time: 'night',
};
