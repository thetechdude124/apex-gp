import { kit } from './kit.js';
import { landscape, skyline } from './surroundings.js';
import { aggregate, addPavement } from './pavement.js';
import { trackside } from './trackside.js';
import { venue } from './venue.js';
import { pits } from './pits.js';

export function buildBarcelona(root, T, limited = true) {
  const mesh = T.pavement();
  const stone = aggregate(), assets = kit(root);
  const track = addPavement(root, mesh, stone);
  trackside(root, assets, mesh);
  landscape(root, assets, stone);
  skyline(root);
  venue(assets);
  pits(root, assets, T.pit, limited);
  assets.finish();
  root.addEventListener('removed', () => stone.dispose());
  return { track };
}
