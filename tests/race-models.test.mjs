import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as nodeModule from 'node:module';
import { CARS, defaultDesign } from '../src/render/designs/catalog.js';
import { CLASSES, VEHICLES, carParams, roomVehicle, rivalVehicle, vehicleId } from '../src/sim/vehicles.js';
import { voiceFor } from '../src/sound/voices.js';

test('the racing models load with the game import map', {
  skip: !nodeModule.registerHooks && 'Import map resolution needs Node 22.15 or newer',
}, async t => {
  const page = new URL('../index.html', import.meta.url);
  const html = readFileSync(page, 'utf8');
  const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
  const hooks = nodeModule.registerHooks({
    resolve(specifier, context, next) {
      const key = Object.keys(imports).find(k => k === specifier || (k.endsWith('/') && specifier.startsWith(k)));
      if (!key) return next(specifier, context);
      return { shortCircuit: true, url: new URL(imports[key] + specifier.slice(key.length), page).href };
    },
  });
  t.after(() => hooks.deregister());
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
  await t.test('FB candidate 2 uses the full fourth front wing at the same nose mounts', async () => {
    const { noseWing } = await import('../src/render/designs/formula-revision.js');
    const { workshop } = await import('../src/render/designs/surfaces.js');
    const wing = variant => {
      const k=workshop(CARS.formB.options[variant].slice(1,4),true,8,'APEX');
      noseWing(k,{id:'formB',variant,a:carParams('formB').a},2.34,.28);
      const parts=Array.from(k.flush().values(),mesh=>mesh.geometry.attributes.position.array);
      k.dispose();
      return parts;
    };
    const selected=wing(1);
    assert.deepEqual(selected,wing(3));
    assert.notDeepEqual(selected,wing(0));
  });
  await t.test('the 911 hood falls to the lamps and the body tapers behind the rear axle', async () => {
    const { falkeShell }=await import('../src/render/designs/gt-falke.js');
    const {a,b}=carParams('falke');
    for(const variant of CARS.falke.options.keys()) {
      const shell=falkeShell({a,b,variant});
      for(const z of [.59,.71,.824]) {
        let height=shell.hood(a,z)[1];
        for(let step=1;step<=80;step++) {
          const next=shell.hood(a+(shell.nose-a)*step/80,z)[1];
          assert.ok(next<=height+.00001,'secondary hump ahead of the front axle');
          height=next;
        }
      }
      const widthAt=x=>shell.top(x,1)[2];
      assert.ok(widthAt(0)>.94*widthAt(-b),'pinched waist');
      assert.ok(widthAt(shell.tail)<widthAt(-b)-.066,'square tail');
      assert.ok(shell.face(false,.8,.62)[0]>shell.face(false,0,.62)[0]+.09,'flat rear corners');
    }
  });
  await t.test('prototype fins and their trim clear the leading edge of the rear wing', async () => {
    const { prototype }=await import('../src/render/designs/prototype.js');
    const { workshop }=await import('../src/render/designs/surfaces.js');
    for(const id of ['proto1','proto2']) for(const variant of CARS[id].options.keys()) {
      const {family,source,tab,number,options}=CARS[id], {a,b}=carParams(id);
      const k=workshop(options[variant].slice(1,4),true,number,'APEX');
      try {
        prototype(k,{a,b,id,tab,family,variant,index:source,radius:id==='proto1'?.347:.333});
        const meshes=k.flush();
        // Use the actual vertices at the center of the car, above the deck.
        const center=material=>{
          const positions=meshes.get(material).geometry.attributes.position;
          const points=[];
          for(let i=0;i<positions.count;i++) {
            if(Math.abs(positions.getZ(i))<.03 && positions.getX(i)<-b && positions.getY(i)>.8)
              points.push([positions.getX(i),positions.getY(i)]);
          }
          return points;
        };
        const wing=center(k.m.carbon);
        const front=Math.max(...wing.map(([x])=>x)), bottom=Math.min(...wing.map(([,y])=>y));
        const fin=[...center(k.m.paint),...center(k.m.trim),...center(k.m.accent)].filter(([,y])=>y>=bottom-.02);
        assert.ok(wing.length && fin.length);
        assert.ok(fin.every(([x])=>x>front+.02),id+' candidate '+(variant+1));
      } finally { k.dispose(); }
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
  assert.deepEqual(defaultDesign,{formA:2,formB:1,proto1:2,proto2:1,falke:2,marlow:2,volante:1,ashford:2});
  assert.deepEqual(Object.values(CARS).map(car=>car.source ?? car.preferred),[0,3,3,2,2,2,3,2]);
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
  assert.equal(voiceFor('proto1', {}).id, 'proto6-stint');
  assert.equal(p2.ersP, 0);
  assert.equal(p2.gears.length, 6);
  assert.equal(voiceFor('proto2', {}).id, 'gk428-onboard');
});
