import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {TEAMS} from '../src/teams.js';
import {carParams} from '../src/sim/vehicles.js';

register('./three-loader.mjs',import.meta.url);
const {f2Readings} = await import('../src/render/designs/f2/display.js');
const {buildCar, fitShowroomDriver} = await import('../src/render/carmodel.js');
const {showModel} = await import('../showroom/models.js');
const {Mirror} = await import('../src/render/mirror.js');
const {Studio} = await import('../showroom/studio.js');
const {Vector3, PerspectiveCamera, Raycaster} = await import('three');
const ctx = new Proxy({measureText:s=>({width:7*String(s).length}), createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};}},
  {get:(o,key)=>key in o ? o[key] : ()=>ctx});
globalThis.document = {createElement:()=>({getContext:()=>ctx})};

function drive() {
  const body = {p:carParams('formB'),gear:5,rpm:8463,speed:()=>50,compound:'W',tyreWear:.18};
  const entry = {body,input:{throttle:.6,brake:.15},idx:28,lap:3,pos:2,lapStart:20,
    lapValid:true,bestTrace:[0,0,71.21]};
  const race = {time:91.11,mode:'race',laps:10,flagAt:()=>null,inDrsZone:()=>false,
    pitLimit:true,T:{pit:{speed:60/3.6}},pitEntryDistance:()=>null};
  return {body,entry,race};
}

test('Dallara dash shows race timing, pressures on both pedals, DRS, tyres and flags',()=>{
  const {body,entry,race} = drive();
  const read = ()=>f2Readings(race,entry);
  assert.deepEqual(read(),{speed:180,gear:5,rpm:8460,leds:15,shift:true,throttle:12,brake:3,
    time:'1:11.1',status:'-0.10',session:'P2   L3',compound:'W',tyre:'82%',drs:'',warning:''});
  body.gear=6;
  assert.equal(read().shift,false);
  body.gear=-1;
  body.rpm=body.p.rpmIdle;
  assert.equal(read().gear,'R');
  assert.equal(read().leds,0);
  entry.drsAvail=true;
  assert.equal(read().drs,'DRS ARM');
  race.inDrsZone=()=>true;
  assert.equal(read().drs,'DRS GO');
  body.drsOpen=true;
  assert.equal(read().drs,'DRS OPEN');
  entry.lapValid=false;
  assert.equal(read().warning,'INVALID');
  body.tyreWear=.86;
  assert.equal(read().warning,'TYRES');
  entry.pit={limiter:true};
  assert.equal(read().warning,'PIT 60');
  race.flagAt=()=> 'yellow';
  assert.equal(read().warning,'YELLOW');
  race.flagAt=()=> 'sc';
  assert.equal(read().warning,'SC');
  entry.replayCompound='M';
  const replay=f2Readings(race,entry,true);
  assert.equal(replay.compound,'M');
  assert.equal(replay.tyre+replay.warning+replay.status,'');
  assert.equal(replay.time,'–:––.–');
});

