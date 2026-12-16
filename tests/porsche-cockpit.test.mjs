import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { TEAMS } from '../src/teams.js';
import { carParams } from '../src/sim/vehicles.js';
import { Recorder } from '../src/replay.js';

register('./three-loader.mjs',import.meta.url);
const { readings } = await import('../src/render/designs/porsche/instruments.js');
const { buildCar, fitShowroomDriver } = await import('../src/render/carmodel.js');
const { showModel } = await import('../showroom/models.js');
const { DynamicDrawUsage, PerspectiveCamera, Quaternion, Vector3 } = await import('three');

// Exercise real meshes and texture uploads with the same canvas stub as livery.test.
const ctx = new Proxy({ measureText:s=>({width:7*String(s).length}), createImageData(w,h) { return {data:new Uint8ClampedArray(w*h*4)}; } },
  { get:(o,k) => k in o ? o[k] : () => ctx });
globalThis.document = {createElement:()=>({getContext:()=>ctx})};

function drive() {
  const body = { p:carParams('falke'), rpm:8120, gear:4, speed(){return this.vx;},
    vx:56, compound:'S', tyreWear:.17, wheelAng:0, psi:0, delta:0 };
  const entry = { body, input:{throttle:.85,brake:0}, idx:31, lap:2, pos:4,
    lapStart:20, lapValid:true, bestTrace:[0,2,3,4.25] };
  const race = {time:24, entries:[entry], mode:'race', laps:5, pitLimit:true,
    T:{pit:{speed:60/3.6},ds:4},pitEntryDistance:()=>null};
  return {race,entry,body};
}

test('911 dash tracks shifts, lap timing, the active limiter and both pedals',()=>{
  const {race,entry,body} = drive();
  assert.deepEqual(readings(race,entry),{
    gear:4,speed:202,rpm:8120,leds:15,shift:true,throttle:17,brake:0,
    session:'P4   L2',compound:'S',tyre:'83%',status:'-0.25',
  });
  body.gear=6;
  assert.equal(readings(race,entry).shift,false);
  race.mode='trial';
  entry.lapValid=false;
  assert.equal(readings(race,entry).status,'INVALID');
  entry.lapStart=null;
  entry.lap=0;
  entry.input={brake:.7};
  body.gear=-1;
  body.rpm=body.p.rpmIdle;
  body.vx=5;
  const out=readings(race,entry);
  assert.equal(out.session,'TT   OUT');
  assert.equal(out.gear,'R');
  assert.equal(out.leds,0);
  assert.equal(out.brake,14);
  assert.equal(out.status,'');
  race.pitEntryDistance=()=>30;
  assert.equal(readings(race,entry).status,'PIT 60');
  race.pitLimit=false;
  assert.equal(readings(race,entry).status,'');
  body.gear=0;
  assert.equal(readings(race,entry).gear,'N');
});

test('replay gear is discrete and shares the existing compound and pit flags',()=>{
  const {race,entry,body}=drive(), recorder=new Recorder(1);
  for(const gear of [-1,0,1,4,6,8]) {
    body.gear=gear;
    entry.pit=gear===1?{}:null;
    race.time++;
    recorder.sample(race,1);
  }
  for(const [i,gear] of [-1,0,1,4,6].entries()) {
    recorder.apply(race,recorder.start+i+.8,.05);
    assert.equal(body.gear,gear);
    assert.equal(entry.replayPit,gear===1);
    assert.equal(entry.replayCompound,'S');
    assert.equal(readings(race,entry,true).session,'REPLAY');
    assert.equal(readings(race,entry,true).status,'');
  }
  recorder.apply(race,recorder.start+recorder.duration,0);
  assert.equal(body.gear,8);
});

