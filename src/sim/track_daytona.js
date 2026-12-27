import { road, oval } from './daytona/coordinates.js';
import { buildTrack } from './trackgen.js';
import { bankRoad, finishRoad, finishOval } from './daytona/surface.js';

// The unused oval continues behind the T1 runoff and the Le Mans Chicane.
const L = 1, R = -1;
const speedway = {
  id: 'daytona-oval', path: oval, width: 17, smooth: 260, kerbZones: [],
  shapeRoad: bankRoad, finishRoad: finishOval, pitSpec: { customWalls: true },
};

export const daytona = {
  id: 'daytona', name: 'Daytona Road Course', country: 'Daytona Beach, Florida, USA',
  blurb: 'Brake off the tri-oval, thread the two horseshoes and take the Le Mans Chicane beside Lake Lloyd between stretches of 31° banking.',
  path: road, smooth: 260, width: 17, lineMargin: 1.65, shapeRoad: bankRoad,
  finishRoad(T) {
    // Both collision detection and scenery use the continuous outer wall.
    T.oval = buildTrack(speedway, { lines: false });
    finishRoad(T);
  },
  pitSpec: {
    side: L, e0: -510, e1: -236, nose0: -282, nose1: 720,
    lim0: -236, lim1: 226, x0: 720, x1: 840, customWalls: true,
    boxes: Array.from({ length: 10 }, (_, i) => -171 + 38 * i),
  },
  kerbZones: [
    [R, 508, 566, 4], [R, 615, 652, 1], [L, 702, 764, 4],
    [R, 924, 994, 1], [L, 1010, 1118, 4], [L, 1408, 1476, 1],
    [R, 1498, 1570, 4], [R, 1724, 1818, 1], [L, 1842, 1924, 4],
    [L, 2124, 2168, 1], [R, 2178, 2228, 4],
    [L, 3808, 3854, 1], [R, 3862, 3906, 2],
    [R, 3932, 3980, 2], [L, 3990, 4042, 1],
  ],
  trialRollBack: 2020, // backstretch, 110 m before the chicane
  sectorMetres: [1120, 3260],
  drsMetres: [{ detect: 3010, start: 3240, end: 3650 }],
  pitViews: [
    { id: 'entry', label: 'Entry', eye: [-357, 3, 14], target: [-274, 15, 0] },
    { id: 'boxes', label: 'Boxes', eye: [-96, 57, 9], target: [-44, 76, 2] },
    { id: 'exit', label: 'Exit', eye: [197, 37, 12], target: [275, 14, 0] },
    { id: 'merge', label: 'Merge', eye: [699, 19, 13], target: [785, 6, 0] },
  ],
  scenery: 'daytona', stands: [], time: 'afternoon',
};
