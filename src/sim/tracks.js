import { valles } from './track_valles.js';
// Circuits, defined as filleted polygons: [x, y, cornerRadius] in metres.
// The racing surface is the smooth path that runs straight between vertices and arcs
// around each vertex with the given radius. elev: [lap fraction, metres] keyframes.
import { santerno } from './track_santerno.js';
import { ardennes } from './track_ardennes.js';
import { styria } from './track_styria.js';
import { dunes } from './track_dunes.js';
import { aerodrome } from './track_aerodrome.js';
import { hallberg } from './track_hallberg.js';
import { hallbergBlue, hallbergRed } from './hallberg_variants.js';

// Circuit ids before the circuits were renamed, still found in saved settings and shared links.
export const OLD_TRACK_IDS = { 'hallberg-c': 'hallberg', spielberg: 'styria', montmelo: 'valles', imola: 'santerno', spa: 'ardennes', bahrain: 'dunes', silverstone: 'aerodrome' };
export const trackId = (id) => OLD_TRACK_IDS[id] ?? id;

export const TRACKS = [
  {
    id: 'vallmar',
    name: 'Circuito de Vallmar',
    country: 'Mediterranean coast',
    blurb: 'Fast and flowing. A 1.1 km pit straight into a heavy T1 stop, a tight hairpin, a chicane and high-speed esses.',
    width: 14,
    startOffset: 520,
    trialRollBack: 840, // metres before the timing line, approaching the last two rights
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
  hallberg,
  hallbergBlue, hallbergRed, // Temporary T14–15 comparison
  styria,
  valles,
  santerno,
  ardennes,
  dunes,
  aerodrome,
];
