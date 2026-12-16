import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { TEAMS } from '../src/teams.js';
import { carParams } from '../src/sim/vehicles.js';

register('./three-loader.mjs', import.meta.url);
const { Vector3, PerspectiveCamera, Raycaster, Matrix4, DynamicDrawUsage } = await import('three');
const { amgReadings } = await import('../src/render/designs/amg/instruments.js');
const { buildCar, fitShowroomDriver } = await import('../src/render/carmodel.js');
const { showModel } = await import('../showroom/models.js');
const { Mirror } = await import('../src/render/mirror.js');

const ctx = new Proxy({measureText:s=>({width:7*String(s).length}), createImageData(w,h) { return {data:new Uint8ClampedArray(w*h*4)}; }},
  {get:(o,k)=>k in o ? o[k] : ()=>ctx});
globalThis.document = {createElement:()=>({getContext:()=>ctx})};

function drive() {
  const body = {p:carParams('mercedes'), gear:4, rpm:7290, speed:()=>55, compound:'M', tyreWear:.23, warm:1};
  const entry = {body, input:{throttle:.9,brake:.1}, idx:31, pos:5, lap:2, lapStart:10, lapValid:true,
    bestTrace:[0,20,40,65.45]};
  const race = {mode:'race', time:75.2, laps:6, pitLimit:true, pitEntryDistance:()=>null, T:{pit:{speed:60/3.6}}};
  return {body,entry,race};
}

test('AMG DDU shows live laps, tyres, pedals, pit limit and local warnings',()=>{
  const {race,entry,body}=drive();
  const read=()=>amgReadings(race,entry,false);
  assert.deepEqual(read(),{
    speed:198, gear:4, rpm:7290, leds:15, shift:true, throttle:18, brake:2, session:'P5   L2',
    status:'-0.25', elapsed:'1:05.2', compound:'M', tyre:'77%', warning:'',
  });
  body.gear=6;
  assert.equal(read().shift,false);
  body.warm=.1;
  assert.equal(read().warning,'COLD');
  entry.lapValid=false;
  assert.equal(read().warning,'INVALID');
  entry.dmg=.18;
  assert.equal(read().warning,'DAMAGE');
  race.flagAt=(idx,e)=>idx===31 && e===entry?'yellow':null;
  assert.equal(read().warning,'YELLOW');
  entry.pit={limiter:true};
  assert.equal(read().warning,'PIT 60');
  entry.replayCompound='W';
  const replay=amgReadings(race,entry,true);
  assert.equal(replay.compound,'W');
  assert.equal(replay.tyre+replay.status+replay.warning,'');
  assert.equal(replay.elapsed,'–:––.–');
});

test('both screens fit at 4:3 and stay clear of the AMG hands through full lock',()=>{
  const model=buildCar(TEAMS[0],47,'#fff','mercedes',false,0,.62);
  const {steeringWheel,screen,cockpit,eye,dispose}=model.userData;
  try {
    const camera=new PerspectiveCamera(68,4/3,.12,700);
    camera.position.set(...eye);
    camera.lookAt(20,eye[1]+(20-eye[0])*Math.tan(cockpit.pitch*Math.PI/180),eye[2]);
    camera.updateMatrixWorld();
    const projection=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const point=new Vector3();
    function project(mesh,visit) {
      const transform=new Matrix4().multiplyMatrices(projection,mesh.matrixWorld);
      const pos=mesh.geometry.attributes.position;
      for(let i=0;i<pos.count;i++) visit(point.fromBufferAttribute(pos,i).applyMatrix4(transform));
    }
    model.updateMatrixWorld();
    // Preserve the sightline to the centre of the road 10 metres ahead.
    const road=new Raycaster(camera.position,new Vector3(10,-eye[1],0).normalize(),.12,10);
    assert.equal(road.intersectObject(screen.parent.parent,true).length,0);
    const displays=[screen,cockpit.rightMonitor].map(mesh=>{
      const corners=[];
      project(mesh,p=>corners.push(p.clone()));
      assert.ok(corners.every(p=>Math.abs(p.x)<1 && Math.abs(p.y)<1 && p.z<1));
      return {mesh, pose:mesh.matrixWorld.clone(), left:Math.min(...corners.map(p=>p.x)),
        right:Math.max(...corners.map(p=>p.x)), bottom:Math.min(...corners.map(p=>p.y))};
    });
    assert.ok(displays[0].right<displays[1].left);
    const lock=carParams('mercedes').steerMax*5.5;
    for(let i=-24;i<=24;i++) {
      steeringWheel.rotation.x=lock*i/24;
      model.updateMatrixWorld();
      for (const {mesh,pose} of displays) assert.ok(mesh.matrixWorld.equals(pose));
      steeringWheel.traverse(mesh=>{
        if(!mesh.geometry) return;
        project(mesh,p=>{
          for(const d of displays) {
            if(p.x>d.left && p.x<d.right && p.y>=d.bottom) assert.fail('display obstructed at '+steeringWheel.rotation.x);
          }
        });
      });
    }
  } finally { dispose(); }
});

