import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { defaultDesign } from '../src/render/designs/catalog.js';

register('./three-loader.mjs', import.meta.url);
const { Group, PerspectiveCamera } = await import('three');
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
test('each eligible rival has two progressively lighter shells with working rear lights', () => {
  for (const [id,index] of Object.entries(defaultDesign)) {
    const rig = buildDesign(id,index,{low:true,team});
    const data = rig.userData;
    try {
      const far = distantDesign(data);
      if (id === 'porsche' || id === 'aston') {
        assert.equal(hasRivalShells(id),false);
        assert.equal(far.children[0].material,data.paint);
        assert.ok(far.children.every(part => part.castShadow));
        continue;
      }
      assert.equal(hasRivalShells(id),true);
      const mid = distantDesign(data,'mid');
      assert.ok(triangles(mid) < triangles(rig) / 5,id);
      assert.ok(triangles(far) < triangles(mid) * .75,id);
      for (const model of [mid,far]) {
        assert.equal(model.children.length,2);
        assert.equal(model.children[1].material,data.rearLight.material);
        assert.equal(model.children[0].castShadow,model === mid);
        for (const part of model.children) {
          assert.ok(part.geometry.attributes.position.array.every(Number.isFinite),id);
        }
      }
    } finally { data.dispose(); }
  }
});

test('two drivers share geometry but keep their colours, lights and moving parts separate', () => {
  const a = buildDesign('f1',defaultDesign.f1,{low:true,team}).userData;
  const b = buildDesign('f1',defaultDesign.f1,{low:true,team:{color:'#128bcd',color2:'#aabbcc'}}).userData;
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
  fitRival(mesh,new Group(),new Group());
  return {mesh,e:{}};
}

test('graphics presets switch live and respect zoom and hysteresis', () => {
  const camera = new PerspectiveCamera(60,1,.1,2000);
  const cars = [-15,-25,-40,-65,-100,-400,-600,-900].map(rival);
  const levels = ranges => {
    prepareRivals(cars,camera,ranges);
    return cars.map(({mesh}) => {
      const {group,detail,mid,far} = mesh.userData.rival;
      if (!group.visible) return -1;
      const models = [detail,mid,far];
      assert.equal(models.filter(part=>part.visible).length,1);
      return models.findIndex(part=>part.visible);
    });
  };
  assert.deepEqual(levels(RIVAL_RANGES.low), [1,1,2,2,2,-1,-1,-1]);
  assert.deepEqual(levels(RIVAL_RANGES.med), [0,1,1,2,2,2,-1,-1]);
  assert.deepEqual(levels(RIVAL_RANGES.high),[0,0,1,1,2,2,2,-1]);
  camera.zoom = 2;
  camera.updateProjectionMatrix();
  assert.deepEqual(levels(RIVAL_RANGES.high),[0,0,0,1,1,2,2,2]);
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  const car = cars[0];
  for (const [distance,expected] of [[13,1],[11.6,1],[10,0],[11.6,0],[35,2],[32,2],[30,1]]) {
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
