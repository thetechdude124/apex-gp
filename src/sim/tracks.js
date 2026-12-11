import { barcelona } from './track_barcelona.js';
// Circuits, defined as filleted polygons: [x, y, cornerRadius] in metres.
// The racing surface is the smooth path that runs straight between vertices and arcs
// around each vertex with the given radius. elev: [lap fraction, metres] keyframes.
import { imola } from './track_imola.js';
import { spa } from './track_spa.js';
import { spielberg } from './track_spielberg.js';
import { bahrain } from './track_bahrain.js';
import { silverstone } from './track_silverstone.js';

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
  spielberg,
  barcelona,
  imola,
  spa,
  bahrain,
  silverstone,
];
