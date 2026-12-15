import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { SCUDERIA } from '../src/render/designs/catalog.js';
import { carParams } from '../src/sim/vehicles.js';

register('./three-loader.mjs',import.meta.url);
const { buildCar, fitShowroomDriver } = await import('../src/render/carmodel.js');
const { showModel } = await import('../showroom/models.js');
const { CURRENT, PREVIOUS } = await import('../showroom/catalog.js');
const { Mirror } = await import('../src/render/mirror.js');
const { ferrariReadings } = await import('../src/render/designs/sf21/instruments.js');
const { sf21Fov } = await import('../src/render/designs/sf21/cockpit.js');
const { PerspectiveCamera, Vector3, Raycaster } = await import('three');

const ctx = new Proxy({createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};}},
  {get:(o,k)=> k in o ? o[k] : () => ctx});
globalThis.document = {createElement:()=>({getContext:()=>ctx})};
globalThis.Path2D = class {};

function sample() {
  const body={p:carParams('formA'),rpm:12000,gear:6,speed:()=>70,compound:'M',tyreWear:.21,ers:3e6};
  const entry={body,lap:4,pos:3,input:{throttle:.8,brake:.1},idx:1,lapStart:18.8,lapValid:true,drsAvail:true};
  const race={time:81.25,mode:'race',laps:9,inDrsZone:()=>true,flagAt:()=>null};
  return {race,entry,body};
}

test('SF21 updates the LCD and shift lights, including ERS, DRS, tyre life and flag priority',()=>{
  const {race,entry,body}=sample();
  assert.deepEqual(ferrariReadings(race,entry),{
    speed:252,rpm:12000,gear:6,leds:15,shift:true,throttle:16,brake:2,
    session:'P3   L4',lap:'1:02.4',status:'',compound:'M',tyre:'79%',charge:75,deploying:false,drs:1,warning:'',
  });
  body.deploying=true;
  assert.equal(ferrariReadings(race,entry).deploying,true);
  body.gear=8; body.drsOpen=true; body.ers=0;
  const top=ferrariReadings(race,entry);
  assert.equal(top.drs,2);
  assert.equal(top.shift,false);
  assert.equal(top.warning,'LOW ERS');
  body.tyreWear=.91;
  assert.equal(ferrariReadings(race,entry).warning,'TYRES');
  entry.lapValid=false;
  assert.equal(ferrariReadings(race,entry).warning,'INVALID');
  race.pitLimit=true; race.T={pit:{speed:60/3.6}}; entry.pit={limiter:true};
  assert.equal(ferrariReadings(race,entry).warning,'PIT 60');
  race.flagAt=()=> 'yellow';
  assert.equal(ferrariReadings(race,entry).warning,'YELLOW');
  race.flagAt=()=> 'sc';
  assert.equal(ferrariReadings(race,entry).warning,'SC');
  entry.replayCompound='W'; body.gear=-1;
  const replay=ferrariReadings(race,entry,true);
  assert.equal(replay.gear,'R');
  assert.equal(replay.lap,'REPLAY');
  assert.equal(replay.compound,'W');
  assert.equal(replay.charge,null);
  assert.equal(replay.tyre,'');
  assert.equal(replay.warning,'');
});

const player=()=>buildCar(SCUDERIA,16,'#fff','formA',false,undefined,.5);

test('SF21 screen moves with the grips, shifts actuate the correct finger and paddle, static frames cost no uploads',()=>{
  const car=player();
  const {screen,cockpit,steeringWheel,wiper,dispose}=car.userData;
  try {
    assert.equal(wiper,undefined);
    assert.equal(screen,cockpit.screen);
    const [left,right,clutch]=screen.parent.children.filter(o=>o.isGroup);
    const {race,entry,body}=sample();
    const update=(dt=1/60)=>cockpit.update(race,entry,false,false,dt);
    update();
    const map=screen.material.map, n=map.version;
    update(); update();
    assert.equal(map.version,n);
    body.gear++; update();
    assert.ok(right.rotation.y<0 && left.rotation.y===0);
    assert.equal(map.version,n+1);
    update(.3);
    assert.ok(Math.abs(right.rotation.y)<.001);
    body.gear--; update();
    assert.ok(left.rotation.y>0);
    race.state='lights'; update();
    assert.ok(clutch.rotation.y<0);
    screen.geometry.computeBoundingBox();
    const screenCenter=()=>screen.localToWorld(screen.geometry.boundingBox.getCenter(new Vector3()));
    const center=screenCenter();
    steeringWheel.rotation.x=.75;
    assert.ok(center.distanceTo(screenCenter())>.03);
    car.updateMatrixWorld(true);
    car.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
  } finally { dispose(); }
});