test('the F2 driver steers and shifts without obscuring the wheel display or mirrors',()=>{
  const car=buildCar(TEAMS[3],8,'#fff','formB',false,0,.5);
  const {screen,cockpit,steeringWheel,driverEye,driver,wiper,dispose} = car.userData;
  try {
    driver.visible=false;
    assert.ok(!wiper);
    assert.equal(cockpit.rightMonitor,undefined);
    const panels=[screen,...car.userData.mirrors.map(({mesh})=>mesh)];
    for (const panel of panels) panel.geometry.computeBoundingBox();
    const panelCenter = panel=>panel.localToWorld(panel.geometry.boundingBox.getCenter(new Vector3()));
    const eye = new Vector3(...driverEye);
    const arms = car.children.filter(m=>m.isMesh && !m.frustumCulled);
    const ray = new Raycaster();
    const {race,entry,body} = drive();
    cockpit.update(race,entry,false,false,.04);
    const {map} = screen.material, version=map.version;
    cockpit.update(race,entry,false,true,.04);
    assert.ok(screen.material.color.r<1);
    assert.equal(map.version,version);
    const paddles=screen.parent.children.filter(o=>o.isGroup);
    body.gear=6;
    cockpit.update(race,entry,false,true,.001);
    assert.equal(map.version,version+1);
    assert.ok(paddles[1].rotation.y<0);
    body.gear=5;
    cockpit.update(race,entry,false,false,.2);
    assert.ok(paddles[0].rotation.y>0 && Math.abs(paddles[1].rotation.y)<.01);
    assert.ok(screen.material.color.r>1);
    const start=panelCenter(screen);
    for(const delta of [-1,-.8,-.5,0,.5,.8,1]) {
      steeringWheel.rotation.x = 5.5*body.p.steerMax*delta;
      car.updateMatrixWorld(true);
      for(const arm of arms) arm.onBeforeRender();
      if (delta) assert.ok(start.distanceTo(panelCenter(screen))>.01);
      for (const aspect of [16/9,16/10,4/3]) {
        const camera = new PerspectiveCamera(68+cockpit.fovOffset(aspect),aspect,.12,700);
        camera.position.copy(eye);
        camera.lookAt(eye.x+1,eye.y+Math.tan(cockpit.pitch*Math.PI/180),eye.z);
        camera.updateMatrixWorld();
        for (const panel of panels) {
          const corners = panel.geometry.attributes.position;
          const center=panelCenter(panel);
          for(let i=0;i<corners.count;i++) {
            const p = panel.localToWorld(new Vector3().fromBufferAttribute(corners,i));
            const ndc=p.clone().project(camera);
            assert.ok(Math.abs(ndc.x)<1 && Math.abs(ndc.y)<1);
            if (panel===screen) assert.ok(ndc.y<0);
            if (aspect!==16/9) continue;
            for (const offset of [-.014,0,.014]) {
              const from=eye.clone().add(new Vector3(.006,-.004,offset));
              const target=p.clone().lerp(center,.02);
              ray.set(from,target.clone().sub(from).normalize());
              ray.far=from.distanceTo(target)-.0001;
              assert.equal(ray.intersectObjects(arms,false).length,0,'arm covers the display or mirror');
            }
          }
        }
      }
    }
    // This catches a column or dash mounting stud poking through the LCD.
    ray.set(eye,panelCenter(screen).sub(eye).normalize());
    ray.far=1;
    assert.equal(ray.intersectObject(car,true).find(hit=>hit.object.parent!==driver)?.object.uuid,screen.uuid);
  } finally { dispose(); }
});

test('Dallara mirrors have independent, wider fields of view in the showroom and game',()=>{
  const model=showModel('formB',{onboard:true});
  const {mirrors}=model.userData;
  fitShowroomDriver(model,TEAMS[1]);
  const recorded=[];
  const renderer={setRenderTarget(){},clear(){},render(scene,camera){
    assert.ok(mirrors.every(g=>!g.mesh.visible));
    if(scene===model) recorded.push(camera.position.clone());
  }};
  const studio={renderer,scene:model,track:{},ground:{}};
  const mirror=new Mirror(renderer);
  try {
    Studio.prototype.wingViews.call(studio,model);
    assert.equal(recorded.length,2);
    assert.ok(mirrors.every(g=>g.mesh.visible));
    const [left,right]=mirrors.map(({mesh})=>mesh.material.map);
    assert.notEqual(left,right);
    assert.equal(left.repeat.x,-1);
    assert.equal(right.repeat.x,-1);
    mirror.setWings(mirrors);
    mirror.renderView=()=>{};
    mirror.updateWings({});
    for(const [i,{camera,side}] of mirror.wings.entries()) {
      assert.ok(recorded[i].distanceTo(camera.position)<1e-6);
      const {width,height}=mirrors[i].mesh.geometry.parameters;
      assert.ok(width>.193 && height>.079 && width/height>2.45);
      assert.equal(camera.aspect,width/height);
      camera.updateMatrixWorld();
      // Both mirrors cover following traffic. A car in the other lane
      // should be outside the near edge of the opposite glass.
      assert.ok(Math.abs(new Vector3(-10,.7,0).project(camera).x)<1);
      assert.ok(Math.abs(new Vector3(-3,.7,side*2.5).project(camera).x)<1);
      assert.ok(Math.abs(new Vector3(-3,.7,-side*2.5).project(camera).x)>1);
    }
  } finally {
    mirror.setWings(null);
    for(const view of studio.wingTargets) {view.target.dispose();view.material.dispose();}
    mirror.rt.dispose(); mirror.quad.geometry.dispose(); mirror.quad.material.dispose();
    model.userData.dispose();
  }
});

test('the showroom F2 shares the race wheel and only the driver gets a live rig',()=>{
  const car=showModel('formB',{onboard:true});
  const ai=buildCar(TEAMS[2],8,'#fff','formB',true);
  try {
    fitShowroomDriver(car,TEAMS[0]);
    assert.ok(car.userData.cockpit.screen.material.map.isCanvasTexture);
    assert.equal(car.userData.cockpit.rightMonitor,undefined);
    assert.ok(!ai.userData.cockpit);
  } finally { car.userData.dispose(); ai.userData.dispose(); }
});
