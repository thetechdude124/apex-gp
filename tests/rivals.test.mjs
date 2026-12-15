import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { defaultDesign } from '../src/render/designs/catalog.js';
import { VEHICLES } from '../src/sim/vehicles.js';

register('./three-loader.mjs', import.meta.url);
const { Box3, Group, PerspectiveCamera } = await import('three');
const { buildDesign, distantDesign, hasRivalShells } = await import('../src/render/designs/index.js');
const { fitRival, prepareRivals, RIVAL_RANGES } = await import('../src/render/rivals.js');

function triangles(group) {
  let total = 0;
  group.traverse(({geometry}) => {
    if (geometry) total += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  });
  return total;
}

const team = {color:'#a83322', color2:'#ffe15a'};
test('every race car has three progressively lighter shells with working rear lights', () => {
  for (const id of Object.keys(VEHICLES)) {
    const rig = buildDesign(id,defaultDesign[id],{low:true,team});
    const data = rig.userData;
    try {
      assert.equal(hasRivalShells(id),true);
      const mid = distantDesign(data,'mid'), far = distantDesign(data), tiny = distantDesign(data,'tiny');
      assert.ok(triangles(mid) < triangles(rig) / 5,id);
      assert.ok(triangles(far) < triangles(mid) * .75,id);
      assert.ok(triangles(tiny) < triangles(far) / 4 && triangles(tiny) < 1000,id);
      const reference = new Box3().setFromObject(rig,true);
      for (const model of [mid,far,tiny]) {
        assert.equal(model.children.length,2);
        assert.equal(model.children[0].material,data.shellMaterial);
        assert.equal(model.children[1].material,data.rearLight.material);
        assert.equal(model.children[0].castShadow,model === mid);
        const bounds = new Box3().setFromObject(model,true);
        for (const end of ['min','max']) {
          assert.ok(bounds[end].distanceTo(reference[end]) < .24,id+' silhouette');
        }
        const p = model.children[0].geometry.attributes.position;
        for (const {steer} of data.wheels) {
          const {x,z} = steer.position;
          let contact = false;
          for (let i=0; i<p.count; i++) {
            if (Math.abs(p.getX(i)-x)<.001 && Math.abs(p.getZ(i)-z)<.21 && Math.abs(p.getY(i))<.001) {
              contact = true;
              break;
            }
          }
          assert.ok(contact,id+' tyre contact');
        }
        for (const part of model.children) {
          for (const attr of Object.values(part.geometry.attributes)) {
            assert.ok(attr.array.every(Number.isFinite),id);
          }
        }
      }
    } finally { data.dispose(); }
  }
});

test('the 911 RSR light bar spans both quarters at every viewing distance', () => {
  const car = buildDesign('falke', defaultDesign.falke, {low:true});
  const data = car.userData;
  try {
    const lights = ['mid','far','tiny'].map(level => distantDesign(data,level).children[1]);
    for (const lamp of [data.rearLight,...lights]) {
      const p = lamp.geometry.attributes.position, span = [];
      for (let i = 0; i < p.count; i++) {
        assert.ok(p.getX(i) < -1.7 && p.getY(i) > .6, 'only rear LEDs should brighten under braking');
        if (p.getY(i) >= .65 && p.getY(i) < .73) span.push(p.getZ(i));
      }
      span.sort((a,b) => a-b);
      assert.ok(span[0] < -.9 && span.at(-1) > .9, 'light bar should wrap around the shoulders');
      assert.ok(span.every((z,i) => !i || z-span[i-1] < .2), 'missing centre section');
    }
  } finally { data.dispose(); }
});

