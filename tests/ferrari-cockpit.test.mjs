import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { TEAMS } from '../src/teams.js';
import { carParams } from '../src/sim/vehicles.js';

register('./three-loader.mjs', import.meta.url);
const { telemetry } = await import('../src/render/designs/296/instruments.js');
const { buildCar, fitShowroomDriver } = await import('../src/render/carmodel.js');
const { showModel } = await import('../showroom/models.js');
const { Mirror } = await import('../src/render/mirror.js');
const { DynamicDrawUsage, PerspectiveCamera, Raycaster, Vector3 } = await import('three');

const ctx = new Proxy({measureText:s=>({width:7*String(s).length}), createImageData(w,h) {return {data:new Uint8ClampedArray(w*h*4)};}},
  {get:(o,k) => k in o ? o[k] : () => ctx});
globalThis.document = {createElement:()=>({getContext:()=>ctx})};

function drive() {
  const body = {p:carParams('volante'),gear:4,rpm:7970,speed(){return this.vx;},
    vx:50,compound:'M',tyreWear:.18};
  const entry = {body,idx:10,pos:2,lap:3,lapStart:10,lapValid:true,bestTrace:[0,63.75],input:{throttle:.8}};
  const race = {time:73.5,mode:'race',laps:5,T:{pit:{speed:60/3.6}},pitLimit:true,pitEntryDistance:()=>null};
  return {body,entry,race};
}

test('296 Bosch channels include timed laps, tyres, pedals, shifts and priority warnings',()=>{
  const {body,entry,race}=drive();
  assert.deepEqual(telemetry(race,entry),{
    gear:4,speed:180,rpm:7970,leds:15,shift:true,throttle:16,brake:0,
    time:'1:03.5',status:'-0.25',session:'P2   L3',compound:'M',tyre:'82%',track:'DRY',
  });
  body.gear=6;
  assert.equal(telemetry(race,entry).shift,false);
  body.tyreWear=.95;
  assert.equal(telemetry(race,entry).status,'TYRES');
  body.spinR=true;
  assert.equal(telemetry(race,entry).status,'SLIP');
  body.spinR=false;
  body.lockF=true;
  entry.input={brake:.85};
  const braking=telemetry(race,entry);
  assert.equal(braking.status,'LOCK');
  assert.equal(braking.brake,17);
  assert.equal(braking.throttle,0);
  entry.lapValid=false;
  assert.equal(telemetry(race,entry).status,'INVALID');
  race.pitEntryDistance=()=>27;
  assert.equal(telemetry(race,entry).status,'SLOW');
  entry.pit={limiter:false};
  assert.equal(telemetry(race,entry).status,'INVALID');
  entry.pit.limiter=true;
  assert.equal(telemetry(race,entry).status,'SLOW');
  body.vx=race.T.pit.speed;
  assert.equal(telemetry(race,entry).status,'PIT 60');
  entry.replayCompound='W';
  const replay=telemetry(race,entry,true);
  assert.equal(replay.compound,'W');
  assert.equal(replay.status+replay.time+replay.tyre,'');
  entry.replayPit=true;
  assert.equal(telemetry(race,entry,true).status,'PIT');
  entry.lapStart=null;
  race.wetness=.88;
  assert.equal(telemetry(race,entry).time,'');
  assert.equal(telemetry(race,entry).track,'WET');
});

test('296 driver can see the complete LCD and right feed, including through the turn',()=>{
  const car=buildCar(TEAMS[0],296,'#fff','volante',false,1,.5);
  const {eye,cockpit,steeringWheel,driver,dispose}=car.userData;
  try {
    const {screen,rightMonitor}=cockpit;
    driver.visible=false;
    car.updateMatrixWorld(true);
    const camera=new PerspectiveCamera(68,16/9,.12,700);
    camera.position.set(...eye);
    camera.lookAt(20,eye[1]+(20-eye[0])*Math.tan(cockpit.pitch*Math.PI/180),eye[2]);
    camera.updateMatrixWorld();
    const meshes=[];
    car.traverseVisible(o=>{if(o.isMesh && o.material.visible) meshes.push(o);});
    const ray=new Raycaster(camera.position,new Vector3(),camera.near,1);
    for(const part of [screen,rightMonitor]) {
      const p=part.geometry.attributes.position;
      for(let i=0;i<p.count;i++) {
        const corner=new Vector3().fromBufferAttribute(p,i).applyMatrix4(part.matrixWorld);
        for(const aspect of [4/3,16/10,16/9]) {
          camera.aspect=aspect;
          camera.fov=cockpit.fov(aspect);
          camera.updateProjectionMatrix();
          const pixel=corner.clone().project(camera);
          assert.ok(Math.abs(pixel.x)<1 && pixel.y<.09 && pixel.y>-.8,pixel.toArray().join(','));
        }
        // Trace just inside the glass so a bevel cannot obscure the test.
        const target=corner.lerp(part.getWorldPosition(new Vector3()),.025);
        ray.ray.direction.subVectors(target,camera.position).normalize();
        const hit=ray.intersectObjects(meshes,false)[0];
        assert.ok(hit?.object===part,'dashboard trim occludes LCD at '+corner.toArray());
      }
    }
    // The worst case is the right wrist rising past the lower inner corner.
    const wristRay=new Vector3(-99,-45,2).applyMatrix4(rightMonitor.matrixWorld);
    ray.ray.direction.subVectors(wristRay,camera.position).normalize();
    ray.far=wristRay.distanceTo(camera.position);
    const fixed=screen.getWorldPosition(new Vector3());
    for(const turn of [-1.45,-.8,-.6,-.5,-.4,0,.4,1.45]) {
      steeringWheel.rotation.x=turn;
      car.updateMatrixWorld(true);
      assert.ok(screen.getWorldPosition(new Vector3()).distanceTo(fixed)<1e-9);
      assert.equal(ray.intersectObject(steeringWheel,true).length,0,'glove obscures RIGHT CAM at '+turn);
    }
  } finally {dispose();}
});

