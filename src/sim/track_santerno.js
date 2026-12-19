// Millrace Steps (the Santerno river circuit). East, north in metres from the control line.
// Reprojected and refit against the painted boundaries in World Imagery.
// Extra knots ease the fast sweeps. Scale includes the loss at the chicanes
// in trackgen's 100 smoothing passes. Source for the initial line:
// https://github.com/bacinger/f1-circuits/blob/master/circuits/it-1953.geojson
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
import { shapeRoad, finishRoad } from './santerno_surface.js';

const path = [
  [0, 0], [-11.99, 0.31], [-23.95, 0.91], [-35.89, 1.89], [-47.78, 3.3],
  [-59.62, 5.1], [-71.43, 7.21], [-83.2, 9.51], [-94.96, 11.94], [-106.7, 14.43],
  [-118.43, 16.96], [-130.17, 19.5], [-141.9, 22.05], [-153.63, 24.6], [-165.36, 27.15],
  [-177.09, 29.71], [-188.82, 32.25], [-200.55, 34.79], [-212.29, 37.28], [-224.05, 39.68],
  [-235.83, 41.95], [-247.65, 44.03], [-259.5, 45.9], [-271.38, 47.56], [-283.29, 48.99],
  [-295.22, 50.19], [-307.17, 51.13], [-319.15, 51.8], [-331.13, 52.2], [-343.12, 52.34],
  [-355.11, 52.22], [-367.1, 51.85], [-379.08, 51.26], [-391.06, 50.5], [-403.03, 49.62],
  [-414.99, 48.64], [-426.95, 47.61], [-438.91, 46.56], [-450.87, 45.5], [-462.82, 44.44],
  [-474.78, 43.38], [-486.74, 42.3], [-498.69, 41.2], [-510.64, 40.05], [-522.58, 38.82],
  [-534.51, 37.49], [-546.42, 36.03], [-558.3, 34.4], [-570.16, 32.57], [-581.97, 30.51],
  [-593.75, 28.23], [-605.49, 25.76], [-617.19, 23.1], [-671.41, 9.66], [-681.7, 4.95],
  [-689.42, -3.63], [-692.85, -12.2], [-700.13, -46.5], [-704.85, -56.79], [-713.42, -64.51],
  [-728.86, -71.37], [-802.6, -107.38], [-815.46, -115.1], [-826.61, -126.25], [-834.76, -140.82],
  [-983.53, -510.39], [-986.96, -523.25], [-986.96, -536.97], [-984.38, -548.98], [-971.52, -596.14],
  [-969.81, -608.14], [-972.81, -620.15], [-980.1, -629.58], [-1160.17, -781.35], [-1167.88, -790.79],
  [-1172.17, -801.08], [-1172.69, -812.22], [-1169.17, -822.51], [-1163.6, -831.52], [-1155.02, -838.38],
  [-1143.87, -842.23], [-1131.87, -842.23], [-1085.09, -836.23], [-1073.19, -834.71], [-1061.28, -833.18],
  [-1049.37, -831.65], [-1037.46, -830.12], [-1025.56, -828.6], [-1013.65, -827.07], [-1001.74, -825.54],
  [-989.84, -824.01], [-977.93, -822.49], [-966.02, -820.96], [-954.12, -819.43], [-942.21, -817.9],
  [-930.3, -816.38], [-918.39, -814.85], [-906.49, -813.32], [-894.58, -811.79], [-882.67, -810.27],
  [-870.77, -808.75], [-858.85, -807.26], [-846.93, -805.86], [-835.0, -804.62], [-823.04, -803.61],
  [-811.07, -802.88], [-799.09, -802.48], [-787.1, -802.46], [-775.12, -802.82], [-763.16, -803.57],
  [-751.22, -804.7], [-739.32, -806.17], [-727.46, -807.97], [-715.64, -809.99], [-703.83, -812.14],
  [-692.02, -814.33], [-680.23, -816.55], [-668.43, -818.77], [-656.63, -820.99], [-598.52, -831.94],
  [-583.95, -832.8], [-569.37, -829.8], [-554.79, -822.94], [-541.07, -809.65], [-529.07, -789.07],
  [-511.33, -745.37], [-507.04, -734.17], [-503.08, -722.85], [-499.57, -711.4], [-496.67, -699.78],
  [-494.49, -688.02], [-493.07, -676.15], [-496.06, -625.29], [-532.5, -458.94], [-532.93, -446.51],
  [-529.07, -434.94], [-480.19, -357.76], [-473.33, -351.76], [-463.9, -349.62], [-455.33, -351.33],
  [-415.02, -368.48], [-400.45, -371.91], [-363.58, -371.91], [27.43, -368.91], [34.29, -371.48],
  [37.72, -377.48], [43.29, -393.78], [48.01, -398.92], [54.87, -399.78], [98.53, -381.88],
  [109.64, -377.39], [120.75, -372.86], [131.86, -368.32], [142.98, -363.78], [154.09, -359.24],
  [165.2, -354.7], [176.31, -350.15], [187.41, -345.58], [198.49, -340.96], [209.52, -336.23],
  [220.47, -331.33], [231.3, -326.2], [242.0, -320.79], [252.53, -315.07], [262.88, -309.02],
  [273.04, -302.67], [283.04, -296.05], [292.89, -289.21], [302.59, -282.16], [312.11, -274.87],
  [321.45, -267.35], [330.58, -259.59], [339.53, -251.6], [348.31, -243.43], [356.98, -235.13],
  [365.58, -226.76], [374.15, -218.35], [382.7, -209.93], [391.24, -201.49], [399.77, -193.04],
  [408.29, -184.59], [416.82, -176.14], [425.34, -167.68], [433.86, -159.22], [442.38, -150.77],
  [450.9, -142.31], [459.42, -133.86], [467.96, -125.42], [476.54, -117.04], [485.25, -108.81],
  [494.2, -100.89], [503.52, -93.45], [513.28, -86.62], [523.46, -80.41], [533.98, -74.73],
  [544.73, -69.45], [555.62, -64.43], [566.58, -59.54], [577.57, -54.72], [588.57, -49.92],
  [599.58, -45.12], [610.58, -40.32], [659.39, -19.06], [668.82, -12.2], [675.25, -2.77],
  [676.53, 6.66], [673.96, 16.95], [642.24, 86.41], [635.38, 97.55], [625.94, 106.99],
  [615.65, 111.7], [601.93, 112.99], [589.07, 109.13], [545.08, 92.12], [533.88, 87.82],
  [522.68, 83.5], [511.48, 79.18], [500.28, 74.86], [489.08, 70.54], [477.88, 66.22],
  [466.68, 61.89], [455.48, 57.57], [444.28, 53.25], [433.08, 48.93], [421.88, 44.61],
  [410.68, 40.29], [399.48, 35.97], [388.27, 31.68], [377.04, 27.42], [365.79, 23.25],
  [354.5, 19.19], [343.15, 15.33], [331.72, 11.75], [320.19, 8.55], [308.55, 5.83],
  [296.8, 3.67], [284.97, 2.08], [273.06, 1.02], [261.1, 0.38], [249.12, 0.05],
  [237.12, -0.11], [225.12, -0.17], [213.11, -0.19], [201.12, -0.2], [189.15, -0.2],
  [132.04, -0.2],
];

