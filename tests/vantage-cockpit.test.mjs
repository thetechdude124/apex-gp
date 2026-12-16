import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { carParams } from '../src/sim/vehicles.js';
import { TEAMS } from '../src/teams.js';

register('./three-loader.mjs', import.meta.url);
const { buildCar, fitShowroomDriver } = await import('../src/render/carmodel.js');
const { showModel } = await import('../showroom/models.js');
const { Mirror } = await import('../src/render/mirror.js');
const { telemetry } = await import('../src/render/designs/vantage/instruments.js');
const { Vector3, PerspectiveCamera, DynamicDrawUsage, Raycaster } = await import('three');

const ctx = new Proxy({measureText:s=>({width:7*String(s).length}), createImageData(w,h) {return {data:new Uint8ClampedArray(4*w*h)};}},
  {get:(o,k)=>k in o ? o[k] : ()=>ctx});
globalThis.document = {createElement:()=>({getContext:()=>ctx})};

function session() {
  const body = {p:carParams('ashford'), speed:()=>50, gear:4, rpm:6950, compound:'M', tyreWear:.14, warm:1};
  const entry = {body, input:{throttle:.8,brake:0}, idx:20, pos:3, lap:2, lapStart:10, lapValid:true, bestTrace:[0,6,71.75]};
  const race = {mode:'race', time:81.5, laps:3, racing:true, T:{pit:{speed:60/3.6}}, pitEntryDistance:()=>null};
  return {race,entry,body};
}

test('Vantage DDU shows live lap, delta, pedals and tyres and prioritises the pit limiter',()=>{
  const {race,entry,body} = session();
  assert.deepEqual(telemetry(race,entry), {
    speed:180,gear:4,rpm:6950,leds:15,shift:true,session:'P3   L2',compound:'M',tyre:'86%',
    throttle:16,brake:0,clock:'1:11.5',status:'-0.25',
  });
  body.gear=6;
  assert.equal(telemetry(race,entry).shift,false);
  entry.input={brake:.6};
  body.rpm=body.p.rpmIdle;
  body.gear=0;
  entry.lapValid=false;
  const stop=telemetry(race,entry);
  assert.equal(stop.brake,12);
  assert.equal(stop.throttle,0);
  assert.equal(stop.gear,'N');
  assert.equal(stop.leds,0);
  assert.equal(stop.status,'INVALID');
  body.gear=-1;
  assert.equal(telemetry(race,entry).gear,'R');
  body.warm=.2;
  assert.equal(telemetry(race,entry).status,'COLD TYRES');
  race.wetness=.8;
  assert.equal(telemetry(race,entry).status,'WET TRACK');
  body.tyreWear=.88;
  assert.equal(telemetry(race,entry).status,'TYRES');
  race.scOut=true;
  assert.equal(telemetry(race,entry).status,'SAFETY CAR');
  race.pitLimit=true;
  entry.pit={limiter:true};
  assert.equal(telemetry(race,entry).status,'PIT 60');
  assert.equal(telemetry(race,entry).tyre,'12%');
  entry.replayCompound='W';
  const replay=telemetry(race,entry,true);
  assert.equal(replay.compound,'W');
  assert.equal(replay.status+replay.tyre+replay.clock,'');
  entry.lapStart=null;
  assert.equal(telemetry(race,entry).clock,'OUT');
});

test('the Vantage wheel clears both fixed screens through the steering range',()=>{
  const car=buildCar(TEAMS[0],95,'#fff','ashford',false,2,.5);
  const {eye,screen,steeringWheel:wheel,cockpit:dash,dispose}=car.userData;
  try {
    const camera=new PerspectiveCamera(68,16/9,.12,700), ray=new Raycaster();
    const face=screen.parent.parent;
    const obstacles=[];
    for (const group of [face,wheel]) group.traverse(part=>{
      if (part.isMesh && part!==screen && part!==dash.rightMonitor) obstacles.push(part);
    });
    const lock=carParams('ashford').steerMax*5.5;
    const center=screen.getWorldPosition(new Vector3());
    assert.ok(dash.wheelAngle(lock)>.8 && dash.wheelAngle(-lock)<-.8);
    for (const [aspect,dx,dy,dz] of [[16/9,0,0,0],[4/3,.012,-.005,-.014],[1.6,-.006,.003,.014]]) {
      camera.aspect=aspect;
      camera.fov=dash.fov(aspect,68);
      camera.position.set(...eye).add(new Vector3(dx,dy,dz));
      camera.lookAt(20,eye[1]+Math.tan(dash.pitch*Math.PI/180)*(20-eye[0])+.13*dy/.005,camera.position.z);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      for (const fraction of [-1,-.3,0,.3,1]) {
        wheel.rotation.x=dash.wheelAngle(fraction*lock);
        car.updateMatrixWorld(true);
        assert.ok(screen.getWorldPosition(new Vector3()).distanceTo(center)<1e-8);
        for(const display of [screen,dash.rightMonitor]) {
          const corners=display.geometry.attributes.position;
          for(let i=0;i<corners.count;i++) {
            const point=new Vector3().fromBufferAttribute(corners,i).applyMatrix4(display.matrixWorld);
            const p=point.clone().project(camera);
            assert.ok(Math.abs(p.x)<1 && Math.abs(p.y)<1 && p.z<1, p.toArray().join(','));
            if(display===dash.rightMonitor) assert.ok(p.x>.25 && p.y<0);
            ray.set(camera.position,point.clone().sub(camera.position).normalize());
            ray.near=.12;
            ray.far=point.distanceTo(camera.position)-.0001;
            assert.equal(ray.intersectObjects(obstacles,false).length,0, 'obstructed corner at '+fraction+' lock');
          }
        }
      }
    }
  } finally { dispose(); }
});

