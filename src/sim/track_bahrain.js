// Bahrain International Circuit (Sakhir, Bahrain) GP centerline projected into local east/north metres
// from bacinger/f1-circuits: https://github.com/bacinger/f1-circuits/blob/master/circuits/bh-2002.geojson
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
export const BAHRAIN_LENGTH = 5412;

export const BAHRAIN_PATH = [
  [0, 0], [9.44, 338.81], [18.38, 560.7], [22.6, 570.65],
  [31.44, 572.22], [40.98, 569.65], [48.11, 564.39], [93.91, 518],
  [106.37, 513.31], [120.03, 514.31], [199.68, 540.14], [218.76, 542.26],
  [236.04, 541.14], [758.54, 439.98], [776.42, 434.72], [785.97, 424.78],
  [788.28, 412.03], [786.47, 399.96], [780.54, 386.32], [769.29, 372.57],
  [756.23, 361.51], [738.36, 347.76], [675.38, 300.92], [624.75, 248.27],
  [612.3, 236.09], [602.26, 218.76], [579.66, 167.56], [571.92, 156.5],
  [559.97, 148.67], [548.12, 142.3], [529.13, 140.18], [471.98, 149.68],
  [456.51, 149.12], [440.54, 145.99], [427.38, 139.17], [411.41, 124.41],
  [295.4, -22.58], [284.15, -32.64], [268.08, -35.21], [258.04, -27.39],
  [254.42, -11.51], [255.02, 12.63], [282.95, 179.19], [299.02, 283.48],
  [301.43, 304.05], [298.42, 323.05], [294.3, 337.25], [285.96, 351.45],
  [238.35, 392.58], [231.82, 395.71], [224.69, 393.7], [220.57, 386.32],
  [203.3, 257.66], [198.58, 171.81], [190.24, 17.44], [184.31, -143.86],
  [178.29, -290.86], [180.7, -315], [190.24, -329.31], [205.1, -337.14],
  [225.9, -341.39], [247.29, -339.82], [274.01, -334.57], [301.43, -321.38],
  [324.53, -305.06], [347.13, -281.92], [360.89, -259.23], [386.4, -192.83],
  [400.67, -164.88], [414.33, -148.56], [432.21, -133.8], [453.6, -120.61],
  [483.33, -113.24], [515.97, -112.68], [539.18, -118.04], [570.11, -132.8],
  [651.57, -173.26], [668.25, -185.45], [682.51, -199.64], [689.64, -212.84],
  [698.48, -227.59], [698.48, -240.78], [691.35, -254.42], [677.09, -268.17],
  [657.5, -282.92], [40.38, -628.56], [29.13, -634.37], [11.25, -634.93],
  [3.52, -627.55], [-23.8, -569.54], [-26.22, -546.4], [-25.61, -502.69],
  [-17.88, -262.91],
];

// Undulating Sakhir desert elevation profile [metres along 5412 m lap, metres relative to S/F].
// Total vertical range ~18 m: subtle dip into Turn 1 braking, steady uphill climb along the
// Turn 3->4 DRS straight to the Turn 4 ridge (+15.4 m), flowing descent through the T5–T7 esses
// into Turn 8 (+2.6 m), climb up to Turn 9 (+13.2 m), signature downhill braking drop into
// Turn 10 (+4.4 m), long gradual ascent through Turn 11 to the Turn 12 desert crest (+16.8 m),
// then sweeping back downhill through Turn 13 and Turn 14–15 onto the Start/Finish straight.
export const BAHRAIN_ELEV = [
  [0, 0.0],       // Start / Finish straight
  [260, -0.6],    // Main straight approaching Turn 1
  [470, -1.6],    // Slight dip in Turn 1 braking zone (lowest point on circuit)
  [570, -1.0],    // Turn 1 Michael Schumacher apex
  [668, 1.4],     // Turn 2 sweeping left climb begins
  [774, 3.8],     // Turn 3 kink onto first DRS straight
  [1020, 9.6],    // Mid uphill DRS straight toward Turn 4
  [1260, 14.4],   // Approaching Turn 4 braking crest
  [1366, 15.4],   // Turn 4 summit apex
  [1495, 13.8],   // Turn 4 downhill exit
  [1634, 11.4],   // Turn 5 fast left
  [1735, 9.0],    // Turn 6 fast right
  [1862, 6.2],    // Turn 7 fast left dropping toward T8
  [2020, 3.4],    // Turn 8 braking approach
  [2112, 2.6],    // Turn 8 hairpin trough
  [2260, 6.4],    // Climbing out of Turn 8
  [2420, 12.2],   // Approaching Turn 9 crest
  [2498, 13.4],   // Turn 9 high crest entry
  [2548, 8.6],    // Steep downhill braking drop toward Turn 10
  [2576, 4.4],    // Turn 10 downhill left hairpin
  [2740, 5.8],    // Exit onto T10->T11 back DRS straight
  [3050, 8.4],    // Mid back straight gradual rise
  [3298, 11.2],   // Turn 11 sweeping left uphill
  [3480, 14.0],   // Climbing out of Turn 11
  [3678, 16.8],   // Turn 12 high-speed right crest (highest point, ~18.4 m above T1)
  [3840, 14.8],   // Approaching Turn 13
  [3968, 12.2],   // Turn 13 medium right
  [4240, 8.6],    // Long back straight descending toward Turn 14
  [4560, 3.8],    // Braking zone into Turn 14
  [4770, 1.2],    // Turn 14 apex
  [4842, 0.6],    // Turn 15 kink onto Start/Finish straight
  [5140, 0.0],    // Settling flat along main straight
].map(([m, h]) => [m / BAHRAIN_LENGTH, h]);

