import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { CARS, defaultDesign } from '../src/render/designs/catalog.js';
import { CLASSES, VEHICLES, carParams, roomVehicle, rivalVehicle, vehicleId } from '../src/sim/vehicles.js';
import { voiceFor } from '../src/sound/voices.js';

test('the racing models load with the game import map', async t => {
  const page = new URL('../index.html', import.meta.url);
  const html = readFileSync(page, 'utf8');
  const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  // Node 22.15+ resolves through the page's own import map. Older versions cannot, so they load the
  // same vendored Three.js through the loader the other suites use instead of skipping every subtest.
  const hooks = nodeModule.registerHooks ? nodeModule.registerHooks({
    resolve(specifier, context, next) {
      const key = Object.keys(imports).find(k => k === specifier || (k.endsWith('/') && specifier.startsWith(k)));
      if (!key) return next(specifier, context);
      return { shortCircuit: true, url: new URL(imports[key] + specifier.slice(key.length), page).href };
    },
  }) : (nodeModule.register('./three-loader.mjs', import.meta.url), null);
  t.after(() => hooks?.deregister());
  await t.test('all rival models have valid running gear, lights and camera anchors', async () => {
    const { buildDesign } = await import('../src/render/designs/index.js');
    for (const [id,car] of Object.entries(CARS)) for (const i of car.options.keys()) {
      const mesh = buildDesign(id,i,{low:true});
      const data = mesh.userData;
      try {
        assert.equal(data.wheels.length,4,mesh.name);
        assert.ok(data.rearLight,mesh.name);
        const eye = car.family==='formula' ? data.driverEye : data.eye;
        for(const anchor of [eye,data.pod,data.lampAt]) {
          assert.equal(anchor.length,3);
          assert.ok(anchor.every(Number.isFinite),mesh.name);
        }
        if(car.family==='formula') {
          assert.ok(!data.halo,mesh.name);
          assert.ok(eye[1]>.75 && eye[1]<.83,mesh.name);
        }
        mesh.traverse(part=>{
          if (part.geometry) assert.ok(part.geometry.attributes.position.array.every(Number.isFinite),mesh.name);
        });
      } finally { data.dispose(); }
    }
  });
  await t.test('AMG GT3 Evo retains its axle centres, tyre radii and body envelope across finishes', async () => {
    const { buildDesign } = await import('../src/render/designs/index.js');
    const { amgShell } = await import('../src/render/designs/amg/skin.js');
    const { tireHalfWidth } = await import('../src/render/designs/wheels.js');
    const car = carParams('mercedes');
    const shell = amgShell(car);
    const mm = metres => Math.round(metres * 1000);
    assert.equal(mm(car.L), 2630);
    assert.equal(mm(shell.roof[5]), 1238);
    assert.equal(mm(2 * tireHalfWidth({id:'mercedes'}, true)), 325);
    for (const livery of CARS.mercedes.options.keys()) {
      const model = buildDesign('mercedes', defaultDesign.mercedes, {low:true, livery});
      const data = model.userData;
      try {
        assert.equal(data.livery, livery);
        assert.ok(data.rainLight && data.rainLight.material !== data.rearLight.material);
        assert.equal('#' + data.paint.color.getHexString(), CARS.mercedes.options[livery][1]);
        const rimColor = [0x353b41, 0x41454c, 0x947846, 0x53565a][livery];
        for (const {steer, spin, front} of data.wheels) {
          assert.ok(spin.children.some(mesh => mesh.material.color.getHex() === rimColor),
            'AMG rim finish for livery ' + livery);
          assert.equal(steer.position.x, front ? car.a : -car.b);
          assert.equal(mm(steer.position.y * 2), front ? 680 : 705);
        }
        let min = Infinity, max = -Infinity, width = 0;
        model.traverse(part => {
          if (!part.geometry) return;
          const x = part.geometry.attributes.position;
          for (let j=0; j<x.count; j++) {
            // Include the fender returns and flicks. Mirrors sit above the shoulders.
            if (x.getY(j) < .8) width = Math.max(width, 2 * Math.abs(x.getZ(j)));
            min = Math.min(min, x.getX(j));
            max = Math.max(max, x.getX(j));
          }
        });
        assert.ok(Math.abs(mm(width) - 2049) <= 1, 'body width ' + mm(width));
        assert.ok(Math.abs(mm(max-min) - 4746) <= 1, 'splitter to rear wing ' + mm(max-min));
      } finally { data.dispose(); }
    }
  });
  await t.test('all active production designs have finite geometry, four wheels and valid envelopes', async () => {
    const { buildDesign } = await import('../src/render/designs/index.js');
    for (const id of Object.keys(CARS)) {
      const car = buildDesign(id, defaultDesign[id], { low: true });
      try {
        assert.equal(car.userData.wheels.length, 4, id);
        assert.ok(car.userData.mirrors.length >= 2, id);
        let minX = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = 0;
        car.traverse(o => {
          if (!o.geometry) return;
          const p = o.geometry.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
            assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), id);
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y); maxZ = Math.max(maxZ, Math.abs(z));
          }
        });
        assert.ok(maxX - minX > 4.0 && maxX - minX < 6.0, `${id} length ${(maxX - minX).toFixed(2)}`);
        assert.ok(maxZ * 2 > 1.7 && maxZ * 2 < 2.45, `${id} width ${(maxZ * 2).toFixed(2)}`);
        assert.ok(maxY > 0.85 && maxY < 1.45, `${id} height ${maxY.toFixed(2)}`);
      } finally { car.userData.dispose(); }
    }
  });
  await t.test('the center mirror uses the whole rear camera image', async () => {
    const { rearview } = await import('../src/render/designs/rearview.js');
    const { Group, MeshBasicMaterial, Vector3 } = await import('three');
    const parent=new Group(), mat=new MeshBasicMaterial(), owned=[mat];
    const { side,mesh }=rearview(parent,[.2,.89,-.28],mat,mat,g=>owned.push(g));
    assert.equal(side,0);
    assert.equal(mesh.parent.parent,parent);
    const {uv}=mesh.geometry.attributes;
    for(const axis of ['getX','getY']) {
      const values=Array.from({length:uv.count},(_,i)=>uv[axis](i));
      assert.ok(Math.abs(Math.min(...values))<1e-5 && Math.abs(1-Math.max(...values))<1e-5);
    }
    // A sloped windshield needs a shorter mount. The stem must meet the
    // actual attachment point and leave the glass in front of the driver.
    const anchor=[.51,1.02,-.18];
    const fitted=rearview(parent,[.2,.89,-.28],mat,mat,g=>owned.push(g),anchor);
    const stem=fitted.mesh.parent.children.find(m=>m.geometry.type==='CylinderGeometry');
    const tip=stem.localToWorld(new Vector3(0,stem.geometry.parameters.height/2,0));
    assert.ok(tip.distanceTo(new Vector3(...anchor))<1e-6);
    const center=fitted.mesh.getWorldPosition(new Vector3());
    assert.ok(center.x>.2 && center.x<anchor[0] && center.y<anchor[1]);
    for (const resource of owned) resource.dispose();
  });
});

