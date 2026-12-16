import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { TEAMS } from '../src/teams.js';
import { carParams } from '../src/sim/vehicles.js';
import { seatFov, seatMotion } from '../src/render/designs/oreca/view.js';

registerThree();
const { buildCar, fitShowroomDriver } = await import('../src/render/carmodel.js');
const { wheelData } = await import('../src/render/designs/oreca/instruments.js');
const { Mirror } = await import('../src/render/mirror.js');
const { showModel } = await import('../showroom/models.js');
const { DynamicDrawUsage, PerspectiveCamera, Quaternion, Raycaster, Vector3 } = await import('three');


globalThis.document = mockDocument();

function drive() {
  const body={p:carParams('proto2'),rpm:8670,gear:4,speed:()=>55,compound:'M',tyreWear:.19,warm:1};
  const entry={body,idx:19,lapStart:10,lap:3,lapValid:true,bestTrace:[0,72.5],pos:2,input:{throttle:.65,brake:.25}};
  const race={mode:'race',laps:12,time:82.25,pitLimit:true,T:{pit:{speed:60/3.6}},pitEntryDistance:()=>null};
  return {race,entry,body};
}

test('07 wheel shows GK428 shift point, both pedals, timing, wear and priority warnings',()=>{
  const {race,entry,body}=drive();
  const read=()=>wheelData(race,entry);
  assert.deepEqual(read(),{rpm:8670,speed:198,gear:4,leds:15,shift:true,brake:5,throttle:13,
    session:'P2   L3',status:'-0.25',clock:'1:12.25',compound:'M',tyre:'81%',warning:''});
  body.gear=6;
  assert.equal(read().shift,false);
  entry.lapStart=null;
  assert.equal(read().clock,'OUT LAP');
  body.warm=.6;
  assert.equal(read().warning,'COLD TYRES');
  body.tyreWear=.76;
  assert.equal(read().warning,'TYRE LIFE');
  entry.dmg=.2;
  assert.equal(read().warning,'DAMAGE');
  race.flagAt=()=>'yellow';
  assert.equal(read().warning,'YELLOW');
  race.flagAt=()=>'sc';
  assert.equal(read().warning,'SAFETY CAR');
  entry.pit={limiter:true};
  assert.equal(read().warning,'PIT 60');
  entry.replayCompound='W';
  const replay=wheelData(race,entry,true);
  assert.equal(replay.session,'REPLAY');
  assert.equal(replay.warning,'');
  assert.equal(replay.compound,'W');
  assert.equal(replay.tyre,'');
});

test('07 display rotates with the steering wheel, paddles return and dry glass parks',()=>{
  const car=buildCar(TEAMS[0],37,'#fff','proto2',false,1,.5);
  const {screen,steeringWheel,cockpit,wiper,dispose}=car.userData;
  try {
    const at=screen.getWorldQuaternion(new Quaternion());
    steeringWheel.rotation.x=.85;
    assert.ok(Math.abs(at.angleTo(screen.getWorldQuaternion(new Quaternion()))-.85)<1e-6);
    const {race,entry,body}=drive();
    const tick=(night=false)=>cockpit.update(race,entry,false,night,1/60);
    tick();
    const version=screen.material.map.version,day=screen.material.color.r;
    tick(true);
    assert.equal(screen.material.map.version,version);
    assert.ok(screen.material.color.r<day);
    body.gear++;
    tick();
    assert.equal(screen.material.map.version,version+1);
    const up=car.getObjectByName('Upshift paddle'),down=car.getObjectByName('Downshift paddle');
    assert.ok(up.rotation.y<0 && down.rotation.y===0);
    for(let i=0;i<20;i++) tick();
    assert.ok(Math.abs(up.rotation.y)<.001);
    body.gear--;
    tick();
    assert.ok(down.rotation.y>0);

    const blade=car.children.find(o=>o.geometry?.attributes.position.usage===DynamicDrawUsage);
    const water=car.children.find(o=>o.material?.uniforms?.phase).material;
    const pos=blade.geometry.attributes.position,park=pos.array.slice();
    wiper(.14,.8,true);
    assert.ok(water.visible && water.uniforms.amount.value===.8);
    assert.notDeepEqual(pos.array,park);
    for(let i=0;i<60;i++) {
      wiper(1/60,.8,false);
      assert.ok(pos.array.every(Number.isFinite));
      assert.ok(!water.visible);
    }
    for(let i=0;i<41;i++) wiper(.05,0,true);
    assert.deepEqual(pos.array,park);
    assert.ok(!water.visible);
  } finally {dispose();}
});

