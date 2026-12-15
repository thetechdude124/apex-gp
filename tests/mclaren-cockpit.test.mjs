import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { TEAMS } from '../src/teams.js';
import { carParams } from '../src/sim/vehicles.js';
import { cockpitFov, pitch } from '../src/render/designs/mclaren/view.js';

register('./three-loader.mjs',import.meta.url);
const { evoReadings } = await import('../src/render/designs/mclaren/instruments.js');
const { buildCar, fitShowroomDriver } = await import('../src/render/carmodel.js');
const { Mirror } = await import('../src/render/mirror.js');
const { showModel } = await import('../showroom/models.js');
const { CURRENT, PREVIOUS } = await import('../showroom/catalog.js');
const { DynamicDrawUsage, Group, Mesh, PerspectiveCamera, Raycaster, Vector3 } = await import('three');

const ctx = new Proxy({createImageData(w,h) { return {data:new Uint8ClampedArray(w*h*4)}; }},
  {get:(o,k)=>k in o ? o[k] : () => ctx});
globalThis.document = {createElement:()=>({getContext:()=>ctx})};

function drive() {
  const p=carParams('marlow');
  const body={p,rpm:.97*p.rpmMax,gear:4,speed:()=>53,compound:'M',tyreWear:.19};
  const entry={body,input:{throttle:.95},idx:20,lap:2,pos:5,lapStart:32,lapValid:true,
    lastLap:84.78,bestTrace:[0,2,3.5],assists:{abs:true,tc:false}};
  const race={time:35.75,mode:'race',laps:6,pitLimit:true,T:{pit:{speed:60/3.6},ds:4},
    pitEntryDistance:()=>null};
  return {race,entry,body};
}

test('EVO display tracks timing, tyre life, assists, warnings, pedals and shift limit',()=>{
  const {race,entry,body}=drive();
  const read=()=>evoReadings(race,entry);
  const d=read();
  assert.equal(d.speed,191);
  assert.equal(d.rpm,10*Math.round(body.rpm/10));
  assert.equal(d.time,'0:03.7');
  assert.equal(d.split,'+0.25');
  assert.equal(d.session,'P5   L2');
  assert.equal(d.throttle,19);
  assert.equal(d.brake,0);
  assert.equal(d.tyre,'81%');
  assert.equal(d.compound,'M');
  assert.ok(d.abs && !d.tc && d.shift && !d.redline);
  body.rpm=body.p.rpmMax;
  assert.ok(read().redline);
  body.gear=body.p.gears.length;
  assert.ok(!read().shift);
  entry.bestTrace=null;
  assert.equal(read().split,'1:24.7');
  entry.input={brake:.74};
  body.lockF=true;
  assert.equal(read().brake,15);
  assert.ok(read().lock && !read().slip);
  body.lockF=false;
  body.spinR=true;
  assert.ok(!read().lock && read().slip);
  body.tyreWear=.92;
  assert.equal(read().warning,'TYRES');
  entry.lapValid=false;
  assert.equal(read().warning,'INVALID');
  race.flagAt=()=> 'yellow';
  assert.equal(read().warning,'YELLOW');
  race.flagAt=()=> 'sc';
  assert.equal(read().warning,'SAFETY CAR');
  entry.pit={limiter:true};
  assert.equal(read().warning,'PIT 60');
  entry.replayCompound='W';
  const replay=evoReadings(race,entry,true);
  assert.equal(replay.compound,'W');
  assert.equal(replay.warning,'');
  assert.equal(replay.tyre,'');
  assert.equal(replay.time,'REPLAY');
  assert.ok(!replay.lock && !replay.slip);
});

