import { kit } from './kit.js';
import { landscape, skyline } from './surroundings.js';
import { aggregate, addPavement } from './pavement.js';
import { trackside } from './trackside.js';
import { venue } from './venue.js';

export function buildBarcelona(root, T) {
  const mesh = T.pavement();
  const stone = aggregate(), assets = kit(root);
  const track = addPavement(root, mesh, stone);
  trackside(root, assets, mesh);
  landscape(root, assets, stone);
  skyline(root);
  venue(assets);
  assets.finish();
  root.addEventListener('removed', () => stone.dispose());
  return { track };
}
