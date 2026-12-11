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
  [0,0],
  [14.016093,338.817292],
  [23.195369,560.712067],
  [27.41546,570.662281],
  [36.25565,572.232315],
  [45.795856,569.66226],
  [52.926009,564.402147],
  [98.726995,518.011148],
  [111.187263,513.321047],
  [124.847557,514.321069],
  [204.499271,540.151625],
  [223.579682,542.27167],
  [240.860054,541.151646],
  [763.371299,439.989469],
  [781.251684,434.729356],
  [790.801889,424.789142],
  [793.111939,412.038868],
  [791.3019,399.968608],
  [785.371772,386.328314],
  [774.12153,372.578018],
  [761.061249,361.51778],
  [743.190865,347.767484],
  [680.209509,300.926476],
  [629.57842,248.275343],
  [617.128152,236.095081],
  [607.087936,218.764708],
  [584.487449,167.563606],
  [576.747283,156.503368],
  [564.797025,148.6732],
  [552.94677,142.303063],
  [533.956362,140.183017],
  [476.805132,149.683221],
  [461.334799,149.123209],
  [445.364455,145.993142],
  [432.204172,139.172995],
  [416.233828,124.412678],
  [300.221331,-22.580486],
  [288.971089,-32.640702],
  [272.900743,-35.210758],
  [262.860527,-27.390589],
  [259.240449,-11.510248],
  [259.840462,12.630272],
  [287.771063,179.193856],
  [303.841409,283.486101],
  [306.251461,304.056544],
  [303.241396,323.056953],
  [299.121308,337.257258],
  [290.781128,351.457564],
  [243.170104,392.588449],
  [236.639963,395.718516],
  [229.50981,393.708473],
  [225.389721,386.328314],
  [208.119349,257.665545],
  [203.399248,171.813698],
  [195.059068,17.440375],
  [189.12894,-143.863096],
  [183.108811,-290.86626],
  [185.518863,-315.006779],
  [195.059068,-329.317087],
  [209.919388,-337.147256],
  [230.719836,-341.397347],
  [252.110296,-339.827314],
  [278.830871,-334.577201],
  [306.251461,-321.386917],
  [329.351958,-305.066565],
  [351.952445,-281.926067],
  [365.712741,-259.235579],
  [391.22329,-192.83415],
  [405.493597,-164.883549],
  [419.153891,-148.563197],
  [437.034276,-133.80288],
  [458.424736,-120.612596],
  [488.155376,-113.242437],
  [520.796078,-112.682425],
  [544.006578,-118.04254],
  [574.937244,-132.802858],
  [656.398997,-173.263729],
  [673.079356,-185.453991],
  [687.339663,-199.644297],
  [694.469816,-212.844581],
  [703.310006,-227.594898],
  [703.310006,-240.785182],
  [696.179853,-254.425476],
  [681.919546,-268.175771],
  [662.329124,-282.926089],
  [45.195843,-628.573528],
  [33.945601,-634.383653],
  [16.065216,-634.943665],
  [8.33505,-627.563506],
  [-18.985538,-569.552258],
  [-21.40559,-546.41176],
  [-20.795577,-502.700819],
  [-10.876216,-262.915658]
];

// Bahrain elevation — continuous transitions through T9/T10.
export const BAHRAIN_ELEV = [
  [0,0],
  [180,-0.25],
  [360,-1.05],
  [470,-1.60],
  [570,-1.00],
  [668,1.40],
  [774,3.80],
  [1020,9.60],
  [1220,13.80],
  [1366,15.40],
  [1495,13.80],
  [1634,11.40],
  [1735,9.00],
  [1862,6.20],
  [2020,3.40],
  [2112,2.60],
  [2260,6.40],
  [2350,11.00],
  [2420,13.50],
  [2460,12.90],
  [2500,10.50],
  [2540,7.25],
  [2580,4.25],
  [2620,3.10],
  [2670,3.60],
  [2740,4.90],
  [3050,8.40],
  [3298,11.20],
  [3480,14.00],
  [3678,16.80],
  [3840,14.80],
  [3968,12.20],
  [4240,8.60],
  [4560,3.80],
  [4770,1.20],
  [4842,.60],
  [5050,.12],
  [5200,.03],
  [5320,0]
].map(([m,h])=>[m/BAHRAIN_LENGTH,h]);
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
  [-1, 542, 602, 1],      // Right tight hairpin apex kerb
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
  [-1, 2092, 2145, 1],    // Right tight apex kerb
  [1, 2135, 2210, 4],     // Left exit kerb

  // T9 & T10 (notorious downhill off-camber double-left)
  [1, 2460, 2535, 5],     // T9 inside left flush entry kerb
  [1, 2552, 2608, 1],     // T10 tight downhill left apex kerb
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
  [-1, 4748, 4802, 1],    // T14 right apex kerb
  [-1, 4815, 4880, 1],    // T15 inside right kerb
  [1, 4825, 4935, 4],     // Wide exit kerb onto main straight
];

// Curved escape-area envelopes.
// side, start, widest position, end, surface type, peak width.
const BAHRAIN_ESCAPES = [
  [ 1,405, 571, 655,3,54],
  [-1,625, 708, 805,2,31],
  [ 1,1190,1376,1545,2,52],
  [-1,1555,1640,1710,2,29],
  [ 1,1655,1744,1834,2,32],
  [-1,1780,1885,1996,2,34],
  [ 1,1960,2112,2250,3,46],
  [-1,2390,2570,2740,3,48],
  [-1,3150,3335,3520,2,39],
  [ 1,3510,3685,3870,3,43],
  [ 1,3860,3970,4160,2,40],
  [ 1,4580,4780,4990,3,49]
];

export const BAHRAIN_RUNOFF = [];

for(const [side,start,peak,end,style,width]
  of BAHRAIN_ESCAPES){

  for(let m=start;m<end;m+=6){
    const mid=Math.min(end,m+3);
    const u=mid<=peak
      ?(mid-start)/(peak-start)
      :(end-mid)/(end-peak);

    const t=Math.max(0,Math.min(1,u));
    const smooth=t*t*(3-2*t);
    const d=12.2+(width-12.2)*smooth;

    BAHRAIN_RUNOFF.push([
      side,m,Math.min(end,m+6),
      style,+d.toFixed(3)
    ]);
  }
}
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