test('Vantage mirrors use the actual glass origins and stagger all three live views',()=>{
  const car=buildCar(TEAMS[0],95,'#fff','ashford',false,2,.5);
  const draws=[];
  const renderer={shadowMap:{autoUpdate:true},getRenderTarget:()=>null,
    setRenderTarget(){},clear(){},render(scene,cam){draws.push(cam);}};
  const mirror=new Mirror(renderer);
  try {
    const glass=car.userData.mirrors.filter(m=>m.side);
    assert.equal(glass.length,2);
    for(const [every,period] of [[2,4],[3,5],[4,6]]) {
      mirror.every=every;
      mirror.setWings(car.userData.mirrors);
      const tick=()=>mirror.update(null,car.position,0,0,null,car);
      draws.length=0;
      tick();
      assert.equal(draws.length,3);
      const right=mirror.wings.find(w=>w.side===1);
      for(const {camera,mesh,side} of mirror.wings) {
        assert.ok(camera.position.distanceTo(mesh.getWorldPosition(new Vector3()))<1e-6);
        camera.updateMatrixWorld();
        const behind=new Vector3(-5,.95,3.2*side).project(camera);
        assert.ok(Math.abs(behind.x)<1 && Math.abs(behind.y)<1 && behind.z<1);
      }
      const left=mirror.wings.find(w=>w.side===-1);
      assert.notEqual(left.target.texture,right.target.texture);
      assert.ok(Math.abs(new Vector3(-5,.95,3.2).project(left.camera).x)>1);
      draws.length=0;
      let free=0;
      for (let i=1;i<=period;i++) {
        const before=draws.length;
        if(!tick()) free++;
        assert.ok(draws.length-before<=1,'more than one mirror drawn after startup');
      }
      assert.ok(free>=1,'environment probe needs a frame without a mirror render');
      assert.equal(draws.length,3);
      assert.equal(new Set(draws).size,3);
    }
  } finally {
    car.userData.dispose();
    mirror.setWings(null);
    mirror.rt.dispose(); mirror.quad.geometry.dispose(); mirror.quad.material.dispose();
  }
});

test('Vantage screen uploads, paddle, night dimming, water and blade respond independently',()=>{
  const car=buildCar(TEAMS[0],95,'#fff','ashford',false,2,.62);
  const {screen,cockpit:dash,wiper,steeringWheel,dispose}=car.userData;
  const {race,entry,body}=session();
  try {
    const tick=(night=false,dt=1/60)=>dash.update(race,entry,false,night,dt);
    tick();
    const map=screen.material.map,version=map.version, day=screen.material.color.r;
    tick(true);
    assert.ok(day>screen.material.color.r);
    assert.equal(map.version,version);
    const paddles=steeringWheel.children[0].children.filter(p=>p.isGroup);
    body.gear++;
    tick();
    assert.equal(map.version,version+1);
    assert.ok(paddles[1].rotation.y<0);
    body.gear--;
    tick();
    assert.ok(paddles[0].rotation.y>0);
    race.time+=.2;
    // The lap time waits for the next 30 Hz instrument tick.
    tick(false,1/240);
    assert.equal(map.version,version+2);
    tick(false,1/30);
    assert.equal(map.version,version+3);
    const water=car.children.find(c=>c.material?.uniforms?.phase && c.material?.uniforms?.amount).material;
    const blade=car.children.find(c=>c.geometry?.attributes.position.usage===DynamicDrawUsage);
    const pos=blade.geometry.attributes.position, park=pos.array.slice();
    wiper(.15,1,true);
    assert.equal(water.visible,true);
    assert.ok(water.uniforms.phase.value>.25);
    assert.notDeepEqual(pos.array,park);
    wiper(.08,1,false);
    assert.equal(water.visible,false);
    for(let j=0;j<50;j++) wiper(.05,0,true);
    assert.deepEqual(pos.array,park);
  } finally { dispose(); }
  const rival=buildCar(TEAMS[0],95,'#fff','ashford',true);
  try {
    assert.ok(!rival.userData.cockpit && !rival.userData.wiper);
  } finally {rival.userData.dispose();}
});

test('all four current showroom finishes fit the Vantage seat, mirrors and sample instruments',()=>{
  for(let livery=0;livery<4;livery++) {
    const car=showModel('ashford',{livery,onboard:true});
    const d=car.userData;
    try {
      fitShowroomDriver(car,TEAMS[0],null);
      assert.equal(d.livery,livery);
      assert.equal(d.mirrors.length,3);
      assert.ok(d.cockpit.rightMonitor.isMesh);
      assert.ok(d.screen.material.map.isCanvasTexture);
      assert.equal(d.screen,d.cockpit.screen);
      car.traverse(part=>{
        if (part.geometry) assert.ok(part.geometry.attributes.position.array.every(Number.isFinite));
      });
    } finally { d.dispose(); }
  }
});
