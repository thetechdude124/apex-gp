import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { TEAMS } from '../src/teams.js';
import { carParams } from '../src/sim/vehicles.js';

registerThree();

// A canvas stub that answers measureText with numbers and records what is drawn, so a NaN in a
// transform or a stale word on a decal fails here instead of vanishing into a do-nothing mock.
const words=[], broken=[];
const numeric=new Set(['scale','translate','rotate','transform','setTransform','fillText','strokeText','fillRect','arc','moveTo','lineTo']);
const base={
  measureText:s=>({width:7*String(s).length}),
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
};
const ctx=new Proxy(base,{
  get:(o,k)=>k in o ? o[k] : (...args)=>{
    if(k==='fillText' || k==='strokeText') words.push(String(args[0]));
    if(numeric.has(k) && args.some(a=>typeof a==='number' && !Number.isFinite(a))) broken.push(k+'('+args.join(',')+')');
    return ctx;
  },
  set:()=>true,
});
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
globalThis.Path2D=class {};

const THREE=await import('three');
const { buildCar, fitShowroomDriver } = await import('../src/render/carmodel.js');
const { showModel } = await import('../showroom/models.js');
const { finishes } = await import('../src/render/designs/studies/catalog.js');
const { applyLivery } = await import('../src/render/designs/teamlivery.js');
const { trackSurface } = await import('../src/render/surface.js');
const { trackDetail } = await import('../src/render/detail.js');
const { cadence } = await import('../src/render/designs/cockpit/readings.js');

const CARS=['formA','formB','proto1','proto2','falke','marlow','volante','ashford','mercedes'];

test('every car paints its canvases with finite transforms and current lettering',()=>{
  words.length=broken.length=0;
  for(const id of CARS) {
    for(const car of [buildCar(TEAMS[0],92,'#fff',id,true),buildCar(TEAMS[1],7,'#fff',id,false,1,.5)]) car.userData.dispose();
    for(let livery=0;livery<(finishes[id]?.options.length ?? 1);livery++) {
      const car=showModel(id,{onboard:true,livery});
      fitShowroomDriver(car,TEAMS[0],null);
      car.userData.dispose();
    }
  }
  assert.deepEqual(broken,[]);
  assert.ok(words.length>100);
  const stale=words.filter(w=>/A\s*P\s*E\s*X/i.test(w));
  assert.deepEqual(stale,[]);
  assert.ok(words.some(w=>w.replaceAll(' ','')==='KERBSTONE'));
});

test('a zero-width word cannot put NaN into the SF21 marking transform',async()=>{
  const { wheelLetters } = await import('../src/render/designs/sf21/markings.js');
  const measure=base.measureText;
  base.measureText=()=>({width:0});
  broken.length=0;
  try { wheelLetters(ctx); } finally { base.measureText=measure; }
  assert.deepEqual(broken,[]);
});