test('the approved race models use the final GT bodies', () => {
  assert.deepEqual(defaultDesign,{formA:2,formB:1,proto1:2,proto2:1,falke:2,marlow:2,volante:1,ashford:2,mercedes:1});
  assert.deepEqual(Object.values(CARS).map(car=>car.source ?? car.preferred),[0,3,3,2,2,2,3,2,1]);
  assert.deepEqual(new Set(Object.keys(VEHICLES)), new Set(Object.keys(CARS)));
  assert.deepEqual(new Set(Object.keys(CLASSES)), new Set(Object.values(VEHICLES).map(v=>v.classId)));
});

test('P1 and P2 race in separate classes and both appear on mixed grids', () => {
  const field = new Set(Array.from({ length: 12 }, (_, i) => rivalVehicle(i, 'formA', true)));
  assert.ok(!Object.hasOwn(CLASSES, 'hybrid') && !Object.hasOwn(VEHICLES, 'hybrid'));
  assert.ok(!field.has('hybrid'));
  assert.equal(vehicleId('hybrid'), 'proto1');
  assert.equal(roomVehicle('hybrid', 'formA', 'mixed'), 'proto1');
  for (const id of ['proto1', 'proto2']) {
    assert.ok(field.has(id));
    assert.equal(vehicleId(id), id);
    assert.equal(rivalVehicle(0, id, false), id);
  }
  assert.equal(roomVehicle('proto2', 'proto1', 'single'), 'proto1');
  assert.equal(roomVehicle('proto2', 'proto1', 'mixed'), 'proto2');
  const p1 = carParams('proto1'), p2 = carParams('proto2');
  assert.equal(p1.ersP, 205e3);
  assert.equal(p1.ersCap, 5.5e6);
  assert.equal(p1.gears.length, 7);
  assert.equal(voiceFor('proto1', {}).id, 'lmc55r');
  assert.equal(p2.ersP, 0);
  assert.equal(p2.gears.length, 6);
  assert.equal(voiceFor('proto2', {}).id, 'gk428-onboard');
});

test('AMG is a fifth GT, including in class-locked rooms and AI fields', () => {
  assert.equal(vehicleId('amg'), 'mercedes');
  assert.equal(roomVehicle('mercedes', 'falke', 'single'), 'mercedes');
  assert.equal(roomVehicle('formA', 'mercedes', 'single'), 'mercedes');
  assert.equal(roomVehicle('mercedes', 'formA', 'mixed'), 'mercedes');
  const field = new Set(Array.from({length:5}, (_, i) => rivalVehicle(i, 'mercedes', false)));
  assert.deepEqual(field, new Set(['falke', 'ashford', 'marlow', 'volante', 'mercedes']));
});