test('both enlarged SF21 mirrors stay in frame and clear of the driver under steering and braking',()=>{
  const car=player();
  const {cockpit,mirrors,steeringWheel,driver,dispose}=car.userData;
  assert.equal(cockpit.rightMonitor,undefined);
  assert.equal(mirrors.length,2);
  for (const {mesh} of mirrors) {
    mesh.geometry.computeBoundingBox();
    const size=mesh.geometry.boundingBox.getSize(new Vector3());
    assert.ok(Math.abs(size.x-.193*1.1)<1e-6);
    assert.ok(Math.abs(size.y-.079*1.1)<1e-6);
  }
  const ray=new Raycaster();
  driver.visible=false;
  try {
    for (const angle of [-1.87,-1.3,-1,-.8,-.65,-.45,-.2,0,.35,.8,1.87]) {
      steeringWheel.rotation.x=angle;
      car.updateMatrixWorld(true);
      const parts=[];
      car.traverseVisible(o=>{
        if(o.isMesh) { o.onBeforeRender(); parts.push(o); }
      });
      for (const [aspect,x,y,z] of [[16/9,.306,.819,0],[16/10,.318,.815,-.014],[4/3,.3,.821,.014]]) {
        const cam=new PerspectiveCamera(sf21Fov(68,aspect),aspect,.12,700);
        cam.position.set(x,y,z);
        cam.lookAt(20,-2.63,z);
        cam.updateMatrixWorld();
        for (const {mesh,side} of mirrors) {
          const pos=mesh.geometry.attributes.position;
          const reason=[angle,aspect,side].join(', ');
          for (let i=0;i<pos.count;i++) {
            const p=new Vector3().fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld).project(cam);
            assert.ok(p.x*side>0 && p.x*side<1 && Math.abs(p.y)<.25,reason);
          }
          // Aim inside triangles to avoid rounding errors at shared vertices.
          const {x:w,y:h}=mesh.geometry.boundingBox.getSize(new Vector3());
          for (const [u,v] of [[.01,.01],[-.38,-.37],[-.38,.37],[.38,-.37],[.38,.37]]) {
            const pt=new Vector3(w*u,h*v,0).applyMatrix4(mesh.matrixWorld);
            ray.set(cam.position,pt.sub(cam.position).normalize());
            ray.near=cam.near;
            const first=ray.intersectObjects(parts,false)[0];
            assert.ok(first?.object===mesh,'obstruction at '+reason+' depth '+first?.distance);
          }
        }
      }
    }
  } finally { dispose(); }
});

test('wing cameras follow chassis pose, face rearward and refresh separately without leaking targets',()=>{
  const car=player();
  let calls=0, active=null;
  const r={shadowMap:{autoUpdate:true},getRenderTarget:()=>active,setRenderTarget:t=>active=t,
    clear(){},render(){calls++;assert.ok(active && !this.shadowMap.autoUpdate);}};
  const mirror=new Mirror(r);
  try {
    car.position.set(6,2,-18);
    car.rotation.set(.07,.92,-.12);
    mirror.setWings(car.userData.mirrors);
    mirror.updateWings({});
    assert.equal(calls,2);
    const [left,right]=mirror.wings;
    assert.notEqual(left.target.texture,right.target.texture);
    for (const {camera,side,mesh} of mirror.wings) {
      const dir=camera.getWorldDirection(new Vector3()).applyQuaternion(car.quaternion.clone().invert());
      assert.ok(dir.x<-.9 && dir.z*side>.23 && dir.y<0);
      assert.ok(camera.position.distanceTo(mesh.getWorldPosition(new Vector3()))<1e-6);
    }
    assert.equal(active,null);
    assert.ok(r.shadowMap.autoUpdate);
    for(const [every,n] of [[2,3],[3,4],[4,6]]) {
      mirror.every=every;
      const previous=calls;
      for(let i=0;i<n;i++) mirror.updateWings({});
      assert.equal(calls-previous,2);
    }
    let disposed=0;
    for(const wing of mirror.wings) wing.target.addEventListener('dispose',()=>disposed++);
    mirror.setWings(null);
    assert.equal(disposed,2);
  } finally { car.userData.dispose(); }
});

test('SF21 showroom uses the same instruments without adding cockpit costs to rivals or the archive',()=>{
  for(const version of [CURRENT,PREVIOUS]) {
    const model=showModel('formA',version,{onboard:true});
    const data=model.userData;
    try {
      if(!data.driver) fitShowroomDriver(model,SCUDERIA,null);
      assert.equal(!!data.cockpit?.sf21,version===CURRENT);
      if(version===CURRENT) {
        assert.ok(data.cockpit.screen.material.map.isCanvasTexture);
        assert.equal(data.cockpit.rightMonitor,undefined);
        assert.equal(data.mirrors.length,2);
      }
    } finally {data.dispose();}
  }
  const rival=buildCar(SCUDERIA,16,'#fff','formA',true);
  try { assert.ok(!rival.userData.cockpit); } finally {rival.userData.dispose();}
});
