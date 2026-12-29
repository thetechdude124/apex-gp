// Autodromo Nazionale Monza, clockwise GP course. East/north metres from
// the game's grid line. Refit the two chicanes, straighten the pit straight,
// smooth the long curves and scale to 5,793 m after trackgen smoothing.
// https://github.com/bacinger/f1-circuits/blob/master/circuits/it-1922.geojson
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
import { pitSpec } from './monza_pit.js';
import { shapeRoad, finishRoad, camber, kerbZones } from './monza_surface.js';

const path = [
  [0, 0], [49.138, 560.919], [50.9, 580.952], [51.516, 587.963], [52.133, 594.974],
  [52.74, 601.986], [53.267, 609.005], [55.416, 615.697], [59.776, 620.872], [66.156, 623.422],
  [73.135, 623.627], [80.17, 623.497], [86.997, 624.739], [93.045, 628.022], [97.074, 633.596],
  [98.418, 640.313], [97.335, 647.262], [95.526, 654.064], [93.717, 660.866], [91.65, 668.64],
  [87.516, 684.187], [83.383, 699.735], [79.342, 715.301], [75.822, 730.966], [72.945, 746.734],
  [70.782, 762.596], [69.514, 778.547], [69.106, 794.552], [69.399, 810.583], [70.165, 826.624],
  [71.194, 842.666], [72.344, 858.708], [73.548, 874.749], [74.801, 890.785], [76.147, 906.808],
  [77.687, 922.802], [79.578, 938.738], [82.001, 954.579], [82.708, 958.519], [86.001, 974.178],
  [90.083, 989.642], [94.97, 1004.869], [100.649, 1019.819], [107.106, 1034.447], [114.341, 1048.696],
  [122.361, 1062.512], [131.157, 1075.846], [140.696, 1088.665], [150.926, 1100.95], [161.79, 1112.69],
  [173.237, 1123.869], [185.223, 1134.472], [197.711, 1144.485], [210.661, 1153.901], [224.029, 1162.724],
  [237.771, 1170.962], [251.849, 1178.617], [266.232, 1185.673], [280.902, 1192.108], [295.836, 1197.911],
  [311.002, 1203.094], [326.364, 1207.682], [341.892, 1211.69], [357.558, 1215.128], [373.34, 1218.021],
  [389.213, 1220.423], [405.153, 1222.424], [421.136, 1224.14], [437.144, 1225.676], [465.185, 1228.161],
  [535.311, 1234.166], [615.512, 1240.273], [685.761, 1244.606], [725.905, 1247.056], [745.978, 1248.281],
  [753.003, 1248.71], [760.028, 1249.139], [767.054, 1249.568], [774.079, 1249.996], [781.105, 1250.412],
  [788.133, 1250.79], [794.935, 1252.138], [800.485, 1255.954], [803.728, 1262.158], [805.58, 1268.948],
  [807.432, 1275.738], [809.284, 1282.529], [811.994, 1289.02], [817.585, 1292.976], [824.254, 1294.952],
  [831.169, 1296.259], [838.084, 1297.574], [844.998, 1298.889], [858.787, 1301.714], [873.477, 1305.097],
  [887.974, 1309.192], [902.399, 1313.555], [916.756, 1318.165], [931.082, 1322.88], [1002.595, 1346.809],
  [1050.264, 1362.782], [1069.334, 1369.164], [1082.696, 1373.578], [1096.116, 1377.729], [1109.675, 1381.091],
  [1123.404, 1382.861], [1137.146, 1382.356], [1150.538, 1379.311], [1163.163, 1373.818], [1174.66, 1366.179],
  [1184.666, 1356.683], [1192.764, 1345.56], [1198.566, 1333.085], [1202.168, 1319.683], [1204.315, 1305.833],
  [1205.934, 1291.861], [1211.59, 1237.863], [1216.372, 1187.818], [1220.078, 1147.77], [1221.931, 1127.746],
  [1222.857, 1117.734], [1223.783, 1107.722], [1224.695, 1097.71], [1225.443, 1087.694], [1225.526, 1077.692],
  [1224.23, 1067.872], [1220.802, 1058.748], [1214.882, 1051.081], [1207.134, 1044.92], [1198.635, 1039.602],
  [1189.885, 1034.659], [1181.076, 1029.812], [1172.262, 1024.974], [1128.191, 1000.783], [987.274, 923.171],
  [934.494, 893.959], [920.512, 886.02], [906.671, 877.856], [893.042, 869.36], [879.662, 860.477],
  [866.538, 851.215], [853.663, 841.605], [841.028, 831.676], [828.605, 821.477], [816.34, 811.079],
  [804.17, 800.563], [792.046, 789.991], [779.939, 779.398], [698.255, 707.845], [546.989, 575.339],
  [448.66, 489.216], [418.402, 462.72], [403.273, 449.472], [395.709, 442.847], [388.151, 436.217],
  [380.817, 429.348], [373.802, 422.158], [367.97, 414.111], [365.281, 404.688], [365.039, 394.673],
  [366.1, 384.697], [367.555, 374.749], [368.605, 364.757], [369.047, 354.723], [368.857, 344.696],
  [367.626, 334.79], [365.239, 325.101], [362.055, 315.633], [358.014, 306.505], [353.098, 297.821],
  [347.386, 289.62], [341.015, 281.906], [334.098, 274.674], [326.671, 267.943], [318.985, 261.49],
  [311.538, 254.841], [305.186, 247.284], [300.628, 238.521], [297.691, 228.981], [295.674, 219.154],
  [294.364, 209.194], [293.192, 199.208], [292.037, 189.22], [287.448, 149.264], [279.891, 79.288],
  [204.659, -630.626], [199.359, -680.62], [197.193, -700.612], [195.42, -715.585], [193.118, -730.45],
  [188.879, -744.753], [181.808, -757.803], [172.187, -769.174], [160.732, -778.738], [147.835, -786.174],
  [133.824, -791.189], [119.172, -793.674], [104.327, -793.442], [89.669, -790.732], [75.422, -786.124],
  [61.702, -780.081], [48.688, -772.673], [36.503, -763.963], [25.238, -754.095], [14.98, -743.18],
  [5.772, -731.357], [-2.379, -718.772], [-9.489, -705.561], [-15.654, -691.863], [-21.014, -677.813],
  [-25.62, -663.499], [-29.426, -648.959], [-32.414, -634.229], [-34.669, -619.358], [-36.295, -604.394],
  [-37.378, -589.376], [-38.019, -574.323], [-38.628, -508.985], [-38.471, -478.822], [-37.936, -448.672],
  [-36.454, -418.567], [-34.018, -388.51], [-31.369, -358.462], [-27.86, -318.397],
];

