import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { carParams } from '../src/sim/vehicles.js';
import { TEAMS } from '../src/teams.js';

register('./three-loader.mjs',import.meta.url);
const { buildCar, fitShowroomDriver } = await import('../src/render/carmodel.js');
const { showModel } = await import('../showroom/models.js');
const { Mirror } = await import('../src/render/mirror.js');
const { telemetry } = await import('../src/render/designs/cadillac/instruments.js');
const { cadillacFov } = await import('../src/render/designs/cadillac/cockpit.js');
const { PerspectiveCamera, Vector3, Raycaster } = await import('three');

const ctx = new Proxy({measureText:s=>({width:7*String(s).length}), createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};}},
  {get:(o,k)=> k in o ? o[k] : () => ctx});
globalThis.document = {createElement:()=>({getContext:()=>ctx})};
globalThis.Path2D = class {};
const player=()=>buildCar(TEAMS[0],2,'#fff','proto1',false,1,.52);

function runData() {
  const body={p:carParams('proto1'),rpm:7822,gear:5,speed:()=>60,compound:'M',tyreWear:.27,ers:4.4e6};
  const entry={body,idx:15,lap:4,pos:3,lapStart:18.8,lapValid:true,input:{throttle:.55,brake:.25}};
  const race={mode:'race',laps:10,time:81.25,flagAt:()=>null};
  return {body,entry,race};
}

test('Cadillac DDU reads the powertrain, pedal traces, lap clock, delta and race control',()=>{
  const {body,entry,race}=runData();
  const read=()=>telemetry(race,entry);
  const d=read();
  assert.deepEqual([d.speed,d.rpm,d.gear,d.throttle,d.brake,d.time,d.compound,d.tyre,d.charge],
    [216,7820,5,11,5,'1:02.4','M','73%','80%']);
  assert.equal(d.value,'4.40 MJ');
  body.deploying=true;
  assert.equal(read().title,'DEPLOY');
  body.deploying=false; body.harvest=.3;
  assert.equal(read().title,'REGEN');
  entry.bestTrace=[0,63];
  assert.equal(read().value,'-0.55');
  body.rpm=8540;
  assert.equal(read().leds,12);
  assert.equal(read().shift,true);
  const lit=read().flash;
  race.time+=1/9;
  assert.notEqual(read().flash,lit);
  body.gear=7;
  assert.equal(read().shift,false);
  body.lockF=true;
  assert.equal(read().warning,'LOCK');
  body.tyreWear=.87;
  assert.equal(read().warning,'TYRES');
  entry.lapValid=false;
  assert.equal(read().warning,'INVALID');
  race.pitLimit=true; race.T={pit:{speed:60/3.6}}; entry.pit={limiter:true};
  assert.equal(read().warning,'PIT 60');
  assert.equal(read().shift,true);
  race.flagAt=()=> 'yellow';
  assert.equal(read().warning,'YELLOW');
  race.flagAt=()=> 'sc';
  assert.equal(read().warning,'SAFETY CAR');
  entry.replayCompound='W'; body.gear=-1;
  const r=telemetry(race,entry,true);
  assert.deepEqual([r.gear,r.time,r.charge,r.compound,r.tyre,r.warning,r.title,r.shift],
    ['R','REPLAY','–','W','','','REPLAY',false]);
});

test('Cadillac wheel actuates each finger and paddle, dims at night and caches independent displays',()=>{
  const car=player();
  const {cockpit,screen,steeringWheel,dispose}=car.userData;
  const {body,race,entry}=runData();
  const update=(dt=1/60,night=false)=>cockpit.update(race,entry,false,night,dt);
  const [left,right]=screen.parent.children.filter(o=>o.isGroup);
  const maps=[screen,cockpit.status,cockpit.lights].map(o=>o.material.map);
  const versions=()=>maps.map(m=>m.version);
  let released=0;
  for(const map of maps) map.addEventListener('dispose',()=>released++);
  try {
    assert.equal(cockpit.screen,screen);
    assert.equal(screen.parent.parent,steeringWheel);
    update();
    const initial=versions(),day=screen.material.color.r;
    update(1/60,true);
    assert.ok(screen.material.color.r<day);
    assert.deepEqual(versions(),initial);
    entry.input.brake=1;
    // Readings other than the gear wait for the next 30 Hz instrument tick.
    update(1/240);
    assert.deepEqual(versions(),initial);
    update(1/30);
    assert.deepEqual(versions(),[initial[0]+1,...initial.slice(1)]);
    body.gear++;
    update();
    assert.ok(right.rotation.y<0 && left.rotation.y===0);
    update(.35);
    assert.ok(Math.abs(right.rotation.y)<.001);
    body.gear--; update();
    assert.ok(left.rotation.y>0);
    race.flagAt=()=> 'yellow'; update(1/30);
    assert.equal(maps[1].version,initial[1]+1);
    body.rpm=8490; update(1/30);
    assert.equal(maps[2].version,initial[2]+1);
  } finally { dispose(); }
  assert.equal(released,3);
});