test('the new GTs share all three shells while retaining each driver’s colours and braking', () => {
  for (const id of ['falke','ashford','volante']) {
    const a = buildDesign(id,defaultDesign[id],{low:true,team}).userData;
    const b = buildDesign(id,defaultDesign[id],{low:true,team:{color:'#128bcd',color2:'#aabbcc'}}).userData;
    try {
      assert.equal(a.wheels[0].disc.geometry,b.wheels[0].disc.geometry);
      assert.notEqual(a.wheels[0].steer,b.wheels[0].steer);
      if (id === 'volante' || id === 'ashford') {
        a.rainLight.material.emissiveIntensity = 9;
        assert.equal(b.rainLight.material.emissiveIntensity,0);
        assert.notEqual(a.rainLight.material,a.rearLight.material);
      }
      a.rearLight.material.emissiveIntensity = 5;
      for (const level of ['mid','far','tiny']) {
        const [body,lights] = distantDesign(a,level).children;
        const [other,otherLights] = distantDesign(b,level).children;
        assert.equal(body.geometry,other.geometry);
        assert.equal(lights.geometry,otherLights.geometry);
        assert.equal(lights.material.emissiveIntensity,5);
        assert.notEqual(otherLights.material.emissiveIntensity,5);
        assert.notEqual(body.material.map,other.material.map);
        assert.deepEqual([...other.material.map.image.data.slice(0,8)],[18,139,205,255,170,187,204,255]);
      }
    } finally { a.dispose(); b.dispose(); }
  }
});

test('two drivers share geometry but keep their colours, lights and moving parts separate', () => {
  const a = buildDesign('formA',defaultDesign.formA,{low:true,team}).userData;
  const b = buildDesign('formA',defaultDesign.formA,{low:true,team:{color:'#128bcd',color2:'#aabbcc'}}).userData;
  const first = distantDesign(a), second = distantDesign(b);
  assert.equal(first.children[0].geometry,second.children[0].geometry);
  assert.equal(a.wheels[0].disc.geometry,b.wheels[0].disc.geometry);
  assert.notEqual(a.wheels[0].disc.material,b.wheels[0].disc.material);
  assert.notEqual(a.rearLight.material,b.rearLight.material);
  assert.notEqual(a.flapPivot,b.flapPivot);
  assert.notEqual(a.mirrors[0].mesh,b.mirrors[0].mesh);
  a.wheels[0].steer.visible = false;
  assert.equal(b.wheels[0].steer.visible,true);
  assert.equal(a.paint.color.getHex(),0xa83322);
  assert.equal(b.paint.color.getHex(),0x128bcd);
  assert.deepEqual([...second.children[0].material.map.image.data.slice(0,8)], [18,139,205,255,170,187,204,255]);
  let released = false;
  first.children[0].geometry.addEventListener('dispose',()=>{released=true;});
  a.dispose();
  assert.equal(released,false);
  b.dispose();
});

function rival(z) {
  const mesh = new Group();
  mesh.position.z = z;
  mesh.add(new Group());
  fitRival(mesh,new Group(),new Group(),new Group());
  return {mesh,e:{}};
}

test('graphics presets switch live and respect zoom and hysteresis', () => {
  const camera = new PerspectiveCamera(60,1,.1,2000);
  const cars = [-15,-25,-40,-65,-100,-400,-600,-900].map(rival);
  const levels = ranges => {
    prepareRivals(cars,camera,ranges);
    return cars.map(({mesh}) => {
      const {group,detail,mid,far,tiny} = mesh.userData.rival;
      if (!group.visible) return -1;
      const models = [detail,mid,far,tiny];
      assert.equal(models.filter(part=>part.visible).length,1);
      return models.findIndex(part=>part.visible);
    });
  };
  assert.deepEqual(levels(RIVAL_RANGES.low), [1,1,2,2,3,-1,-1,-1]);
  assert.deepEqual(levels(RIVAL_RANGES.med), [0,1,1,2,2,3,-1,-1]);
  assert.deepEqual(levels(RIVAL_RANGES.high),[0,0,1,1,2,3,3,-1]);
  camera.zoom = 2;
  camera.updateProjectionMatrix();
  assert.deepEqual(levels(RIVAL_RANGES.high),[0,0,0,1,1,3,3,3]);
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  const car = cars[0];
  for (const [distance,expected] of [[13,1],[11.6,1],[10,0],[11.6,0],[35,2],[32,2],
    [79,3],[71,3],[69,2],[30,1]]) {
    car.mesh.position.z = -distance;
    assert.equal(levels(RIVAL_RANGES.low)[0],expected);
  }
  car.pitAnim = true;
  assert.equal(levels(RIVAL_RANGES.low)[0],0);
  car.pitAnim = false;
  car.wrecked = true;
  assert.equal(levels(RIVAL_RANGES.low)[0],0);
  prepareRivals(cars,camera,RIVAL_RANGES.low,false,cars[4].e);
  assert.equal(cars[4].mesh.userData.rival.detail.visible,true);
});