// Stations measured along the smoothed line. Operator's Tracciato Auto map
// gives heights ASL (its T18/19 are FIA T17/18). Intermediate knots control
// the sight lines at Piratella, the compression at Acque and both crests.
const elev = [
  [0, 40.8], [100, 40.83], [215, 41.23], [320, 41.69], [480, 41.83],
  [696, 41.95], [758, 41.95], [894, 42.65], [1110, 43.23], [1328, 43.91],
  [1420, 44.52], [1555, 46.3], [1650, 48.9], [1710, 51.18], [1800, 57.1],
  [1910, 63.8], [2010, 67.75], [2108, 69.86], [2220, 71.4], [2325, 71.8],
  [2410, 69.75], [2496, 66.52], [2560, 63.08], [2640, 56.35],
  [2700, 51.94], [2740, 50.71], [2802, 50.39], [2852, 50.94], [2892, 53.54],
  [2922, 56.45], [2970, 60.68], [3040, 65.91], [3140, 67.9], [3260, 68.74],
  [3358, 69.61], [3390, 69.73], [3480, 68.96], [3605, 65.73], [3650, 64.73],
  [3795, 61.48], [3950, 53.4], [4050, 46.1], [4144, 41.03], [4270, 38.89],
  [4380, 38.29], [4515, 38.48], [4608, 39.66], [4690, 40.72], [4790, 40.8],
].map(([m, h]) => [m / 4909, h - 40.8]);

