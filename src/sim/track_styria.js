// 2024 Austrian GP. Local east, north metres from the game's grid line.
// Refit the mapped line against the 2022 basemap.at orthophoto, including
// the unchicaned climb, and scale after the 1 m smoothing pass.
// https://github.com/bacinger/f1-circuits/blob/master/circuits/at-1969.geojson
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
import { shapeRoad, finishRoad } from './styria_surface.js';

const path = [
  [0, 0], [-157.81, -42.27], [-288.63, -77.35], [-309.45, -81.51], [-327.37, -71.56],
  [-338.02, -53.1], [-350.1, -35.68], [-362.7, -18.63], [-375.14, -1.46], [-387.46, 15.81],
  [-399.69, 33.15], [-411.85, 50.52], [-423.98, 67.93], [-436.03, 85.38], [-447.96, 102.91],
  [-459.74, 120.55], [-471.35, 138.3], [-482.78, 156.17], [-494, 174.17], [-505.01, 192.3],
  [-515.77, 210.59], [-526.2, 229.05], [-536.24, 247.73], [-545.85, 266.64], [-555.07, 285.74],
  [-564, 304.99], [-572.7, 324.33], [-581.28, 343.73], [-589.83, 363.14], [-598.45, 382.52],
  [-607.23, 401.82], [-616.3, 421], [-625.87, 439.93], [-636.2, 458.46], [-647.44, 476.46],
  [-659.62, 493.83], [-672.71, 510.52], [-686.49, 526.66], [-700.76, 542.37], [-715.38, 557.75],
  [-730.25, 572.86], [-745.33, 587.78], [-760.51, 602.59], [-775.75, 617.36], [-790.95, 632.16],
  [-806.05, 647.05], [-820.98, 662.12], [-835.65, 677.43], [-843.01, 688.88], [-841.37, 697.87],
  [-833.2, 703.6], [-797.22, 709.32], [-764.13, 711.94], [-730.97, 713.18], [-697.78, 713.41],
  [-664.59, 712.91], [-631.43, 711.45], [-598.35, 708.64], [-565.48, 704.13], [-532.82, 698.19],
  [-500.28, 691.6], [-467.75, 684.96], [-435.21, 678.42], [-402.64, 672.07], [-370.02, 666],
  [-337.31, 660.31], [-304.51, 655.17], [-271.6, 650.91], [-238.57, 647.81], [-205.44, 645.69],
  [-172.26, 644.24], [-139.06, 643.12], [-105.89, 642.03], [-72.77, 640.64], [-58.87, 639],
  [-48.24, 634.1], [-40.07, 625.92], [-35.98, 615.29], [-36.79, 603.84], [-41.7, 592.4],
  [-61.32, 563.78], [-75.09, 547.68], [-90.32, 532.98], [-106.94, 519.78], [-124.85, 508.42],
  [-144.01, 499.48], [-164.15, 492.83], [-184.81, 487.74], [-205.76, 484.69], [-226.88, 484.67],
  [-248.02, 486.85], [-269.04, 489.81], [-289.96, 493.11], [-310.83, 496.55], [-331.7, 499.91],
  [-352.6, 503.14], [-373.51, 506.43], [-394.43, 510.02], [-415.41, 512.99], [-436.47, 511.11],
  [-456.09, 503.2], [-472.83, 490.23], [-485.38, 473.23], [-493.27, 453.53], [-495.99, 432.59],
  [-492.73, 411.67], [-484.51, 392.17], [-474.49, 373.48], [-463.88, 355.15], [-453.14, 336.91],
  [-442.74, 318.5], [-432.67, 299.9], [-422.37, 281.4], [-411.28, 263.3], [-398.28, 246.56],
  [-380.73, 234.73], [-360.4, 228.61], [-339.23, 227.89], [-318.54, 232.5], [-299.88, 242.48],
  [-284.35, 256.89], [-271.23, 273.54], [-258.06, 290.12], [-242.88, 304.9], [-225.74, 317.34],
  [-207.24, 327.71], [-187.88, 336.33], [-167.7, 342.76], [-146.89, 346.81], [-125.81, 348.76],
  [-104.63, 349.47], [-83.43, 349.89], [-62.24, 350.3], [-41.06, 350.71], [-19.88, 351.12],
  [1.29, 351.53], [22.46, 351.94], [43.62, 352.35], [64.78, 352.77], [85.94, 353.18],
  [107.09, 353.61], [128.25, 354.03], [149.41, 354.47], [170.57, 354.9], [191.73, 355.35],
  [212.9, 355.81], [234.07, 356.27], [255.25, 356.75], [276.44, 357.23], [297.63, 357.73],
  [320.52, 356.91], [338.51, 351.19], [356.5, 339.74], [369.58, 321.75], [378.58, 302.13],
  [417.83, 170.48], [420.28, 158.22], [418.64, 147.59], [412.92, 139.41], [398.2, 127.96],
  [376.94, 114.88], [349.96, 100.98], [321.34, 88.72], [285.36, 76.45], [242.85, 65],
  [120.2, 32.22],
];

