import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { VEHICLES } from '../src/sim/vehicles.js';
import { TEAMS } from '../src/teams.js';

registerThree();
// Full-detail cars paint carbon weave and lettering on canvases: a do-nothing 2D context will do.

globalThis.document ??= mockDocument();
globalThis.Path2D ??= class {}; // SF21 vector artwork, consumed by the same canvas mock.
const { buildDesign } = await import('../src/render/designs/index.js');
const { defaultDesign } = await import('../src/render/designs/catalog.js');
const { STYLES } = await import('../src/render/designs/teamlivery.js');

test('every team has a livery design the paint shader knows', () => {
  for (const team of TEAMS) assert.ok(STYLES.includes(team.livery.style), team.name);
  assert.equal(new Set(TEAMS.map((t) => t.livery.style)).size, TEAMS.length);
});

test('rivals and the player wear their team livery on the body and on every distant shell', () => {
  for (const id of Object.keys(VEHICLES)) {
    for (const [k, team] of TEAMS.slice(0, 3).entries()) {
      const rig = buildDesign(id, defaultDesign[id], { low: true, team, number: 10 + k });
      const { paint, shellMaterial } = rig.userData;
      for (const mat of [paint, shellMaterial]) {
        const u = mat.userData.livery;
        assert.ok(u, id + ' ' + team.name);
        assert.equal(u.livStyle.value, STYLES.indexOf(team.livery.style));
        assert.ok(u.livFrame.value.y > 1.5 && u.livFrame.value.w > .3 && u.livHalf.value > .5, id + ' frame');
        assert.equal(typeof mat.onBeforeCompile, 'function');
        const shader = {
          uniforms: {},
          vertexShader: '#include <common>\n#include <begin_vertex>',
          fragmentShader: '#include <common>\n#include <color_fragment>',
        };
        mat.onBeforeCompile(shader);
        assert.equal(shader.uniforms.livStyle, u.livStyle, id + ' uniform');
        assert.ok(shader.uniforms.livDecal?.value, id + ' decal uniform');
        assert.match(shader.vertexShader, /vLivP/, id + ' vertex hook');
        assert.match(shader.fragmentShader, /livPaint\(/, id + ' fragment hook');
        if (mat === shellMaterial) assert.match(shader.fragmentShader, /vMapUv\.x/, id + ' shell hook');
      }
      assert.equal(shellMaterial.userData.liveryShell, true);
      rig.userData.dispose();
    }
    const player = buildDesign(id, defaultDesign[id], { team: TEAMS[4], number: 9 });
    assert.ok(player.userData.paint.userData.livery, id + ' player');
    player.userData.dispose();
  }
});

for (const id of ['falke', 'marlow']) test(id + ' keeps a chosen finish on the player car', () => {
  const car = buildDesign(id, defaultDesign[id], { team: TEAMS[0], number: 4, livery: 1 });
  assert.equal(car.userData.paint.userData.livery, undefined);
  car.userData.dispose();
});

test('the Dallara F2 2024 keeps its launch dimensions, camera positions and hinged DRS across presets', async () => {
  const { Box3, Vector3 } = await import('three');
  const { vehicleId, vehicleSlug, carParams } = await import('../src/sim/vehicles.js');
  assert.equal(vehicleId('f2'),'formB');
  assert.equal(vehicleSlug('formB'),'f2');
  assert.equal(VEHICLES.formB.name,'Kitewake Cadet');
  assert.equal(carParams('formB').L,3.13); // historical simulation and replay wheelbase
  for (const fine of [1,.62,.5,0]) {
    const car=buildDesign('formB',defaultDesign.formB,{low:!fine,fine,team:TEAMS[3],number:6});
    try {
      const { wheels, flapPivot, mirrors, driverEye, pod, paint }=car.userData;
      const bounds=new Box3().setFromObject(car,true);
      const {x,z}=bounds.getSize(new Vector3());
      assert.ok(Math.abs(x-5.284)<.001 && Math.abs(z-1.9)<.001 && Math.abs(bounds.max.y-1.097)<.001);
      assert.ok(Math.abs(bounds.min.y)<.001);
      assert.ok(Math.abs(wheels[0].steer.position.x-wheels[2].steer.position.x-3.135)<1e-5);
      assert.equal(mirrors.length,2);
      assert.ok(driverEye[1]>.8 && driverEye[1]<.85 && pod[1]>bounds.max.y);
      assert.ok(paint.userData.livery.livNum.value.x<0, 'number must sit aft of the rear axle');
      assert.equal(flapPivot.children.length,fine ? 2 : 1);
      const before=new Box3().setFromObject(flapPivot,true);
      flapPivot.rotation.z=.46;
      const after=new Box3().setFromObject(flapPivot,true);
      assert.ok(after.min.y>before.min.y && after.min.x>bounds.min.x);
      assert.ok(after.max.y<bounds.max.y);
    } finally { car.userData.dispose(); }
  }
});
