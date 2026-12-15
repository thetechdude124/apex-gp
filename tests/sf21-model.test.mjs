import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {SCUDERIA, CARS, defaultDesign} from '../src/render/designs/catalog.js';
import {vehicleId, carParams} from '../src/sim/vehicles.js';
import {cleanProfile} from '../src/net/session.js';

register('./three-loader.mjs',import.meta.url);
const {Box3}=await import('three');
const {buildDesign,distantDesign}=await import('../src/render/designs/index.js');
const {tireHalfWidth}=await import('../src/render/designs/wheels.js');
const bounds=node=>new Box3().setFromObject(node,true);

test('SF21 retains the existing car ID, wheelbase, and multiplayer paint fields',()=>{
  const car={custom:true,color:SCUDERIA.color,color2:SCUDERIA.color2,number:16};
  const profile=cleanProfile({vehicle:'f1',car});
  assert.equal(profile.vehicle,'formA');
  assert.equal(vehicleId('ferrari'),'volante');
  assert.deepEqual(profile.car,car);
  assert.equal(CARS.formA.number,16);
  const p=carParams(profile.vehicle);
  const rig=buildDesign(profile.vehicle,defaultDesign.formA,{low:true,team:SCUDERIA});
  const data=rig.userData;
  try {
    assert.equal(rig.name,'Cinderlark Redshift');
    assert.equal(data.tyreRadius,.335);
    for(const {front,steer} of data.wheels){
      const half=tireHalfWidth({sf21:true},front);
      assert.equal(2*half,front?.305:.405);
      assert.equal(steer.position.x,front?p.a:-p.b);
      assert.equal(steer.position.y,.335);
      assert.ok(Math.abs(Math.abs(steer.position.z)+half-.996)<1e-6);
    }
    const {min,max}=bounds(rig);
    assert.ok(Math.abs(max.z-min.z-2)<.012 && Math.abs(min.y)<1e-5);
    assert.ok(Math.abs(max.x-min.x-5.638)<.02);
    assert.ok(data.pod[1]>max.y && data.driverEye[1]>.8);
    assert.equal(data.mirrors.length,2);
    for(const {mesh,side} of data.mirrors) {
      assert.ok(mesh.position.z*side>.58);
      assert.ok(mesh.position.x>data.driverEye[0]);
      assert.ok(mesh.geometry.attributes.position.count>100);
    }
  } finally { data.dispose(); }
});

test('moving rear foil clears the main plane and all three rain lamps survive each detail level',()=>{
  const rig=buildDesign('formA',defaultDesign.formA,{low:true});
  const data=rig.userData;
  try {
    const flap=data.flapPivot;
    const shut=bounds(flap);
    flap.rotation.z=.46;
    const open=bounds(flap);
    assert.ok(open.min.y-shut.min.y>.076);
    assert.ok(Math.abs(open.min.x-shut.min.x)<.01);
    const lamps=[data.rearLight,...['mid','far','tiny'].map(level=>distantDesign(data,level).children[1])];
    for(const lamp of lamps){
      const p=lamp.geometry.attributes.position;
      const zones=new Set();
      for(let i=0;i<p.count;i++) {
        const z=p.getZ(i);
        assert.ok(p.getX(i)<-2.3);
        if(Math.abs(z)>.5 && p.getY(i)>.7) zones.add(Math.sign(z));
        else if(Math.abs(z)<.06 && p.getY(i)<.36) zones.add(0);
      }
      assert.equal(zones.size,3);
    }
  } finally { data.dispose(); }
});