test('296 screen upload, night dimming, shifter movement and wiper parking',()=>{
  const car=buildCar(TEAMS[0],296,'#fff','volante',false,2,.62);
  const {cockpit,screen,steeringWheel,wiper,dispose}=car.userData;
  try {
    const {race,entry,body}=drive();
    const run=night=>cockpit.update(race,entry,false,night,1/60);
    run(false);
    const {map,color}=screen.material,version=map.version,day=color.r;
    run(true);
    assert.ok(color.r<day);
    assert.equal(map.version,version);
    body.gear++;
    run(true);
    assert.equal(map.version,version+1);
    const right=steeringWheel.children[0].children.find(p=>p.position.x===68);
    const pull=right.rotation.y;
    assert.ok(pull<0);
    run(true);
    assert.ok(Math.abs(right.rotation.y)<Math.abs(pull));
    const blade=car.children.find(c=>c.geometry?.attributes.position.usage===DynamicDrawUsage);
    const pos=blade.geometry.attributes.position,park=pos.array.slice();
    const rain=car.children.find(c=>c.material?.uniforms?.phase).material;
    wiper(.19,.9,true);
    assert.ok(rain.visible && rain.uniforms.amount.value===.9);
    assert.notDeepEqual(pos.array,park);
    assert.ok(pos.array.every(Number.isFinite));
    wiper(.1,.9,false);
    assert.ok(!rain.visible);
    for(let i=0;i<40;i++) wiper(.05,0,true);
    assert.deepEqual(pos.array,park);
  } finally {dispose();}
  const other=buildCar(TEAMS[0],297,'#fff','volante',true);
  try {assert.ok(!other.userData.cockpit && !other.userData.wiper);}
  finally {other.userData.dispose();}
});

test('wing cameras see alongside the car and share one pass per refresh after priming',()=>{
  const frames=[];
  const renderer={shadowMap:{autoUpdate:true},getRenderTarget(){return this.target ?? null;},setRenderTarget(t){this.target=t;},clear(){},
    render(scene,cam){frames.push({pos:cam.position.clone(),dir:cam.getWorldDirection(new Vector3()),target:this.target});}};
  const mirror=new Mirror(renderer);
  const car=showModel('volante',{onboard:true,livery:3});
  try {
    fitShowroomDriver(car,TEAMS[0],null);
    assert.ok(car.userData.cockpit.rightMonitor.isMesh);
    const glass=car.userData.mirrors;
    for(const every of [2,3,4]) {
      mirror.every=every;
      mirror.setWings(glass);
      const update=()=>mirror.update({},car.position,0,0,null,car);
      frames.length=0;
      assert.ok(update());
      assert.equal(frames.length,3);
      assert.equal(new Set(frames.map(f=>f.target)).size,3);
      for(const {mesh,side} of glass.filter(g=>g.side)) {
        const frame=frames.find(f=>f.target.texture===mirror.texture(side));
        assert.ok(frame.pos.distanceTo(mesh.position)<1e-9);
        assert.ok(frame.dir.x<-.8 && frame.dir.z*side>.25);
      }
      frames.length=0;
      for(let i=0;i<every+2;i++) {
        const count=frames.length;
        const drew=update();
        assert.equal(frames.length-count,Number(drew));
      }
      assert.equal(new Set(frames.map(f=>f.target)).size,3);
      assert.ok(car.visible && renderer.shadowMap.autoUpdate && renderer.target===null);
    }
    car.position.set(11,2,-18);
    car.rotation.set(.12,1.3,-.13,'YZX');
    frames.length=0;
    mirror.setWings(glass);
    mirror.update({},car.position,1.3,-.13,null,car);
    for(const {mesh,side} of glass.filter(g=>g.side)) {
      const frame=frames.find(f=>f.target.texture===mirror.texture(side));
      assert.ok(frame.pos.distanceTo(mesh.getWorldPosition(new Vector3()))<1e-8);
      const local=frame.dir.applyQuaternion(car.quaternion.clone().invert());
      assert.ok(local.x<-.8 && local.z*side>.25);
    }
    mirror.setWings(null);
    assert.equal(mirror.texture(1),mirror.rt.texture);
  } finally {car.userData.dispose();}
});