// Crossfall in degrees. Positive slopes up to the driver's left. Drainage
// reverses under braking for Rauch and on the descent to the last left.
const camber = [
  [0, 0], [155, 0], [232, 0.55], [291, 0.9], [326, 1.8], [365, 0.7],
  [430, -0.35], [550, 0.45], [725, 0.95], [872, 0.45], [988, -0.9],
  [1070, -0.55], [1165, 0.6], [1230, 1.1], [1268, 2.15], [1304, 1.25],
  [1390, 0.55], [1570, 0.9], [1760, -0.55], [1930, -0.7], [2010, 0.3],
  [2050, 1.5], [2084, 2.45], [2160, 1.8], [2240, 1.15], [2340, 0.95],
  [2460, 0.3], [2530, -1.05], [2610, -2.35], [2680, -1.45], [2750, 0.5],
  [2815, 0.65], [2885, -1.8], [2940, -1.9], [3000, -0.2], [3075, 1.75],
  [3150, 1.25], [3260, 0.35], [3430, -0.5], [3560, -0.5], [3630, 1.25],
  [3670, 1.85], [3725, 0], [3790, 0], [3840, 0.85], [3870, 2.1],
  [3920, 1.55], [3990, 0.25], [4050, 0], [4140, 0], [4260, 0],
].map(([s, deg]) => [s / 4318, deg]);

// 1 raised inside, 2 stepped inside, 3 yellow deterrent, 4 broad exit,
// 5 low entry, 6 narrow chevron shoulder with the new strip of gravel.
const L = 1, R = -1;
const kerbZones = [
  [L, 174, 290, 5], [R, 296, 342, 1], [L, 336, 438, 3], // Turn 3
  [R, 784, 914, 5], [L, 938, 1030, 1], [R, 1030, 1108, 4],
  [L, 1106, 1242, 5], [R, 1246, 1294, 2], [L, 1284, 1400, 3], // Turn 3
  [L, 1918, 2040, 5], [R, 2040, 2116, 2], [L, 2112, 2398, 4],
  [R, 2228, 2340, 1],
  [R, 2416, 2536, 5], [L, 2546, 2674, 2], [R, 2660, 2796, 4],
  [R, 2802, 2866, 5], [L, 2860, 2980, 1], [R, 2968, 3020, 4],
  [R, 3024, 3146, 1], [L, 3122, 3250, 4],
  [L, 3460, 3616, 5], [R, 3628, 3704, 1], [L, 3696, 3814, 6], // Turn 9
  [L, 3820, 3844, 5], [R, 3844, 3902, 2], [L, 3892, 4020, 6],
];

// Smooth the change to the dry corner target over the first and last
// metres of each bend. All distances are measured from the grid.
function taper(s, start, end, rise, fall = rise) {
  const t = Math.max(0, Math.min(1, (s - start) / rise, (end - s) / fall));
  return t * t * (3 - 2 * t);
}

function aiCornerPace(s, classId) {
  if (s <= 2510 || s >= 3925) return 0;
  const junior = classId === 'formB', hyper = classId === 'proto1';
  const gt = classId === 'gtc', lmp2 = classId === 'proto2';
  // A small lift on the long T6 and T7 lefts reduces understeer and
  // lets the heavier cars get back to power sooner.
  if (s < 2660 && classId !== 'formA') return (gt ? -.05 : -.04) * taper(s, 2510, 2660, 25);
  if (s > 2825 && s < 2975) {
    if (gt || lmp2) return (gt ? -.03 : -.02) * taper(s, 2825, 2975, 25);
    return .05 * taper(s, 2825, 2905, 25);
  }
  if (s < 3720) { // T9
    const gain = gt || lmp2 ? .04 : junior || hyper ? .08 : .10;
    return gain * taper(s, 3595, 3720, 30);
  }
  // End T10 earlier for the two cars sensitive to carry onto the main straight.
  if (junior || hyper) return (junior ? .08 : .10) * taper(s, 3810, 3875, 25, 20);
  return (gt ? .08 : lmp2 ? .10 : .12) * taper(s, 3810, 3925, 30);
}

export const styria = {
  id: 'styria', name: 'Larch Lantern Ring', country: 'Styria, Austria',
  blurb: '4.318 km in the Styrian Alps. Climb to the blind uphill hairpin, plunge into Turn 4 and thread the narrow exits of the last two right-handers.',
  path, width: 13, lineMargin: 1.65, smooth: 200, wallCurvCap: true,
  trialRollBack: 760, // Turn 9 and the final right
  camber, kerbZones, shapeRoad, finishRoad, aiCornerPace,
  // 2024 FIA preview, p.2. Measure from our grid line. S1 is 170 m before
  // T3, S2 60 m before T7. Activation 102/100/106 m after T1/3/10.
  sectorMetres: [1098, 2846],
  drsMetres: [
    { detect: 3750, start: 3976, end: 232 },
    { detect: 162, start: 424, end: 1150 },
    { detect: 1228, start: 1368, end: 1948 },
  ],
  pitSpec: {
    side: R, e0: -612, entryEnd: -518, e1: -270, nose0: -259,
    lim0: -205, lim1: 155, nose1: 182, exitLaneD: 14.5, x0: 380, x1: 460,
    boxes: Array.from({ length: 10 }, (_, i) => -128 + 27 * i),
    // Independent Boxenstraße down the inside of the final turn. Trackgen
    // snaps the end points to the lane centres and resamples by arc length.
    bypassPts: [
      // Follow the last metres of Turn 9's inside kerb, then gradually
      // turn away from the track over the next 55 m.
      [372.6, 304.8], [376, 295.6], [378.7, 281], [380.3, 262],
      [380.1, 242.8], [379.5, 221.8], [378.9, 201], [378, 184],
      [375, 167], [368, 152], [357, 138], [341, 124], [320, 111],
      [296, 98], [275, 89], [257, 84],
    ],
  },
  armcoZones: [
    [R, 196, 953], [L, 492, 808], [L, 1040, 1222], [R, 1106, 1220],
    [R, 1312, 2012], [L, 1432, 1988], [R, 2132, 2500],
    [L, 2440, 2800], [L, 2852, 3004], [R, 3040, 3688], [L, 3340, 3606],
  ],
  stands: [], scenery: 'alpine', time: 'day',
};
