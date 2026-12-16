import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';

registerThree();
const { BufferGeometry, Float32BufferAttribute, Group, Mesh } = await import('three');
const { Mirror, MIRROR_PRESETS } = await import('../src/render/mirror.js');

function fixture(centre) {
  const car = new Group();
  car.userData.cockpit = { rightMonitor: new Mesh() };
  const glass = (centre ? [-1, 1, 0] : [-1, 1]).map(side => {
    const mesh = new Mesh();
    car.add(mesh);
    return { side, mesh };
  });
  const mirror = new Mirror(null);
  mirror.setWings(glass);
  const draws = [];
  mirror.renderView = (scene, camera, target) => {
    assert.equal(car.visible, !centre || target === mirror.rt);
    draws.push(target.texture);
  };
  function step(strip, wings) {
    draws.length = 0;
    mirror.update(null, car, 0, 0, null, strip, wings);
    assert.ok(car.visible);
    assert.equal(new Set(draws).size, draws.length, 'a shared feed was drawn twice');
    return draws;
  }
  return { mirror, step };
}

// Counts are per 60 game frames after the entry frame primes every visible feed.
for (const [tier, gt, wing, hud] of [['low',20,20,30], ['med',24,30,40], ['high',30,40,60]]) {
  test(tier + ' doubles every rear feed and leaves regular reflection slots', () => {
    for (const [centre, strip, wings, counts] of [
      [true, false, true, [gt,gt,gt]],
      [true, true, true, [gt,gt,gt]],
      [false, false, true, [0,wing,wing]],
      [false, true, true, [hud,wing,wing]],
      [true, true, false, [hud,0,0]],
      [false, true, false, [hud,0,0]],
    ]) {
      const { mirror, step } = fixture(centre);
      mirror.configure(MIRROR_PRESETS[tier]);
      const feeds = [0,-1,1].map(side => mirror.texture(side));
      assert.deepEqual(new Set(step(strip,wings)), new Set(feeds.filter((_,i) => counts[i])));
      const total = [0,0,0], last = [0,0,0];
      let probe = 0;
      for (let frame=1; frame<=120; frame++) {
        const draws = step(strip,wings);
        if (centre) assert.ok(draws.length <= 2);
        for (const tex of draws) {
          const i = feeds.indexOf(tex);
          assert.ok(frame - last[i] <= Math.ceil(60 / counts[i]), 'late feed ' + i);
          last[i] = frame;
          total[i]++;
        }
        if (mirror.canProbe) {
          assert.ok(draws.length <= (tier === 'high' && !centre && strip ? 2 : 1));
          probe = frame;
        }
        assert.ok(frame - probe < 3, 'probe starved');
      }
      assert.deepEqual(total, counts.map(n => 2*n));
    }
  });
}

test('changing graphics keeps the bound textures, resizes and primes every view', () => {
  const { mirror, step } = fixture(true);
  const rear = mirror.rt.texture, left = mirror.texture(-1), right = mirror.texture(1);
  for (const preset of [MIRROR_PRESETS.low, MIRROR_PRESETS.med, MIRROR_PRESETS.high]) {
    mirror.configure(preset);
    assert.equal(mirror.quad.material.map, rear);
    assert.equal(mirror.rt.samples, 0);
    assert.equal(rear.image.width, 4 * rear.image.height);
    assert.equal(mirror.texture(-1), left);
    assert.equal(mirror.texture(1), right);
    assert.equal(right.image.height, preset.monitorHeight);
    assert.ok(right.image.height > left.image.height);
    for (const {camera} of mirror.wings) assert.equal(camera.far, preset.far);
    assert.equal(step(false,true).length, 3);
    assert.equal(mirror.canProbe, false);
  }
  step(true,false);
  assert.ok(step(false,true).includes(left));
  mirror.reset();
  assert.equal(step(false,true).length, 3);
  assert.equal(right.image.width, 392);
});

test('wing culling keeps triangles crossing the image and restores the main mesh on error', () => {
  const car = new Group(), glass = new Mesh(), geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    -2,0,0,  -2,.2,0, -2,0,.1,  // inside
    -2,0,9,  -2,.1,9, -2,.1,10, // all beyond one edge
    -2,0,-9, -2,0,9,  -2,7,0,   // spans the view with no vertex inside
  ], 3));
  // Repeat the faces to exercise the large-panel path.
  geometry.setIndex(Array.from({length: 9000}, (_,i) => i % 9));
  const panel = new Mesh(geometry);
  car.add(panel, glass);
  car.userData = { cockpit: {wingToe: 0}, fixedPanels: [panel] };
  car.position.set(200, 8, 54);
  car.rotation.set(.06, 1.6, -.04);
  const mirror = new Mirror(null);
  mirror.setWings([{mesh: glass, side: 1}]);
  car.rotation.y += 1;
  const [{clipped}] = mirror.wings[0].panels;
  assert.equal(clipped.attributes.position, geometry.attributes.position);
  assert.equal(clipped.index.count, 6000);
  assert.deepEqual([...clipped.index.array.slice(0, 6)], [0,1,2,6,7,8]);
  let disposed = 0;
  clipped.addEventListener('dispose', () => disposed++);
  mirror.configure(MIRROR_PRESETS.low);
  mirror.renderView = () => {
    assert.equal(panel.geometry, clipped);
    throw Error('render interrupted');
  };
  assert.throws(() => mirror.update(null, car, 0), /render interrupted/);
  assert.equal(panel.geometry, geometry);
  assert.equal(geometry.index.count, 9000);
  assert.equal(disposed, 0);
  mirror.setWings(null);
  assert.equal(disposed, 1);
});
