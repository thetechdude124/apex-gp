import { buildDesign } from '../src/render/designs/index.js';
import { defaultDesign } from '../src/render/designs/catalog.js';

// Use the same body as buildCar. Changing the finish never selects another design.
export function showModel(id,{clay,onboard,livery,wear}={}) {
  return buildDesign(id,defaultDesign[id],{clay,onboard,livery,...wear,compound:id==='formA'?'#ffda25':undefined});
}
