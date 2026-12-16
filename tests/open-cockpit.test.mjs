import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { TEAMS } from '../src/teams.js';

registerThree();
const { Vector3 } = await import('three');
const { buildCar } = await import('../src/render/carmodel.js');
const { showModel } = await import('../showroom/models.js');

globalThis.document = mockDocument();
globalThis.Path2D = class {};

for (const id of ['formA','formB']) {
  test(id+' leaves the space above the steering wheel clear in races and the showroom',()=>{
    const point = new Vector3();
    for (const [view,build] of Object.entries({
      player:()=>buildCar(TEAMS[3],8,'#ffd400',id),
      rival:()=>buildCar(TEAMS[3],8,'#ffd400',id,true),
      showroom:()=>showModel(id),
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