// Estimated heights relative to the grid. The park rises northwards to
// Lesmo, then falls away towards the old banking on the run to Ascari.
const elevMetres = [
  [0, 0], [180, 0], [330, .08], [500, .65], [625, 1.35], [785, 2.4],
  [980, 4.1], [1190, 5.8], [1420, 7.1], [1620, 7.9], [1835, 8.65],
  [2050, 9.6], [2220, 10.1], [2380, 9.5], [2560, 8.2], [2760, 6.2],
  [2945, 4.25], [3110, 2.75], [3260, 1.1], [3370, .2], [3470, 1.05],
  [3610, 2.65], [3740, 2.4], [3870, 1.65], [4090, .65], [4330, -.7],
  [4610, -2.25], [4840, -2.85], [5000, -2.05], [5170, -.7], [5320, -.1],
  [5460, 0], [5600, 0],
];

const left = 1, right = -1;
export const monza = {
  id: 'monza', name: 'Poplar Park', country: 'Old royal parkland',
  blurb: 'Brake hard for the first chicane, carry speed through the twin rights and thread the fast esses under the trees. Stay right out of the long last corner for the pits.',
  path, smooth: 136, width: 12, lineMargin: 1.55, wallCurvCap: true,
  elevMetres, camber, kerbZones, shapeRoad, finishRoad, pitSpec, trialRollBack: 1025,
  sectorMetres: [1665, 3520],
  // The game times laps at the grid. The control line used as the
  // reference for the second activation is 309 m further back.
  drsMetres: [
    { detect: 2471, start: 2736, end: 3510 }, // Lesmo 2 to Ascari
    { detect: 4850, start: -309 + 115, end: 440 }, // Alboreto to Rettifilo
  ],
  // Count down to turn-in, on the outside of the approach. The chicanes
  // share one countdown per complex. Leave the pit-side merge clear.
  brakingBoards: [
    { turn: 1, at: 606, side: left, max: 300, setback: 3 },
    { turn: 4, at: 1816, side: right, max: 200, setback: 3 },
    { turn: 6, at: 2170, side: left, max: 100, setback: 3 },
    { turn: 7, at: 2540, side: left, max: 100, setback: 3 },
    { turn: 8, at: 3620, side: right, max: 200, setback: 3 },
    { turn: 11, at: 4800, side: left, max: 200, setback: 3 },
  ],
  // Bird's Eye shortcuts. Camera and target are [lap metres, left offset,
  // height above the centreline], so the views follow the pit straight.
  pitViews: [
    { id: 'entry', label: 'Entry', eye: [-490, 3, 16], target: [-399, -9, 0] },
    { id: 'boxes', label: 'Boxes', eye: [-92, -12, 8], target: [-48, -23, 3] },
    { id: 'exit', label: 'Exit', eye: [148, -9, 18], target: [223, -14, 0] },
  ],
  scenery: 'monza', stands: [], time: 'day',
};
