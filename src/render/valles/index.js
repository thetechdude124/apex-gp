import { kit } from './kit.js';
import { landscape, skyline } from './surroundings.js';
import { aggregate } from './textures.js';
import { addPavement } from './pavement.js';
import { trackside } from './trackside.js';
import { venue } from './venue.js';
import { pits } from './pits.js';
import { floodlights } from './lighting.js';
import * as TX from '../textures.js';
import { macroNoise } from '../detail.js';

export function buildValles(root, T, limited=true, night=false, gridSize=20) {
  const mesh = T.pavement();
  const stone = aggregate(), assets = kit(root, night);
  // The same stone-by-stone asphalt and blade-by-blade turf the other circuits are surfaced with.
  const asp = TX.asphalt(), turfMap = TX.mowedGrass([70, 115, 40], 0.2);
  stone.userData = { asp, turfMap, macro: macroNoise() };
  const speed = limited ? Math.round(T.pit.speed*3.6) : null;
  const track = addPavement(root, mesh, stone, speed, gridSize);
  trackside(root, assets, mesh);
  landscape(root, assets, stone);
  skyline(root,night);
  venue(assets,night);
  pits(root, assets, speed);
  assets.finish();
  if(night) floodlights(root,T);
  root.addEventListener('removed', () => { stone.dispose(); asp.map.dispose(); asp.normal.dispose(); asp.rough.dispose(); turfMap.dispose(); });
  return { track };
}