// Estimated crossfall in degrees. Positive lifts the left edge. Keep the
// pit apron level, unwind the bank over the crowns, load up the two bowls.
const camber = [
  [0, 0], [220, 0], [375, 0], [476, -0.65], [635, -0.48], [695, -1.56],
  [728, 0], [759, 1.45], [802, 0.32], [892, -1.72], [966, -0.8], [1195, -0.51],
  [1328, -1.5], [1374, 0.14], [1420, 1.76], [1490, 0.26], [1582, -0.43],
  [1662, -1.55], [1708, -3.15], [1752, -2.45], [1830, -0.62], [1980, 0.35],
  [2105, 1.31], [2215, 0.24], [2300, -0.47], [2340, -1.86], [2410, -1.36],
  [2500, -0.29], [2565, 0.46], [2660, 0.74], [2738, 2.58], [2785, 1.88],
  [2850, 2.31], [2890, 0.38], [2925, -1.32], [2980, -0.5], [3200, -0.46],
  [3315, 0.44], [3356, 1.29], [3375, 0], [3392, -1.25], [3455, -0.59],
  [3610, -1.25], [3745, -0.88], [3850, -0.2], [3953, 1.02], [4020, 0.56],
  [4100, -0.9], [4144, -2.32], [4205, -1.12], [4269, -2.07], [4345, -0.51],
  [4390, 0], [4580, 0], [4770, 0],
].map(([m, degrees]) => [m / 4909, degrees]);

// Longitudinal tricolore bands at entry/apex, castellated green & white
// second rows at track-out, yellow anti-cuts at Piratella and upper chicane.
const L = 1, R = -1;
const kerbZones = [
  [L, 254, 408, 2], // Tamburello approach
  [R, 568, 674, 5], [L, 678, 724, 7], [R, 734, 790, 7],
  [L, 776, 836, 5], [L, 856, 922, 2], [R, 916, 1018, 6],
  [R, 1212, 1308, 5], [L, 1304, 1356, 1], [R, 1396, 1444, 2], // Turn 5
  [L, 1436, 1534, 4], [L, 1666, 1756, 1], [R, 1746, 1838, 6], // Tosa
  [L, 1946, 2072, 1], [L, 2302, 2372, 3], [R, 2358, 2476, 4], // Piratella
  [L, 2496, 2564, 5], [L, 2628, 2718, 5], [R, 2714, 2764, 1],
  [L, 2760, 2838, 4], [R, 2830, 2878, 2], [L, 2844, 2928, 4],
  [R, 2920, 3004, 5], [L, 3252, 3340, 5], [R, 3344, 3370, 3],
  [L, 3376, 3406, 3], [R, 3400, 3518, 4], [L, 3800, 3940, 5],
  [R, 3992, 4126, 5], [L, 4120, 4174, 2], [R, 4174, 4240, 4],
  [L, 4240, 4304, 1], [R, 4296, 4356, 4], [L, 4424, 4540, 5],
];

// Each row gives the start, full commitment, taper and end in lap metres.
// Leave the opening chicanes alone for LMP2 and GT3 to keep the field
// settled into Tosa. All classes revert before the second Rivazza.
const chicanes = { formA: .09, formB: .09, proto1: .08 };
const attack = { ...chicanes, proto2: .08, gtc: .05 };
const corners = [
  [625, 660, 700, 780, chicanes], // Tamburello, after DRS closes
  [1290, 1310, 1325, 1350, { formA: .08, formB: .08, proto1: .08 }], // Villeneuve left
  [1360, 1390, 1415, 1450, chicanes], // and right
  // LMP2 and GT3 lose more on the downhill exit than they gain at the crest.
  [2260, 2295, 2340, 2370, { formA: .08, formB: .04, proto1: .04 }], // Piratella
  [2690, 2715, 2740, 2760, attack], // Acque Minerali
  [2800, 2825, 2850, 2875, { ...attack, gtc: .04 }], // Ease GT3s out of the second right
  [4070, 4105, 4140, 4170, attack], // Rivazza 1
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

export const santerno = {
  id: 'santerno', name: 'Millrace Steps', country: 'Emilia-Romagna, Italy',
  blurb: 'Thread the opening chicane between the trees, climb from the hairpin to a blind crest and plunge into the downhill double right. Watch the yellow kerbs at the top chicane.',
  path, smooth: 100, width: 14, lineMargin: 1.35, wallCurvCap: true,
  trialRollBack: 870, // braking for the two Rivazza lefts
  elev, elevSmooth: 62, camber, kerbZones, shapeRoad, finishRoad,
  pitSpec: {
    side: R, e0: -512, e1: -366, nose0: -378, lim0: -286, lim1: 202,
    laneD: 15.4, nose1: 344, x0: 352, x1: 462,
    releaseAtLimit: true, followApron: true, customWalls: true,
    boxes: Array.from({ length: 10 }, (_, i) => -212 + i * 26),
  },
  // FIA 2024: 115 m before T7, 190 m before T14. Single DRS across the line.
  sectorMetres: [1585, 3170],
  aiCornerPace,
  drsMetres: { detect: 3760, start: 4645, end: 613 },
  scenery: 'santerno', stands: [], time: 'day',
};
