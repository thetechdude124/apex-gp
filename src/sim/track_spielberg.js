// Red Bull Ring (Spielberg, Styria, Austria) GP centerline projected into local east/north metres
// from bacinger/f1-circuits: https://github.com/bacinger/f1-circuits/blob/master/circuits/at-1969.geojson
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
export const SPIELBERG_LENGTH = 4318;

export const SPIELBERG_PATH = [
  [0, 0], [-87.04, -23.05], [-302.66, -81.55], [-317.52, -82.67],
  [-327.43, -73.72], [-344.12, -41.5], [-396.94, 29.65], [-454.26, 110.86],
  [-499.3, 182.57], [-540.38, 253.28], [-607.6, 399.38], [-626.13, 438.31],
  [-654.55, 484.18], [-698.3, 537.54], [-770.94, 610.26], [-838.16, 677.27],
  [-842.2, 686.22], [-841.74, 695.73], [-834.05, 700.42], [-816.44, 703.56],
  [-761.41, 709.93], [-706.38, 712.06], [-649.52, 711.5], [-595.41, 706.24],
  [-532.68, 696.17], [-341, 659.26], [-253.5, 647.73], [-64.48, 639.79],
  [-49.08, 634.53], [-39.63, 624.02], [-36.05, 612.38], [-36.97, 600.19],
  [-41.92, 588.66], [-60.82, 561.7], [-75.76, 543.8], [-103.27, 519.53],
  [-133.46, 503.2], [-170.04, 491.11], [-209.75, 484.74], [-251.21, 487.42],
  [-412.26, 513.26], [-433.91, 510.58], [-451.51, 504.31], [-466.83, 493.69],
  [-480.4, 479.48], [-488.93, 462.59], [-493.51, 444.13], [-494.35, 427.24],
  [-491.68, 408.78], [-486.72, 395.13], [-408.68, 259.09], [-395.57, 244.77],
  [-374.84, 231.68], [-350.9, 226.31], [-327.89, 228.44], [-303.57, 238.51],
  [-288.63, 250.59], [-273.32, 269.61], [-258.91, 288.07], [-243.51, 303.84],
  [-225.07, 316.48], [-203.42, 329.24], [-173.17, 340.31], [-141.61, 347.14],
  [108.3, 352.39], [300.52, 357.09], [320.8, 356.64], [340.62, 349.71],
  [356.93, 337.63], [369.96, 321.29], [379.87, 299.7], [419.12, 167.81],
  [421.41, 155.72], [419.12, 146.77], [414.62, 139.84], [399.3, 127.76],
  [379.03, 115.67], [352.81, 102.47], [323.09, 89.83], [287.87, 78.2],
];