test('Cadillac display sightlines clear both forearms, dash and column through full lock',()=>{
  const car=player(), {cockpit,screen,steeringWheel,driver,eye,dispose}=car.userData;
  driver.visible=false;
  const ray=new Raycaster();
  const panels=[cockpit.rightMonitor,cockpit.status,screen];
  const origin=m=>m.localToWorld(new Vector3());
  const fixed=panels.slice(0,2).map(origin);
  try {
    for(const angle of [-1.87,-1.6,-1,-.5,-.3,0,.3,.5,1,1.6,1.87]) {
      steeringWheel.rotation.x=angle;
      car.updateMatrixWorld(true);
      const parts=[];
      car.traverseVisible(o=>{ if(o.isMesh) {o.onBeforeRender(); parts.push(o);} });
      fixed.forEach((p,i)=>assert.ok(p.distanceTo(origin(panels[i]))<1e-7));
      for(const [aspect,x,y,z] of [[16/9,0,0,0],[4/3,.012,-.005,-.014],[16/10,-.006,.0025,.014]]) {
        const cam=new PerspectiveCamera(cockpit.fov(aspect),aspect,.12,700);
        cam.position.set(...eye).add(new Vector3(x,y,z));
        cam.lookAt(20,eye[1]+(20-eye[0])*Math.tan(cockpit.pitch*Math.PI/180),cam.position.z);
        cam.updateMatrixWorld();
        for(const [j,m] of panels.entries()) {
          const pos=m.geometry.attributes.position;
          const corners=Array.from({length:4},(_,i)=>new Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld));
          const middle=corners[0].clone().lerp(corners[3],.5);
          for(const pt of [...corners,middle]) {
            pt.lerp(middle,.035);
            const p=pt.clone().project(cam);
            const reason=[j,angle,aspect,p.x,p.y].join(', ');
            assert.ok(Math.abs(p.x)<1 && p.y<0 && p.y>-1,reason);
            ray.set(cam.position,pt.sub(cam.position).normalize());
            ray.near=cam.near;
            assert.ok(ray.intersectObjects(parts,false)[0]?.object===m,'Blocked panel '+reason);
          }
        }
      }
    }
  } finally { dispose(); }
});

test('V-Series.R uses the right wing camera for the dashboard and leaves rival rigs light',()=>{
  const car=player(), mirror=new Mirror(null);
  const rival=buildCar(TEAMS[0],3,'#fff','proto1',true,1);
  try {
    assert.ok(!rival.userData.cockpit && !rival.userData.wiper);
    mirror.setWings(car.userData.mirrors);
    assert.equal(mirror.wings.length,2);
    assert.equal(mirror.hasCenter,false);
    assert.notEqual(mirror.texture(1),mirror.texture(-1));
    assert.equal(mirror.texture(1),mirror.wings.find(w=>w.side===1).target.texture);
    const panel=car.userData.cockpit.rightMonitor.geometry;
    panel.computeBoundingBox();
    const size=panel.boundingBox.getSize(new Vector3()), image=mirror.texture(1).image;
    assert.ok(Math.abs(size.x/size.y-image.width/image.height)<.0001);
  } finally {
    mirror.setWings(null); mirror.rt.dispose();
    car.userData.dispose(); rival.userData.dispose();
  }
});

test('Cadillac showroom fits the same wheel and fixed screen in each finish',()=>{
  for(let livery=0;livery<4;livery++) {
    const car=showModel('proto1',{livery,onboard:true});
    const data=car.userData;
    try {
      fitShowroomDriver(car,TEAMS[0]);
      assert.equal(data.livery,livery);
      assert.ok(data.cockpit.screen.material.map.isCanvasTexture);
      assert.ok(data.cockpit.rightMonitor.isMesh);
      assert.equal(data.mirrors.length,2);
      assert.equal(data.cockpit.fov(16/9),cadillacFov(68,16/9));
    } finally { data.dispose(); }
  }
});