// Cross-slope / banking keyframes [lapFraction, degrees].
// Positive = left edge higher (banks into right turns); negative = right edge higher (banks into left turns).
export const BAHRAIN_CAMBER = [
  [0, 0],
  [510, 0],
  [570, 1.6],     // T1 positive apex banking
  [620, -1.0],    // T1 exit transition into T2
  [672, -1.6],    // T2 sweeping left
  [740, 0],
  [1310, 0],
  [1366, 1.8],    // T4 positive apex banking
  [1435, -1.4],   // T4 off-camber exit (wide track-limits trap)
  [1510, 0],
  [1634, -1.6],   // T5 fast left
  [1735, 1.8],    // T6 fast right
  [1862, -1.6],   // T7 fast left
  [1960, 0],
  [2065, 0],
  [2112, 1.5],    // T8 right hairpin
  [2180, 0],
  [2440, 0],
  [2500, 1.1],    // T9 crest starts leaning off-camber into the drop
  [2572, 2.5],    // T10 notorious downhill OFF-CAMBER left hairpin (left edge higher -> pushes car wide!)
  [2640, 0],
  [3230, 0],
  [3310, -2.2],   // T11 fast sweeping left positive banking
  [3450, -1.2],
  [3550, 0],
  [3678, 2.3],    // T12 high-speed right positive banking over crest
  [3800, 0],
  [3910, 0],
  [3968, 1.7],    // T13 right positive banking
  [4035, -1.2],   // T13 exit slight off-camber
  [4120, 0],
  [4710, 0],
  [4770, 1.6],    // T14 right apex banking
  [4850, 0.8],    // T15 launch onto main straight
  [4950, 0],
].map(([m, deg]) => [m / BAHRAIN_LENGTH, deg]);

