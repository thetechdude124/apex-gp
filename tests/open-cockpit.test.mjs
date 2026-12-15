import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { TEAMS } from '../src/teams.js';
import { CURRENT, PREVIOUS } from '../showroom/catalog.js';

register('./three-loader.mjs', import.meta.url);
const { Vector3 } = await import('three');
const { buildCar } = await import('../src/render/carmodel.js');
const { showModel } = await import('../showroom/models.js');
const ctx = new Proxy({createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};}},
  {get:(o,k)=>k in o ? o[k] : ()=>ctx});
globalThis.document = {createElement:()=>({getContext:()=>ctx})};
globalThis.Path2D = class {};

for (const id of ['formA','formB']) {
  test(id+' leaves the space above the steering wheel clear in races and both showroom versions',()=>{
    const point = new Vector3();
    for (const [view,build] of Object.entries({
      player:()=>buildCar(TEAMS[3],8,'#ffd400',id),
      rival:()=>buildCar(TEAMS[3],8,'#ffd400',id,true),
      current:()=>showModel(id,CURRENT),
      previous:()=>showModel(id,PREVIOUS),
    })) {
      const car=build();
      try {
        car.updateMatrixWorld(true);
        // The post and rails used to be merged into other meshes. Inspect
        // actual vertices, including the inactive levels of detail.
        car.traverse(part=>{
          if (!part.isMesh) return;
          const pos=part.geometry.attributes.position;
          for (let i=0;i<pos.count;i++) {
            point.fromBufferAttribute(pos,i).applyMatrix4(part.matrixWorld);
            if (point.x>.55 && point.x<1.03 && point.y>.76 && Math.abs(point.z)<.32)
              assert.fail(view+' has geometry over the cockpit at '+point.toArray());
          }
        });
      } finally { car.userData.dispose(); }
    }
  });
}