// Surveyed Copernicus DEM elevation profile [metres along 4318 m lap, metres ASL].
// Spans ~65 m vertically from the pit straight (678 m ASL) up the steep ~10–12% climb
// past Turn 1 (Niki Lauda Kurve) and Turn 2 to the summit at Turn 3 (Remus Hairpin, 746 m ASL),
// plunging downhill into Turn 4 (Schlossgold), through the flowing Turn 6/7 valley (692 m),
// cresting before Turn 9 (Jochen Rindt, 708 m), and dropping through Turn 10 back to the line.
export const SPIELBERG_ELEV = [
  [0, 678.0],     // Start / Finish line (lowest valley floor)
  [90, 679.2],    // Main straight begins climbing past pit boxes
  [200, 684.5],   // Steep uphill drag toward Turn 1
  [295, 691.5],   // T1 Niki Lauda Kurve braking climb
  [330, 694.8],   // T1 apex
  [375, 697.8],   // T1 uphill exit
  [470, 699.2],   // Pit exit merge & uphill chute
  [650, 701.8],   // Mid uphill straight past Red Bull Tribüne
  [840, 705.2],   // Approaching Turn 2 kink
  [940, 710.5],   // T2 Münzer Kurve left kink begins steepening
  [1040, 720.5],  // Steep ~11.5% climb after T2
  [1155, 733.0],  // Peak uphill gradient approaching T3 braking
  [1245, 742.5],  // T3 Remus Hairpin braking crest
  [1278, 743.8],  // T3 Remus apex (highest point on circuit, ~65 m above S/F)
  [1355, 742.8],  // T3 exit onto Schönberg Straight
  [1520, 740.0],  // Upper Schönberg Straight
  [1700, 734.5],  // Mid Schönberg Straight dropping away
  [1870, 725.5],  // Steep downhill braking approach to T4
  [2055, 716.8],  // T4 Schlossgold entry
  [2115, 713.5],  // T4 exit plunge
  [2220, 708.5],  // T5 sweeping right trough
  [2345, 713.2],  // Gentle rise toward T6
  [2525, 714.0],  // T6 Rauch entry crest
  [2615, 712.2],  // T6 Rauch mid-corner
  [2695, 706.5],  // T6 exit downhill drop
  [2845, 694.8],  // T7 Würth entry drop
  [2930, 692.2],  // T7 Würth valley trough
  [3015, 696.0],  // Climbing out of T7 into T8
  [3095, 701.0],  // T8 right bend rise
  [3190, 698.8],  // Dip onto back straight
  [3425, 706.8],  // Crest before T9 Rindt approach
  [3610, 704.2],  // T9 Jochen Rindt entry
  [3715, 698.8],  // T9 exit / pit entry split
  [3865, 686.5],  // T10 Red Bull Mobile downhill apex
  [3985, 683.2],  // T10 exit toward pit straight
  [4130, 679.6],  // Settling onto the main straight
].map(([m, h]) => [m / SPIELBERG_LENGTH, h - 678.0]);

// Cross-slope / banking keyframes [lapFraction, degrees].
// Positive = left edge higher (banks into right turns); negative = right edge higher (banks into left turns).
export const SPIELBERG_CAMBER = [
  [0, 0],
  [260, 0],
  [318, 1.8],     // T1 Niki Lauda positive banking on entry/apex
  [368, -1.5],    // T1 classic off-camber uphill exit (pushes cars wide to the yellow sausages)
  [440, 0],
  [900, 0],
  [975, -1.2],    // T2 uphill left kink subtle positive bank
  [1070, 0],
  [1210, 0],
  [1268, 2.5],    // T3 Remus uphill hairpin banked right
  [1330, -1.1],   // T3 crest exit slightly off-camber
  [1400, 0],
  [2005, 0],
  [2080, 2.3],    // T4 Schlossgold positive apex banking
  [2155, -1.4],   // T4 downhill off-camber exit
  [2250, 1.3],    // T5 fast right sweep
  [2365, 0],
  [2485, 0],
  [2595, -2.7],   // T6 Rauch fast left strong positive banking
  [2710, -1.4],
  [2795, 0],
  [2905, -2.5],   // T7 Würth long sweeping left banked in valley
  [3005, 0],
  [3085, 1.5],    // T8 fast right bend
  [3195, 0],
  [3570, 0],
  [3648, 2.2],    // T9 Jochen Rindt fast right banking on entry/apex
  [3735, -1.8],   // T9 off-camber downhill exit (notorious track-limits pinch)
  [3805, 0],
  [3868, 2.0],    // T10 Red Bull Mobile positive apex banking
  [3945, -1.4],   // T10 downhill off-camber launch onto main straight
  [4035, 0],
].map(([m, deg]) => [m / SPIELBERG_LENGTH, deg]);