test('07 right monitor stays clear of the sleeves, inside the view and below the road',()=>{
  const car=buildCar(TEAMS[0],37,'#fff','proto2',false,2,.62);
  const {eye,screen,steeringWheel,cockpit,driver,dispose}=car.userData;
  try {
    driver.visible=false;
    const monitor=cockpit.rightMonitor, at=monitor.getWorldPosition(new Vector3());
    const camera=new PerspectiveCamera(68,1.6,.12,700), ray=new Raycaster();
    const arms=car.children.filter(o=>o.material===cockpit.sleeve.material);
    assert.equal(arms.length,2);
    for(const angle of [-1.87,-1.35,-.8,-.61,-.52,0,.55,.8,1.5,1.87]) {
      const origin=new Vector3(...eye);
      const pitch=seatMotion(origin,{axS:angle?-30:0,ayS:30*Math.sign(angle)});
      assert.ok(origin.distanceTo(new Vector3(...eye))<.016);
      camera.position.copy(origin);
      camera.lookAt(20,origin.y+(20-origin.x)*Math.tan(pitch*Math.PI/180),origin.z);
      camera.updateMatrixWorld();
      steeringWheel.rotation.x=angle;
      car.updateMatrixWorld(true);
      for(const part of car.children) part.onBeforeRender();
      assert.ok(monitor.getWorldPosition(new Vector3()).distanceTo(at)<1e-8);
      for(const surface of [monitor,screen]) {
        const p=surface.geometry.attributes.position;
        for(let i=0;i<p.count;i++) {
          const point=new Vector3().fromBufferAttribute(p,i).applyMatrix4(surface.matrixWorld);
          ray.set(origin,point.clone().sub(origin).normalize());
          ray.near=.12; ray.far=point.distanceTo(origin);
          assert.equal(ray.intersectObjects(arms,false).length,0,'arm blocked display at '+angle);
          for(const aspect of [4/3,16/10,16/9,21/9]) {
            camera.aspect=aspect;
            camera.fov=seatFov(68,aspect);
            camera.updateProjectionMatrix();
            const ndc=point.clone().project(camera);
            assert.ok(Math.abs(ndc.x)<1 && ndc.y<0 && ndc.y> -1,ndc.toArray().join(','));
          }
        }
      }
    }
  } finally {dispose();}
});

test('07 mirrors look outboard from the glass and share no image with the opposite side',()=>{
  const car=buildCar(TEAMS[0],37,'#fff','proto2',false,0,.5);
  const targets=[];
  const view=new Mirror({shadowMap:{autoUpdate:true},getRenderTarget:()=>null,
    setRenderTarget(t){ if(t) targets.push(t); },clear(){},render(){}});
  try {
    car.rotation.y=1.3;
    car.position.set(11,2,4);
    view.setWings(car.userData.mirrors);
    view.update({},car,0);
    assert.equal(targets.length,2);
    assert.notEqual(targets[0].texture,targets[1].texture);
    for(const {mesh,side,camera,panels} of view.wings) {
      assert.ok(panels.length > 0);
      for(const {mesh,original,clipped} of panels) {
        assert.equal(mesh.geometry,original);
        assert.ok(clipped.index.count < original.index.count);
      }
      assert.ok(camera.position.distanceTo(mesh.getWorldPosition(new Vector3()))<1e-6);
      const dir=camera.getWorldDirection(new Vector3()).applyQuaternion(car.quaternion.clone().invert());
      assert.ok(dir.x<-.9 && dir.z*side>0 && dir.y<0);
    }
    for(let i=0;i<3;i++) view.update({},car,0);
    assert.equal(targets.length,6);
  } finally {view.setWings(null);view.rt.dispose();car.userData.dispose();}
});

test('07 cockpit fits every showroom livery and stays off the rival rig',()=>{
  for(let livery=0;livery<4;livery++) {
    const car=showModel('proto2',{onboard:true,livery});
    const data=car.userData;
    try {
      fitShowroomDriver(car,TEAMS[0],null);
      assert.equal(data.livery,livery);
      assert.ok(data.cockpit.screen.material.map.isCanvasTexture);
      assert.ok(data.cockpit.rightMonitor.isMesh);
      assert.equal(data.mirrors.length,2);
      car.traverse(o=>{
        if(o.geometry) assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
      });
    } finally {data.dispose();}
  }
  const rival=buildCar(TEAMS[0],38,'#fff','proto2',true,0);
  try { assert.ok(!rival.userData.cockpit && !rival.userData.wiper); }
  finally {rival.userData.dispose();}
});
