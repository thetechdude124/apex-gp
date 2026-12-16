import { kit } from './kit.js';
import { landscape, skyline } from './surroundings.js';
import { aggregate } from './textures.js';
import { addPavement } from './pavement.js';
import { trackside } from './trackside.js';
import { venue } from './venue.js';
import { pits } from './pits.js';
import { floodlights } from './lighting.js';

export function buildValles(root, T, limited=true, night=false) {
  const mesh = T.pavement();
  const stone = aggregate(), assets = kit(root, night);
  const speed = limited ? Math.round(T.pit.speed*3.6) : null;
  const track = addPavement(root, mesh, stone, speed);
  trackside(root, assets, mesh);
  landscape(root, assets, stone);
  skyline(root,night);
  venue(assets,night);
  pits(root, assets, speed);
  assets.finish();
  if(night) floodlights(root,T);
  root.addEventListener('removed', () => stone.dispose());
  return { track };
}
