// Circuits, defined as filleted polygons: [x, y, cornerRadius] in metres.
// The racing surface is the smooth path that runs straight between vertices and arcs
// around each vertex with the given radius. elev: [lap fraction, metres] keyframes.
import { IMOLA_PATH } from './track_imola.js';
import { SPA_PATH, SPA_ELEV, SPA_CAMBER, SPA_KERBS, SPA_RUNOFF, SPA_ARMCO } from './track_spa.js';
import {
  SPIELBERG_PATH, SPIELBERG_ELEV, SPIELBERG_CAMBER, SPIELBERG_KERBS,
  SPIELBERG_RUNOFF, SPIELBERG_ARMCO, SPIELBERG_PIT,
} from './track_spielberg.js';
import {
  BAHRAIN_PATH, BAHRAIN_ELEV, BAHRAIN_CAMBER, BAHRAIN_KERBS,
  BAHRAIN_RUNOFF, BAHRAIN_PIT,
} from './track_bahrain.js';

export const TRACKS = [
  {
    id: 'vallmar',
    name: 'Circuito de Vallmar',
    country: 'Mediterranean coast',
    blurb: 'Fast and flowing. A 1.1 km pit straight into a heavy T1 stop, a tight hairpin, a chicane and high-speed esses.',
    width: 14,
    startOffset: 520,
    poly: [
      [0, 0, 95],
      [1250, 0, 42],
      [1330, -260, 75],
      [1750, -330, 320],
      [2150, -560, 19],
      [1500, -640, 34],
      [1440, -740, 34],
      [1050, -760, 190],
      [800, -640, 165],
      [520, -760, 175],
      [180, -720, 78],
      [-80, -480, 115],
      [-160, -220, 95],
    ],
    elev: [[0, 0], [0.12, 5], [0.25, 12], [0.38, 16], [0.5, 8], [0.62, 2], [0.75, -4], [0.88, -2]],
    scenery: 'med',
    time: 'day',
  },
  {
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
  },
  {
    id: 'spielberg',
    name: 'Red Bull Ring · Spielberg',
    country: 'Spielberg, Styria, Austria',
    blurb: '4.318 km in the Styrian Alps. Three uphill DRS straights into heavy stops, aggressive yellow sausages, 2024 gravel strips at T9–T10, and the iconic pit bypass inside Turn 10.',
    width: 13,
    wallBase: 12.0,
    path: SPIELBERG_PATH,
    smooth: 200,
    elevSmooth: 170,
    wallCurvCap: true,
    pitSpec: SPIELBERG_PIT,
    sectorMetres: [1360, 3015],
    drsMetres: [
      { detect: 3745, start: 4000, end: 250 },
      { detect: 170, start: 460, end: 1165 },
      { detect: 1225, start: 1410, end: 1955 },
    ],
    elev: SPIELBERG_ELEV,
    camber: SPIELBERG_CAMBER,
    kerbZones: SPIELBERG_KERBS,
    runoffZones: SPIELBERG_RUNOFF,
    armcoZones: SPIELBERG_ARMCO,
    kerbColors: ['#cc141d', '#ecece8'],
    runoffColors: ['#c41620', '#e6e7e3'],
    stands: [], // authentic Spielberg grandstands & Voestalpine Wing built in spielberg_landmarks.js
    scenery: 'alpine',
    time: 'day',
  },
  {
    // Layout follows the circuit at Montmelo, Catalonia, in its current form without the final
    // chicane and with the reprofiled hairpin (fitted to a public centreline survey of the older
    // layout, final sector redrawn; scaled 1.4% to the real 4.657 km lap).
    id: 'montmelo',
    name: 'Circuit de Montmeló',
    country: 'Catalonia, Spain',
    blurb: 'The complete test of a car. A one-kilometre straight, the endless fast right of Turn 3, a blind crest, and a final sector you take almost flat.',
    width: 13,
    startOffset: 400,
    drsZones: 2,
    drsMin: 360, // the back straight into the hairpin is a real DRS zone but only ~440 m long
    poly: [
      [181, 282, 114],    // T14: fast right onto the pit straight
      [-459, -714, 39],   // T1: right
      [-567, -671, 71],   // T2: left
      [-698, -763, 94],   // T3: the long right-hander ...
      [-806, -741, 108],
      [-850, -623, 142],
      [-820, -521, 224],  // ... opening out
      [-641, -242, 54],   // T4: slow right
      [-538, -356, 97],
      [-746, -676, 39],   // T5: downhill left
      [-450, -546, 214],  // T6: left kink
      [-348, -391, 51],   // T7: uphill left
      [-429, -323, 92],   // T8: right
      [-538, -62, 107],   // T9: fast blind right over the crest
      [88, 245, 43],      // T10: wide left hairpin
      [-109, 273, 92],    // T11: left
      [-227, 189, 55],    // T12: long right ...
      [-277, 294, 55],
      [-85, 450, 90],     // T13: right
    ],
    elev: [[0, 0], [0.09, -3], [0.18, -5], [0.25, 0], [0.31, 6], [0.38, 12], [0.455, 4], [0.5, 5], [0.55, 9], [0.62, 20], [0.69, 11], [0.75, 2], [0.82, 14], [0.87, 10], [0.94, 3]],
    scenery: 'catalan',
    time: 'day',
  },
  {
    id: 'imola',
    name: 'Imola · Autodromo Enzo e Dino Ferrari',
    country: 'Imola, Bologna, Italy',
    blurb: 'Attack the Tamburello chicane, climb from Tosa to the blind Piratella crest, then brake downhill into Acque Minerali and Rivazza.',
    width: 12,
    path: IMOLA_PATH,
    smooth: 220,
    pitSide: -1,
    sectorMetres: [1585, 3170],
    drsMetres: { detect: 3760, start: 4645, end: 613 },
    // Lap metres and heights above sea level from the operator’s corner map.
    // Intermediate points interpolate the climbs and descents between measured corners.
    elev: [[0, 40.8], [315, 41.69], [703, 41.95], [758, 41.95], [885, 42.65],
      [1330, 43.91], [1420, 44.52], [1705, 51.18], [1805, 57.4], [2090, 69.86],
      [2325, 71.80], [2485, 66.52], [2536, 64.5], [2696, 52.1], [2740, 50.71],
      [2854, 50.94], [2925, 56.45], [3040, 66.2], [3200, 68.1], [3360, 69.61],
      [3390, 69.73], [3640, 64.73], [3970, 53.40], [4145, 41.03], [4275, 38.89],
      [4515, 38.48], [4608, 39.66]].map(([m, h]) => [m / 4909, h - 40.8]),
    scenery: 'med',
    time: 'day',
  },
  {
    id: 'spa',
    name: 'Circuit de Spa-Francorchamps',
    country: 'Stavelot, Belgium',
    blurb: 'Seven kilometres in the Ardennes forest, by day or under 24-hour night skies. Plunge into Eau Rouge, climb blind up Raidillon, sweep through banked Pouhon and Blanchimont, and nail the Bus Stop chicane.',
    width: 13.5,
    wallBase: 12.2,
    path: SPA_PATH,
    smooth: 180,
    elevSmooth: 140,
    wallCurvCap: true,
    pitSide: -1,
    pitScale: 0.72,
    sectorMetres: [2244, 5113],
    drsMetres: [
      { detect: 890, start: 1380, end: 2190 },
      { detect: 6415, start: 6695, end: 175 },
    ],
    elev: SPA_ELEV,
    camber: SPA_CAMBER,
    kerbZones: SPA_KERBS,
    runoffZones: SPA_RUNOFF,
    armcoZones: SPA_ARMCO,
    kerbColors: ['#c2151f', '#e8be17'],
    stands: [
      { m: 6970, side: 1, len: 220 },
      { m: 218, side: 1, len: 115 },
      { m: 6555, side: 1, len: 120 },
    ],
    scenery: 'ardennes',
    time: 'day',
    timeLabel: 'Spa',
    timeOptions: [
      { value: 'day', label: 'Day', detail: 'Ardennes sun', icon: '☀' },
      { value: 'night', label: 'Night', detail: '24h endurance', icon: '☽' },
    ],
  },
  {
    id: 'bahrain',
    name: 'Bahrain International Circuit',
    country: 'Sakhir, Bahrain',
    blurb: '5.412 km in the Sakhir desert. Race under the iconic stadium floodlights or desert sun across three DRS straights, heavy T1 and T4 stops, and the off-camber downhill Turn 10.',
    width: 14,
    wallBase: 12.2,
    path: BAHRAIN_PATH,
    smooth: 180,
    elevSmooth: 140,
    wallCurvCap: true,
    pitSpec: BAHRAIN_PIT,
    sectorMetres: [1480, 3810],
    drsMetres: [
      { detect: 4630, start: 5030, end: 460 },
      { detect: 500, start: 810, end: 1280 },
      { detect: 2430, start: 2650, end: 3220 },
    ],
    elev: BAHRAIN_ELEV,
    camber: BAHRAIN_CAMBER,
    kerbZones: BAHRAIN_KERBS,
    runoffZones: BAHRAIN_RUNOFF,
    kerbColors: ['#c8102e', '#f0f0ec'],
    runoffColors: ['#c8102e', '#edeae4'],
    stands: [], // authentic Sakhir grandstands, VIP Tower & floodlights built in bahrain_landmarks.js
    scenery: 'sakhir',
    floodlit: true,
    time: 'night',
    timeOptions: [
      { value: 'night', label: 'Night', detail: 'Floodlit', icon: '☽' },
      { value: 'day', label: 'Day', detail: 'Desert sun', icon: '☀' },
    ],
  },
];