test('EVO driver can see both screens, even on a 4:3 display, and steer past RIGHT CAM',()=>{
  const {race,entry,body}=drive();
  const car=buildCar(TEAMS[0],59,'#fff','marlow',false,1,.5);
  const {cockpit,steeringWheel,eye,screen,wiper,dispose}=car.userData;
  const {rightMonitor}=cockpit;
  try {
    const origin=new Vector3(...eye);
    car.userData.driver.visible=false;
    const parts=[screen.parent.parent,steeringWheel];
    // The articulated forearms are posed just before the draw call.
    const arms=car.children.filter(o=>o.isMesh && !o.frustumCulled);
    parts.push(...arms);
    const ray=new Raycaster(origin,new Vector3(),.12,1);
    const point=new Vector3();
    car.updateMatrixWorld();
    for (const aspect of [390/296.4,4/3,1.6,16/9,21/9]) {
      const camera=new PerspectiveCamera(cockpitFov(aspect),aspect,.12,700);
      camera.position.copy(origin);
      camera.lookAt(origin.clone().add(new Vector3(1,Math.tan(pitch*Math.PI/180),0)));
      camera.updateMatrixWorld();
      const left = car.userData.mirrors.find(m=>m.side===-1).mesh;
      const glass = left.geometry.attributes.position;
      for (let i=0;i<glass.count;i++) {
        point.fromBufferAttribute(glass,i).applyMatrix4(left.matrixWorld).project(camera);
        assert.ok(Math.abs(point.x)<.98 && Math.abs(point.y)<1,'left mirror cropped at aspect '+aspect);
      }
      for (const mesh of [screen,rightMonitor]) {
        const corners=mesh.geometry.attributes.position;
        for(let i=0;i<corners.count;i++) {
          point.fromBufferAttribute(corners,i).applyMatrix4(mesh.matrixWorld).project(camera);
          assert.ok(Math.abs(point.x)<.97 && point.y<.05 && point.y>-.52, point.toArray().join(','));
        }
      }
    }
    // Trace into each display through the real fascia, hood, bezel,
    // steering wheel and gloves. A projection test alone misses clipping.
    function visible(mesh) {
      const {width,height}=mesh.geometry.parameters;
      mesh.geometry.computeBoundingBox();
      const center=mesh.geometry.boundingBox.getCenter(new Vector3());
      for (const x of [-.494,0,.494]) for (const y of [-.491,0,.491]) {
        point.set(x*width,y*height,0).add(center).applyMatrix4(mesh.matrixWorld);
        ray.ray.direction.copy(point).sub(origin).normalize();
        const hit=ray.intersectObjects(parts,true)[0];
        assert.ok(hit?.object===mesh,'screen blocked at '+[x,y,steeringWheel.rotation.x]);
      }
    }
    for(const part of arms) part.onBeforeRender();
    visible(screen);
    const initial=screen.getWorldPosition(new Vector3());
    const right=rightMonitor.getWorldPosition(new Vector3());
    for(const angle of [-1.87,-1.3,-.94,-.8,-.65,-.55,-.4,0,.45,.86,1.4,1.8]) {
      steeringWheel.rotation.x=angle;
      car.updateMatrixWorld();
      assert.ok(initial.equals(screen.getWorldPosition(point)));
      assert.ok(right.equals(rightMonitor.getWorldPosition(point)));
      for(const part of arms) part.onBeforeRender();
      for(const [x,y,z] of [[0,0,0],[.012,-.005,-.014],[-.006,.003,.014]]) {
        ray.ray.origin.set(eye[0]+x,eye[1]+y,eye[2]+z);
        visible(rightMonitor);
      }
    }
    const step=night=>cockpit.update(race,entry,false,night,1/60);
    step(false);
    const {map,color}=screen.material, version=map.version, day=color.r;
    const [left,rightPaddle]=steeringWheel.children[0].children;
    step(true);
    assert.equal(map.version,version);
    assert.ok(color.r<day && rightMonitor.material.color.r>1);
    body.gear++;
    step(true);
    assert.equal(map.version,version+1);
    assert.ok(rightPaddle.rotation.y<0 && left.rotation.y===0);
    body.gear--;
    step(true);
    assert.ok(left.rotation.y>0);
    const pos=car.children.find(c=>c.geometry?.attributes.position.usage===DynamicDrawUsage).geometry.attributes.position;
    const parked=pos.array.slice();
    const water=car.children.find(c=>c.material?.uniforms?.phase).material;
    wiper(.2,1,true);
    assert.ok(water.visible && water.uniforms.phase.value>0);
    assert.notDeepEqual(pos.array,parked);
    assert.ok(pos.array.every(Number.isFinite));
    wiper(.1,1,false);
    assert.equal(water.visible,false);
    for(let i=0;i<40;i++) wiper(.05,0,true);
    assert.deepEqual(pos.array,parked);
    assert.equal(water.visible,false);
  } finally { dispose(); }
});

test('EVO instruments are available in the current showroom and omitted on rivals and archives',()=>{
  const car=showModel('marlow',CURRENT,{livery:3,onboard:true});
  try {
    fitShowroomDriver(car,TEAMS[0]);
    const {cockpit,mirrors,livery}=car.userData;
    assert.equal(livery,3);
    assert.ok(cockpit.rightMonitor && cockpit.screen.material.map);
    assert.deepEqual(mirrors.map(m=>m.side),[-1,1,0]);
  } finally {car.userData.dispose();}
  for (const other of [buildCar(TEAMS[0],59,'#fff','marlow',true),showModel('marlow',PREVIOUS)]) {
    try {
      assert.ok(!other.userData.cockpit && !other.userData.wiper);
    } finally {other.userData.dispose();}
  }
});

test('wing cameras use separate physical origins, point outboard and stagger work on every preset',()=>{
  const rendered=[];
  const renderer={shadowMap:{autoUpdate:true},setRenderTarget(rt){this.target=rt;},
    getRenderTarget(){return this.target ?? null;},clear(){},render(scene,camera){rendered.push({camera,target:this.target,body:chassis.visible});}};
  const mirror=new Mirror(renderer);
  const views=[-1,1,0].map(side=>({side,mesh:new Mesh()}));
  const chassis=new Group();
  chassis.userData.cockpit={evo:true,wingToe:.365};
  for(const {mesh,side} of views) {
    mesh.position.set(.784,.844,side*1.044);
    chassis.add(mesh);
  }
  const pos=new Vector3();
  for(const period of [2,3,4]) {
    mirror.every=period;
    mirror.setWings(views);
    rendered.length=0;
    const step=() => mirror.update(null,pos,0,0,null,chassis);
    step();
    assert.equal(rendered.length,3);
    assert.equal(new Set(rendered.map(v=>v.target)).size,3);
    assert.equal(mirror.texture(1),mirror.wings[1].target.texture);
    assert.ok(chassis.visible && rendered.every(v=>v.body));
    for(const {side,camera,mesh} of mirror.wings) {
      assert.equal(camera.fov,26);
      assert.ok(camera.position.equals(mesh.position));
      const dir=camera.getWorldDirection(new Vector3());
      assert.ok(dir.z*side>.25 && dir.x<-.85 && dir.y<0);
    }
    rendered.length=0;
    for(let i=0;i<period+2;i++) {
      const n=rendered.length;
      assert.equal(step(),rendered.length>n);
      assert.ok(rendered.length-n<=1);
    }
    assert.equal(rendered.length,3);
    assert.equal(renderer.target,null);
    assert.ok(renderer.shadowMap.autoUpdate);
  }
  let disposed=0;
  for(const {target} of mirror.wings) target.addEventListener('dispose',()=>disposed++);
  mirror.setWings(null);
  assert.equal(disposed,2);
  rendered.length=0;
  mirror.update(null,pos,0);
  assert.equal(rendered.length,1);
  assert.equal(rendered[0].target,mirror.rt);
});