// Hand-authored multi-type kerbs around all 10 corners of the Red Bull Ring:
// [side (+1 left, -1 right), startM, endM, type]
//   1: Standard Austrian Red/White sawtooth FIA kerb
//   2: Tall double-stepped high-load kerb + emerald green synthetic astroturf strip
//   3: Aggressive apex/exit kerb + 3D raised yellow/amber anti-cut sausage kerb ("baguette")
//   4: Wide fluted exit kerb + emerald green astroturf verge strip
//   5: Low-profile flush entry turn-in kerb
export const SPIELBERG_KERBS = [
  // T1 Niki Lauda Kurve (uphill right-hander)
  [1, 240, 298, 5],       // Left braking turn-in flat kerb
  [-1, 298, 344, 1],      // Right apex red/white kerb (meets pit exit white line cleanly)
  [1, 342, 424, 3],       // Outside exit kerb + iconic Red Bull Ring yellow sausage kerbs!
  [1, 424, 458, 4],       // Exit kerb tail + green astroturf

  // T2 Münzer Kurve (flat-out uphill left kink)
  [1, 912, 1055, 5],      // Inside left flush kerb
  [-1, 1035, 1125, 4],    // Outside right exit kerb + astroturf

  // T3 Remus Hairpin (highest point, tight uphill right)
  [1, 1178, 1236, 5],     // Left braking turn-in kerb
  [-1, 1238, 1296, 3],    // Right hairpin apex + raised yellow anti-cut sausage
  [1, 1290, 1388, 4],     // Wide uphill crest exit kerb + green astroturf

  // T4 Schlossgold Kurve (steep downhill braking right)
  [1, 1978, 2042, 5],     // Left downhill braking turn-in kerb
  [-1, 2040, 2134, 3],    // Right apex + yellow anti-cut sausage kerb
  [1, 2118, 2236, 4],     // Wide downhill exit kerb + green astroturf

  // T5 (fast downhill right sweep)
  [-1, 2224, 2338, 1],    // Right inside sawtooth kerb
  [1, 2318, 2394, 4],     // Left exit kerb + astroturf

  // T6 Rauch (high-speed sweeping left)
  [-1, 2466, 2518, 5],    // Right entry kerb
  [1, 2518, 2688, 2],     // Left tall double-stepped high-load apex kerb + green verge
  [-1, 2662, 2784, 1],    // Right exit red/white kerb backed directly by tight 2024 gravel strip!

  // T7 Würth Kurve (long sweeping left in valley)
  [-1, 2796, 2844, 5],    // Right entry kerb
  [1, 2844, 2986, 2],     // Left tall stepped apex kerb + green verge
  [-1, 2962, 3042, 4],    // Right exit kerb + green astroturf

  // T8 (fast right kink onto back straight)
  [-1, 3032, 3148, 3],    // Right inside apex + yellow anti-cut sausage
  [1, 3130, 3236, 4],     // Left wide exit kerb + green astroturf

  // T9 Jochen Rindt Kurve (high-speed downhill right; pit entry peels off immediately after exit)
  [1, 3542, 3604, 5],     // Left turn-in kerb
  [-1, 3604, 3706, 3],    // Right apex + yellow anti-cut sausage (ends cleanly before pit entry split at 3730 m)
  [1, 3680, 3792, 1],     // Left exit red/white kerb backed directly by 2024 FIA 2.5 m gravel strip!

  // T10 Red Bull Mobile (final downhill right onto Start/Finish straight)
  [1, 3796, 3844, 5],     // Left turn-in kerb
  [-1, 3844, 3922, 3],    // Right apex + yellow anti-cut sausage
  [1, 3894, 4022, 1],     // Left exit red/white kerb backed directly by 2024 FIA 2.5 m gravel strip!
];

// Authentic per-corner runoff & barrier zones: [side (+1 left, -1 right), startM, endM, style, wallDist]
//   style 1: asphalt apron + gravel trap
//   style 2: Austrian Red-White-Red painted high-friction tarmac + deep gravel trap
//   style 3: wide Austrian Red-White-Red paved escape runoff (full painted tarmac to barrier)
//   style 4: 2024 Red Bull Ring FIA layout — light-blue track-limit contrast line + 2.5 m immediate gravel
//            deterrent strip directly behind the exit kerb + Austrian Red-White-Red tarmac + outer gravel
export const SPIELBERG_RUNOFF = [
  // T1 Niki Lauda Kurve: huge iconic Austrian Red-White-Red paved escape runoff
  [1, 265, 460, 3, 32],
  // T3 Remus Hairpin: deep uphill braking Red-White-Red runoff + gravel trap
  [1, 1190, 1390, 2, 34],
  // T4 Schlossgold: massive downhill braking Red-White-Red runoff + gravel trap
  [1, 1995, 2245, 2, 35],
  // T6 Rauch: 2024 tight gravel deterrent strip right behind exit kerb + Red-White-Red + gravel
  [-1, 2535, 2790, 4, 32],
  // T7 Würth: wide sweeping gravel trap
  [-1, 2850, 3045, 1, 30],
  // T8 exit: Austrian Red-White-Red runoff + gravel
  [1, 3045, 3240, 2, 26],
  // T9 Jochen Rindt: 2024 FIA 2.5 m gravel strip immediately behind exit kerb + blue contrast line + RWR runoff
  [1, 3600, 3800, 4, 31],
  // T10 Red Bull Mobile: 2024 FIA 2.5 m gravel strip immediately behind exit kerb + blue contrast line + RWR runoff
  [1, 3840, 4040, 4, 30],
];