test('the track wear overlay is painted once and shared by every circuit load',()=>{
  const maps={map:new THREE.Texture(),normal:new THREE.Texture(),rough:new THREE.Texture()};
  const bound=[12,14].map(width=>{
    const shader={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <map_fragment>'};
    trackSurface(maps,width).onBeforeCompile(shader);
    return shader.uniforms.uDet.value;
  });
  assert.ok(bound[0].isCanvasTexture);
  assert.equal(bound[0],bound[1]);
  assert.equal(trackDetail(),bound[0]);
});

test('team decals are shared while worn and the oldest are released',()=>{
  const frame={a:1.6,b:1.4,y0:0,half:1,family:'gt',box:new THREE.Box3(new THREE.Vector3(-1,0,-1),new THREE.Vector3(1,1,1))};
  const team=TEAMS.find(t=>t.livery);
  const decal=number=>applyLivery(new THREE.MeshStandardMaterial(),team,number,frame)?.userData.livery.livDecal.value;
  const first=decal(1001);
  assert.ok(first?.isCanvasTexture);
  let released=0;
  first.addEventListener('dispose',()=>released++);
  assert.equal(decal(1001),first);
  for(let n=0;n<63;n++) decal(2000+n);
  assert.equal(released,0);
  assert.equal(decal(1001),first); // worn again: now the newest
  for(let n=0;n<63;n++) decal(3000+n);
  assert.equal(released,0);
  decal(4000);
  assert.equal(released,1);
  assert.notEqual(decal(1001),first);
});

test('instrument cadence holds 30 Hz at any frame rate and never delays a shift',()=>{
  const due=cadence();
  let n=0;
  for(let f=0;f<240;f++) n+=due(1/120,3);
  assert.ok(n>=59 && n<=61,String(n));
  assert.equal(due(1/120,3) && due(1/120,3),false);
  assert.equal(due(1/1000,4),true);
  const slow=cadence();
  n=0;
  for(let f=0;f<20;f++) n+=slow(1/20,3);
  assert.equal(n,20);
});

test('every cockpit keeps its instrument cadence while refreshing the delta every 0.8 seconds',()=>{
  for(const id of CARS) {
    const car=buildCar(TEAMS[0],92,'#fff',id,false,1,.5);
    const {cockpit,dispose}=car.userData;
    try {
      const p=carParams(id);
      const body={p,rpm:p.rpmIdle,gear:3,speed(){return this.vx;},vx:40,compound:'S',tyreWear:.17,wheelAng:0,psi:0,delta:0,ers:.5*(p.ersCap||1)};
      const entry={body,input:{throttle:1,brake:0},idx:31,lap:2,pos:4,lapStart:0,lapValid:true,bestTrace:Array.from({length:400},(_,i)=>i*.9)};
      const race={time:0,entries:[entry],mode:'race',laps:5,pitLimit:true,state:'race',rain:0,wetness:0,
        T:{pit:{speed:60/3.6},ds:4},pitEntryDistance:()=>null,flagAt:()=>null};
      const maps=new Set();
      car.traverse(o=>{ const map=o.material?.map; if(map?.isCanvasTexture) maps.add(map); });
      const total=()=>[...maps].reduce((sum,map)=>sum+map.version,0);
      const firstWord=words.length;
      cockpit.update(race,entry,false,false,1/120);
      const start=total();
      // One second at 120 Hz with the revs and lap time moving on every frame, and no shift.
      for(let f=0;f<120;f++) {
        race.time+=1/120; body.vx+=.05; body.rpm=p.rpmIdle+(p.rpmMax*.9-p.rpmIdle)*f/120;
        cockpit.update(race,entry,false,false,1/120);
      }
      // (the Cadillac repaints its wheel display, shift-light arc and status panel separately)
      const uploads=total()-start;
      assert.ok(uploads>=20 && uploads<=(cockpit.cadillac ? 93 : 31),id+' '+uploads);
      const deltas=new Set(words.slice(firstWord).filter(w=>/^[+-]\d+\.\d{2}$/.test(w)));
      assert.equal(deltas.size,2,id);
      assert.ok(deltas.has('-2.70'),id);
      assert.ok(deltas.has('-1.90') || deltas.has('-1.89'),id); // allow one frame for the next repaint
      const before=total();
      body.gear++;
      cockpit.update(race,entry,false,false,1/1000);
      assert.ok(total()>before,id+' shift');
    } finally { dispose(); }
  }
});

test('parts too small to leave a shadow do not cast one',()=>{
  const scale=new THREE.Vector3();
  for(const id of CARS) for(const rival of [true,false]) {
    const car=buildCar(TEAMS[0],92,'#fff',id,rival,1,.5);
    try {
      car.updateMatrixWorld(true);
      let casting=0;
      car.traverse(o=>{
        if(!o.isMesh || !o.castShadow) return;
        casting++;
        o.geometry.computeBoundingSphere();
        o.getWorldScale(scale);
        const size=o.geometry.boundingSphere.radius*Math.max(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
        assert.ok(size>.03,id+' '+size.toFixed(3));
      });
      assert.ok(casting>20,id+' '+casting); // the body, wheels and wings still do
    } finally { car.userData.dispose(); }
  }
});

test('cached rival rigs clone numberBoards materials and shadows skip the black carrier light',async()=>{
  const a=buildCar(TEAMS[0],1,'#fff','proto1',true,1,.5);
  const b=buildCar(TEAMS[1],2,'#fff','proto1',true,1,.5);
  try {
    if (a.userData.numberBoards?.length) {
      assert.equal(a.userData.numberBoards.length, b.userData.numberBoards.length);
      for (let i=0;i<a.userData.numberBoards.length;i++) {
        assert.notEqual(a.userData.numberBoards[i], b.userData.numberBoards[i]);
        a.userData.numberBoards[i].emissiveIntensity=1.25;
        assert.notEqual(b.userData.numberBoards[i].emissiveIntensity, 1.25);
      }
    }
  } finally { a.userData.dispose(); b.userData.dispose(); }
  await import('../src/render/shadows.js');
  const loop=THREE.ShaderChunk.lights_fragment_begin;
  assert.match(loop,/#else\s+if \( directLight\.color\.r \+ directLight\.color\.g \+ directLight\.color\.b > 0\.0 \)/);
});