test('the player screen stays on the column and only uploads changed readings',()=>{
  const car=buildCar(TEAMS[0],92,'#fff','falke',false,1,.5);
  const {cockpit,screen,steeringWheel,wiper,dispose}=car.userData;
  try {
    // The right mirror itself is beyond the default camera. Check that the
    // whole monitor fits inside a laptop view and stays fixed under steering.
    const monitor=cockpit.rightMonitor;
    const eye=new Vector3(...car.userData.eye);
    const camera=new PerspectiveCamera(68,16/10,.12,700);
    camera.position.copy(eye);
    camera.lookAt(20,-1.16,eye.z);
    camera.updateMatrixWorld();
    monitor.updateWorldMatrix(true,false);
    const center=monitor.getWorldPosition(new Vector3());
    const corners=monitor.geometry.attributes.position;
    for(let i=0;i<corners.count;i++) {
      const point=new Vector3().fromBufferAttribute(corners,i).applyMatrix4(monitor.matrixWorld).project(camera);
      assert.ok(point.x>0 && point.x<1 && point.y<0 && point.y>-.8,point.toArray().join(','));
    }
    const initial=screen.getWorldPosition(new Vector3());
    const orientation=screen.getWorldQuaternion(new Quaternion());
    steeringWheel.rotation.x=1.1;
    assert.ok(initial.distanceTo(screen.getWorldPosition(new Vector3()))<1e-8);
    assert.ok(orientation.angleTo(screen.getWorldQuaternion(new Quaternion()))<1e-6);
    assert.ok(center.distanceTo(monitor.getWorldPosition(new Vector3()))<1e-8);
    assert.equal(screen,cockpit.screen);
    const {race,entry,body}=drive();
    cockpit.update(race,entry,false,false,1/60);
    const map=screen.material.map, version=map.version;
    cockpit.update(race,entry,false,false,1/60);
    assert.equal(map.version,version);
    body.gear++;
    cockpit.update(race,entry,false,false,1/60);
    assert.equal(map.version,version+1);
    const blade=car.children.find(c=>c.geometry?.attributes.position.usage===DynamicDrawUsage);
    const pos=blade.geometry.attributes.position, parked=pos.array.slice();
    wiper(.3,1,true);
    assert.notDeepEqual(pos.array,parked);
    assert.ok(pos.array.every(Number.isFinite));
    for(let i=0;i<40;i++) wiper(.05,0,true);
    assert.deepEqual(pos.array,parked);
  } finally { dispose(); }
  const rival=buildCar(TEAMS[0],91,'#fff','falke',true);
  try {
    assert.ok(!rival.userData.cockpit && !rival.userData.wiper);
  } finally { rival.userData.dispose(); }
});

test('the showroom fits the 911 RSR with a sampled display and three mirrors',()=>{
  const car=showModel('falke',{onboard:true});
  const data=car.userData;
  try {
    assert.equal(car.name,'Flintmere Quill');
    if(!data.driver) fitShowroomDriver(car,TEAMS[0],null);
    assert.ok(data.cockpit.screen.material.map.isCanvasTexture);
    assert.ok(data.cockpit.rightMonitor.isMesh);
    assert.equal(data.mirrors.length,3);
    car.traverse(part=>{
      if(part.geometry) assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
    });
  } finally { data.dispose(); }
});

test('the showroom gives the 911 its own wing-mirror cameras, shared with the right monitor',async()=>{
  const { Studio } = await import('../showroom/studio.js');
  const car=showModel('falke',{onboard:true});
  const data=car.userData;
  const body=[], fixed=[-1,0,1].map(()=>({}));
  const renderer={setRenderTarget(){},clear(){},render(scene){ if(scene===car) body.push(scene); }};
  const studio=Object.assign(Object.create(Studio.prototype),{renderer,scene:car,track:{},ground:{},display:null,
    reflections:fixed,driverCamera:new PerspectiveCamera(),view:'cockpit',yaw:0,lift:-10.5,zoom:1});
  try {
    studio.driverView(car,'falke',1600,900);
    assert.equal(studio.wingCar,car);
    const wings=data.mirrors.filter(m=>m.side), centre=data.mirrors.find(m=>!m.side);
    assert.equal(wings.length,2);
    // Each glass has its own view from its own origin; the centre mirror keeps the rear camera.
    assert.equal(centre.mesh.material,fixed[1]);
    assert.ok(wings.every(({mesh})=>mesh.material.map?.isRenderTargetTexture && !fixed.includes(mesh.material)));
    assert.notEqual(wings[0].mesh.material,wings[1].mesh.material);
    assert.equal(data.cockpit.rightMonitor.material,wings.find(m=>m.side>0).mesh.material);
    // Like the game's cabin mirrors, the car itself is left out of them.
    assert.equal(body.length,0);
    assert.ok(data.mirrors.every(m=>m.mesh.visible) && data.cockpit.rightMonitor.visible);
  } finally {
    for(const view of studio.wingTargets ?? []) { view.target.dispose(); view.material.dispose(); }
    data.dispose();
  }
});