// Galvanized Armco guardrail stretches along the Styrian alpine uphill/downhill power corridors
export const SPIELBERG_ARMCO = [
  [1, 480, 1170],
  [-1, 485, 1210],
  [1, 1410, 1975],
  [-1, 1340, 2015],
  [1, 2265, 2500],
  [-1, 2365, 2515],
  [1, 3260, 3580],
  [-1, 3180, 3585],
];

// Authentic Red Bull Ring pit lane (surveyed from OpenStreetMap way 289111668 Boxenstraße & way 118364939 Box):
//   - Located on the RIGHT (infield) side of the Start/Finish straight (side = -1), opposite Start-Ziel Tribüne
//   - Pit Entry peels off to the RIGHT immediately after Turn 9 (Jochen Rindt, r = -588 m / s = 3730 m),
//     bypassing Turn 10 via a dedicated infield road separated from Turn 10 by a grassy island!
//   - 80 km/h speed-limit zone runs 360 m along the straight (lim0 = -205 m to lim1 = +155 m),
//     past the 10 team garages and the iconic Voestalpine Wing (boxes centered at r = -6.5 m)
//   - Pit Exit continues along the right side past Turn 1's inside apex (separated by the solid white blend line)
//     and merges cleanly back onto the uphill climb after Turn 1 (x0 = +368 m to x1 = +460 m)
export const SPIELBERG_PIT = {
  side: -1,
  e0: -588,          // Pit entry peels off right immediately after T9 exit (s = 3730 m)
  entryEnd: -512,    // End of the pit-entry opening; beyond this the T10 inside wall separates T10 from the bypass
  e1: -265,          // Bypass straightens out onto the pit straight
  nose0: -252,       // Concrete pit wall starts
  lim0: -205,        // 80 km/h speed limit starts (gantry + white bar)
  lim1: 155,         // 80 km/h speed limit ends (360 m exact FIA speed-limit zone!)
  nose1: 185,        // Concrete pit wall ends; white pit-exit blend line continues through Turn 1
  x0: 368,           // Exit road begins merging back onto the uphill straight after Turn 1
  x1: 460,           // Full rejoin onto the uphill straight toward Turn 2
  exitLaneD: 10.6,   // Lateral offset hugging the inside of Turn 1 (safely inside T1 radius R = 22.4 m)
  boxes: [-128, -101, -74, -47, -20, 7, 34, 61, 88, 115], // 10 team boxes centered at r = -6.5 m under the Voestalpine Wing
  // Real OSM Boxenstraße pit-entry shortcut waypoints (scaled identically to SPIELBERG_PATH),
  // connecting Turn 9 exit (r = -588) smoothly inside Turn 10 to the pit straight (r = -265)
  bypassPts: [
    [381.0, 281.8],  // r = -588 (right edge of track exiting Turn 9)
    [379.5, 256.0],  // peeling off right of track
    [379.8, 224.0],  // straight south along inside of T10 approach
    [380.0, 192.0],  // separated from T10 by grass infield island
    [378.0, 169.0],  // curving right inside Turn 10
    [371.2, 152.0],
    [360.5, 137.5],
    [345.0, 124.5],
    [320.0, 110.5],
    [293.0, 96.0],
    [274.5, 88.8],
    [251.0, 83.2],   // r = -265 (tangent entry to the straight pit lane at d = -14.5 m)
  ],
};
