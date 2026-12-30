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
import { monza } from './track_monza.js';
import { meadow } from './track_meadow.js';
import { daytona } from './track_daytona.js';
import { indianapolis } from './track_indianapolis.js';
import { monaco } from './track_monaco.js';
import { suzuka } from './track_suzuka.js';

// Circuit ids before the circuits were renamed, still found in saved settings and shared links.
export const OLD_TRACK_IDS = {
  'hallberg-c': 'hallberg', 'hallberg-blue': 'hallberg', 'hallberg-red': 'hallberg',
  spielberg: 'styria', montmelo: 'valles', imola: 'santerno', spa: 'ardennes', bahrain: 'dunes', silverstone: 'aerodrome',
};
export const trackId = (id) => OLD_TRACK_IDS[id] ?? id;

// Vallmar, metres from the grid. The prototypes and GTs start to scrub
// speed at the exit of T2 sooner than the Formula cars.
const firstTurns = { formA: .12, formB: .11, proto1: .10, proto2: .06, gtc: .04 };
function smooth(t) {
  const w = Math.max(0, Math.min(1, t));
  return w * w * (3 - 2 * w);
}

function vallmarCornerPace(s, classId) {
  if (s > 705 && s < 805) return firstTurns[classId] * smooth((s - 705) / 30) * smooth((805 - s) / 30);
  if (s > 965 && s < 1075) return firstTurns[classId] * smooth((s - 965) / 30) * smooth((1075 - s) / 30);

  // Release the target between the two changes of direction in the chicane.
  const gt = classId === 'gtc';
  if (s > 2450 && s < 2520) return (gt ? .09 : .12) * smooth((s - 2450) / 25) * smooth((2520 - s) / 20);
  if (s > 2575 && s < 2645) return (gt ? .09 : .12) * smooth((s - 2575) / 20) * smooth((2645 - s) / 25);

  // Only GT3 lifts in the esses. LMP2 has room in the penultimate right,
  // but leave the last right alone to protect the pit straight peak.
  if (gt && s > 3210 && s < 3320) return .04 * smooth((s - 3210) / 30) * smooth((3320 - s) / 30);
  if (gt && s > 3875 && s < 3935) return .04 * smooth((s - 3875) / 20) * smooth((3935 - s) / 20);
  if (classId === 'proto2' && s > 4455 && s < 4585) return .08 * smooth((s - 4455) / 30) * smooth((4585 - s) / 30);
  return 0;
}

// Shared display order for the menu, room host and Time Trial boards.
// Keep saved settings, records and championship rounds keyed by circuit id.
export const TRACKS = [
  monaco,
  indianapolis,
  daytona,
  hallberg,
  monza,
  suzuka,
  aerodrome,
  ardennes,
  santerno,
  valles,
  styria,
  dunes,
  {
    id: 'vallmar',
    name: 'Circuito de Vallmar',
    country: 'Mediterranean coast',
    blurb: 'Fast and flowing. A 1.1 km pit straight into a heavy T1 stop, a tight hairpin, a chicane and high-speed esses.',
    width: 14,
    startOffset: 520,
    aiCornerPace: vallmarCornerPace,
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
  meadow,
];