test('AMG shifts animate individual paddles, the display dims, the wiper clears and parks',()=>{
  const car=buildCar(TEAMS[0],47,'#fff','mercedes',false,1,.5);
  const {steeringWheel,screen,cockpit,wiper,dispose}=car.userData;
  const {race,entry,body}=drive();
  try {
    const [left,right]=steeringWheel.children[0].children.filter(o=>o.isGroup);
    const paint=(night=false)=>cockpit.update(race,entry,false,night,1/60);
    paint();
    const {map,color}=screen.material, version=map.version, level=color.r;
    paint(true);
    assert.ok(color.r<level);
    assert.equal(map.version,version);
    body.gear++;
    paint();
    assert.equal(map.version,version+1);
    assert.ok(right.rotation.y<0 && left.rotation.y===0);
    body.gear--;
    paint();
    assert.ok(left.rotation.y>0);
    const blade=car.children.find(c=>c.geometry?.attributes.position.usage===DynamicDrawUsage);
    const drops=car.children.find(c=>c.material?.uniforms?.phase).material;
    const pos=blade.geometry.attributes.position, rest=pos.array.slice();
    wiper(.21,1,true);
    assert.notDeepEqual(pos.array,rest);
    assert.ok(drops.visible && drops.uniforms.phase.value>0);
    wiper(.05,1,false);
    assert.equal(drops.visible,false);
    for(let i=0;i<40;i++) wiper(.05,0,true);
    assert.deepEqual(pos.array,rest);
    assert.ok(!drops.visible);
  } finally { dispose(); }
});

test('separate AMG wing views see nearby rivals on the correct side and share the frame budget',()=>{
  const car=showModel('mercedes',{onboard:true,livery:3});
  const draws=[];
  const renderer={shadowMap:{autoUpdate:true},getRenderTarget:()=>null,setRenderTarget(){},clear(){},render(scene,cam){
    cam.updateMatrixWorld();
    draws.push(cam);
  }};
  const mirror=new Mirror(renderer);
  try {
    fitShowroomDriver(car,TEAMS[0],null);
    const data=car.userData;
    assert.ok(data.cockpit.screen.material.map.isCanvasTexture && data.cockpit.rightMonitor.isMesh);
    mirror.setWings(data.mirrors);
    const [left,right]=mirror.wings;
    assert.notEqual(left.target.texture,right.target.texture);
    car.rotation.y=.6;
    car.position.set(50,10,-20);
    const update=()=>mirror.updateCabin(null,car,.6,0,null);
    for(const every of [2,3,4]) {
      mirror.every=every;
      mirror.wingTick=0;
      draws.length=0;
      update();
      assert.equal(draws.length,3);
      const rival=new Vector3(-3,1,2.5).applyMatrix4(car.matrixWorld);
      assert.ok(Math.abs(rival.clone().project(right.camera).x)<1);
      assert.ok(Math.abs(rival.clone().project(left.camera).x)>1);
      assert.ok(car.visible && renderer.shadowMap.autoUpdate);
      draws.length=0;
      for(let frame=0;frame<every+2;frame++) {
        const before=draws.length;
        update();
        assert.ok(draws.length-before<=1);
      }
      assert.equal(new Set(draws).size,3);
    }
  } finally { mirror.setWings(null); car.userData.dispose(); }
  const rival=buildCar(TEAMS[0],47,'#fff','mercedes',true);
  try { assert.ok(!rival.userData.cockpit && !rival.userData.wiper); }
  finally { rival.userData.dispose(); }
});