test('culling is per camera, keeps edge overlaps, and respects race visibility', () => {
  const front = new PerspectiveCamera(60,1,.1,2000);
  const mirror = new PerspectiveCamera(21,4,.6,700);
  mirror.lookAt(0,0,1);
  const cars = [-20,20,-20,-20,-20].map(rival);
  cars[2].mesh.position.x = 13; // centre outside, part of the car still in view
  cars[3].mesh.position.x = 23;
  cars[4].mesh.visible = false;
  const visible = () => cars.map(c=>c.mesh.userData.rival.group.visible);
  prepareRivals(cars,front,RIVAL_RANGES.low);
  assert.deepEqual(visible(),[true,false,true,false,false]);
  prepareRivals(cars,mirror,RIVAL_RANGES.low,true);
  assert.deepEqual(visible(),[false,true,false,false,false]);
  assert.equal(cars[1].mesh.userData.rival.far.visible,true);
  prepareRivals(cars,front,RIVAL_RANGES.low);
  assert.deepEqual(visible(),[true,false,true,false,false]);
  assert.deepEqual(cars.map(c=>c.mesh.visible),[true,true,true,true,false]);
});

test('only a visible close-up needs wheel animation, once across both cameras', () => {
  const camera = new PerspectiveCamera(60,1,.1,2000);
  const car = rival(-90);
  const r = car.mesh.userData.rival;
  let poses = 0;
  car.poseDetail = () => { poses++; };
  const draw = mirror => {
    prepareRivals([car],camera,RIVAL_RANGES.low,mirror);
    car.mesh.updateMatrixWorld(true);
  };
  draw(false);
  assert.equal(r.tiny.visible,true);
  assert.equal(r.detail.matrixWorld.elements[14],0);
  car.mesh.position.z = 12;
  draw(true);
  assert.equal(r.group.visible,false);
  assert.equal(poses,0);
  car.mesh.position.z = -5;
  draw(true);
  assert.equal(r.detail.matrixWorld.elements[14],-5);
  assert.equal(poses,1);
  draw(false);
  assert.equal(poses,1);
});

test('mirror history does not keep the main view on the coarser model', () => {
  const camera = new PerspectiveCamera(60,1,.1,2000);
  const car = rival(-73), r = car.mesh.userData.rival;
  // The ghost can be prepared for either camera without a simulation entry.
  delete car.e;
  prepareRivals([car],camera,RIVAL_RANGES.low,true);
  assert.equal(r.tiny.visible,true);
  prepareRivals([car],camera,RIVAL_RANGES.low);
  assert.equal(r.far.visible,true);
  assert.equal(r.mirrorLevel,3);
  assert.equal(r.mainLevel,2);
});

test('onboard cameras sit behind the headlight flares while the beam stays on', async t => {
  const { buildHeadlights } = await import('../src/render/headlights.js');
  const { Scene } = await import('three');
  // No DOM in the geometry tests. The flare map only needs gradient stops.
  const gradient = { addColorStop() {} };
  const ctx = { createRadialGradient: () => gradient, createLinearGradient: () => gradient, fillRect() {} };
  const old = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => { if (old) globalThis.document = old; else delete globalThis.document; });
  const scene = new Scene(), camera = new PerspectiveCamera();
  const mesh = buildDesign('proto2', defaultDesign.proto2, {low:true});
  const lights = buildHeadlights(scene, [{mesh}], {pool:1});
  try {
    const flares = mesh.children.filter(node => node.isSprite);
    assert.equal(flares.length, 2);
    for (const at of [mesh.userData.eye, mesh.userData.pod, [-6, 2, 0], [8, 2, 0]]) {
      camera.position.set(...at);
      lights.update(camera, mesh);
      assert.equal(scene.children.find(node => node.isSpotLight).intensity > 0, true);
      for (const sprite of flares) assert.equal(sprite.visible, at[0] > mesh.userData.lampAt[0]);
    }
  } finally { lights.dispose(); mesh.userData.dispose(); }
});