// Hand-authored multi-type kerbs around all 15 corners of Bahrain International Circuit:
// [side (+1 left, -1 right), startM, endM, type]
//   1: Standard Bahrain Red/White sawtooth FIA kerb
//   2: Tall double-stepped high-load kerb + dark green verge strip
//   3: Aggressive apex/exit kerb + 3D raised yellow/amber anti-cut sausage kerb
//   4: Wide fluted exit kerb + dark green astroturf strip
//   5: Low-profile flush entry turn-in kerb
export const BAHRAIN_KERBS = [
  // T1 Michael Schumacher Turn (heavy braking right hairpin)
  [1, 470, 545, 5],       // Left braking turn-in kerb
  [-1, 542, 602, 3],      // Right tight hairpin apex + anti-cut yellow sausage
  [1, 588, 646, 4],       // Left exit kerb transitioning to T2

  // T2 & T3 (fast left-right launch onto DRS straight #1)
  [1, 648, 706, 2],       // T2 left stepped apex kerb
  [-1, 695, 755, 4],      // T2 right exit kerb
  [-1, 756, 820, 5],      // T3 right inside flush kink kerb
  [1, 800, 865, 4],       // T3 left exit kerb

  // T4 (uphill sweeping right overtaking zone)
  [1, 1280, 1338, 5],     // Left uphill braking entry kerb
  [-1, 1338, 1412, 1],    // Right sawtooth apex kerb
  [1, 1396, 1485, 3],     // Left wide exit kerb + anti-cut sausage (track-limits deterrent!)

  // T5, T6, T7 (high-speed desert S-curves)
  [1, 1595, 1668, 2],     // T5 left high-load apex kerb
  [-1, 1692, 1780, 2],    // T6 right high-load apex kerb
  [1, 1825, 1905, 2],     // T7 left high-load apex kerb
  [-1, 1890, 1965, 4],    // T7 right exit kerb

  // T8 (tight right hairpin)
  [1, 2045, 2092, 5],     // Left braking turn-in kerb
  [-1, 2092, 2145, 3],    // Right tight apex + anti-cut sausage
  [1, 2135, 2210, 4],     // Left exit kerb

  // T9 & T10 (notorious downhill off-camber double-left)
  [1, 2460, 2535, 5],     // T9 inside left flush entry kerb
  [1, 2552, 2608, 3],     // T10 tight downhill left apex + anti-cut yellow sausage
  [-1, 2595, 2678, 4],    // T10 wide right exit kerb onto back DRS straight

  // T11 (long fast uphill sweeping left)
  [-1, 3230, 3278, 5],    // Right braking entry kerb
  [1, 3278, 3385, 2],     // Left tall stepped apex kerb
  [-1, 3360, 3475, 4],    // Right wide exit kerb + astroturf

  // T12 (high-speed sweeping right over crest)
  [-1, 3600, 3755, 2],    // Right high-load stepped apex kerb
  [1, 3730, 3835, 4],     // Left wide exit kerb + astroturf

  // T13 (medium-speed right onto back straight to T14)
  [1, 3895, 3942, 5],     // Left entry turn-in kerb
  [-1, 3942, 4010, 1],    // Right apex kerb
  [1, 3995, 4080, 3],     // Left exit kerb + yellow sausage

  // T14 & T15 (final heavy braking right-hander onto main straight)
  [1, 4695, 4748, 5],     // Left braking entry kerb
  [-1, 4748, 4802, 3],    // T14 right apex + anti-cut yellow sausage
  [-1, 4815, 4880, 1],    // T15 inside right kerb
  [1, 4825, 4935, 4],     // Wide exit kerb onto main straight
];

// Authentic Bahrain wide red-and-white striped paved escape runoff & desert sand/gravel traps:
// [side (+1 left, -1 right), startM, endM, style, wallDist]
//   style 2: Bahrain Red/White striped high-friction tarmac + desert sand/gravel trap behind
//   style 3: Vast Bahrain Red/White striped paved escape runoff all the way to the barrier
export const BAHRAIN_RUNOFF = [
  // T1 Michael Schumacher Turn: huge signature Bahrain striped paved escape runoff
  [1, 495, 655, 3, 36],
  // T2–T3 outside: striped tarmac + sand trap
  [-1, 650, 790, 2, 28],
  // T4 uphill right: expansive red-and-white striped escape runoff
  [1, 1300, 1510, 3, 36],
  // T5–T7 high-speed S-curves: alternating striped tarmac + desert gravel
  [-1, 1590, 1690, 2, 26],
  [1, 1695, 1815, 2, 26],
  [-1, 1825, 1965, 2, 28],
  // T8 hairpin: huge paved striped escape runoff
  [1, 2050, 2220, 3, 34],
  // T9–T10 notorious downhill left hairpin: vast striped runoff on the outside right
  [-1, 2470, 2690, 3, 36],
  // T11 sweeping left: striped tarmac + sand/gravel trap on outside right
  [-1, 3260, 3495, 2, 32],
  // T12 high-speed crest right: wide striped paved runoff on outside left
  [1, 3600, 3855, 3, 32],
  // T13 right: striped tarmac + sand trap on outside left
  [1, 3915, 4095, 2, 30],
  // T14–T15 final complex: wide paved striped escape runoff on outside left
  [1, 4710, 4945, 3, 34],
];

// Authentic Bahrain International Circuit pit lane (right / infield side of the 1,090 m main straight):
//   - Pit entry peels off to the right shortly after Turn 15 exit (r = -445 m)
//   - 390 m speed-limit zone (80 km/h) passing the 10 team garages opposite the Main Grandstand
//   - Pit exit rejoins cleanly along the right side of the main straight (r = +285 m), well before Turn 1
export const BAHRAIN_PIT = {
  side: -1,
  e0: -445,
  e1: -330,
  nose0: -315,
  lim0: -275,
  lim1: 115,
  nose1: 138,
  x0: 158,
  x1: 285,
  boxes: [-215, -184, -153, -122, -91, -60, -29, 2, 33, 64],
};
