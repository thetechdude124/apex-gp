import { chunkForCulling } from '../chunks.js';
import { streetlights } from './streetlights.js';
import { buildMonacoRoad } from './road.js';
import { buildMonacoPits } from './pits.js';
import { buildPerimeter } from './perimeter.js';
import { buildStands } from './stands.js';
import { buildLandmarks } from './landmarks.js';
import { buildHarbour } from './harbour.js';
import { buildCity } from './city.js';
import { buildHills, buildTrees, relief } from './landscape.js';

export function buildMonaco(root, T, opts, night) {
  const surfaces = buildMonacoRoad(root, T, opts);
  buildPerimeter(root, T, night);
  streetlights(root, T, night);
  const pitSurfaces = buildMonacoPits(root, T, opts.pitLimit, night, opts.teams);
  buildStands(root, T, night);
  buildHarbour(root, T, night);
  const ground = relief(T);
  buildHills(root, ground);
  buildTrees(root, ground);
  buildCity(root, ground, night);
  buildLandmarks(root, T, night, ground);
  // Split only the largest static meshes. A single batch of balcony rails
  // spans the whole town and would otherwise be drawn in both mirrors.
  chunkForCulling(root, { minTris: 18000, trisPerPiece: 6500, minCell: 135 });
  return { ...surfaces, ...pitSurfaces };
}
