import test from 'node:test';
import assert from 'node:assert/strict';
import {buildSurface, frame, wrap, offset, roadHeight, table, verge, pitLane, pitDivider} from '../src/sim/barcelona/surface.js';
import {timing, length, groove, kerbs, corners} from '../src/sim/barcelona/layout.js';

const track=buildSurface();
const {xyz:v,indices:ix}=track;
const near=(a,b,tolerance)=>assert.ok(Math.abs(a-b)<tolerance,a+' != '+b);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);

test('closed 3D lap, correct distance, grades and sector order',()=>{
  let total=0,min=Infinity,max=-Infinity,grade=0;
  for(let s=0;s<length;s++) {
    const p=frame(s),q=frame(s+1);
    total+=distance(p,q);
    grade=Math.max(grade,Math.abs(p.y-q.y));
    min=Math.min(min,p.y);max=Math.max(max,p.y);
  }
  near(total,length,.05);near(max-min,29.7,.25);
  assert.ok(grade<.068);
  assert.deepEqual(frame(0),frame(length));
  assert.deepEqual(track.at(-1),track.at(length-1));
  const sectors=timing.sectors.map(s=>wrap(s-timing.control));
  assert.ok(sectors[0]<sectors[1]&&sectors[1]<length);
  console.log({distance:total,relief:max-min,grade});
});

test('every triangle has upward winding and returns its own centroid, elevation and material',()=>{
  for(let i=0;i<ix.length;i+=3) {
    const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3;
    const det=(v[b]-v[a])*(v[c+2]-v[a+2])-(v[b+2]-v[a+2])*(v[c]-v[a]);
    assert.ok(det<0);
    const mean=k=>(v[a+k]+v[b+k]+v[c+k])/3;
    const hit=track.contact(mean(0),mean(2));
    assert.equal(hit?.face,i/3);
    assert.equal(hit.kind,track.surfaces[i/3]);
    near(hit.y,mean(1),1e-6);
  }
  assert.equal(track.contact(2000,2000),null);
  console.log(ix.length/3,'faces checked');
});

test('kerb moulds project above camber with smooth transitions to road and runoff',()=>{
  for(const [side,a,b,w,h] of kerbs) {
    const s=Math.floor((a+b)/2)+.75;
    const d=side*(verge(s,side).edge+.75*w);
    const hit=track.at(s,d);
    assert.equal(hit.kind,'kerb');
    assert.ok(hit.y-roadHeight(frame(s),d)>h*.66);
    for(const t of [a,b]) {
      const e=side*(verge(t,side).edge+.02);
      near(track.at(t,e).y,roadHeight(frame(t),e),.0001);
    }
  }
});

test('four rolling contacts through pit entry, fast lane and exit',()=>{
  const pit=timing.pit;
  near(pitLane(pit.exit)+pit.halfWidth,verge(pit.exit,1).edge-.075,.001);
  for(const s of [pit.nose+1,pit.limit,pit.release,pit.tail-1]) {
    assert.equal(track.at(s,pitDivider(s)-1).kind,'grass');
    assert.equal(track.at(s,pitDivider(s)+1).kind,'paved');
  }
  for(let s=pit.entry;s<=pit.exit;s+=.5) {
    const d=pitLane(s);
    for(const x of [-1.8,1.8]) for(const z of [-.83,.83]) {
      const h=track.at(s+x,d+z);
      assert.ok(h && h.kind!=='gravel' && h.kind!=='grass',s+' on '+h?.kind);
      assert.equal(track.wallContact(h.x,h.z,.24),null);
      if(s>pit.nose+2&&s<pit.tail-2)assert.ok(h.pit);
    }
  }
});

// Test driver only. Integrate a bicycle model in world XZ, steer with pure
// pursuit and read back the contact projection. Never reset the pose at a
// corner. Start at the control line and finish after crossing it again.
test('continuous full lap under steering, throttle and braking',()=>{
  const wheelbase=3.55,dt=1/120, start=frame(timing.control);
  let x=start.x,z=start.z,yaw=Math.atan2(start.dz,start.dx),speed=50;
  let travel=0,s=timing.control,maxOffset=0,crossings=0,steps=0;
  const passed=new Set();
  const speedLimit=[];
  for(let i=0;i<length;i++) {
    const a=frame(i-12),b=frame(i+12);
    const curvature=Math.hypot(a.dx-b.dx,a.dz-b.dz)/24;
    speedLimit.push(Math.min(83,Math.sqrt(17/Math.max(.001,curvature))));
  }
  for(let i=length*2-1;i>=0;i--) {
    const k=i%length;
    speedLimit[k]=Math.min(speedLimit[k],Math.sqrt(speedLimit[(k+1)%length]**2+28));
  }
  while(travel<length && steps<24000) {
    const aim=wrap(s+8+.17*speed);
    const [tx,,tz]=offset(frame(aim),table(groove,aim)*.57);
    const alpha=Math.atan2(tz-z,tx-x)-yaw;
    const steering=Math.atan2(2*wheelbase*Math.sin(alpha),Math.hypot(tx-x,tz-z));
    assert.ok(Math.abs(steering)<.36);
    const target=speedLimit[Math.floor(s)];
    speed+=Math.max(-15*dt,Math.min(8*dt,target-speed));
    const turn=speed*Math.tan(steering)/wheelbase*dt;
    x+=speed*dt*Math.cos(yaw+turn*.5);
    z+=speed*dt*Math.sin(yaw+turn*.5);yaw+=turn;
    const h=track.contact(x,z);
    assert.ok(h && !h.pit);
    assert.equal(track.wallContact(x,z,1),null);
    const ds=wrap(h.s-s);
    assert.ok(ds>0&&ds<1.1);
    travel+=ds;
    if(h.s<s)crossings++;
    s=h.s;
    for(const [name,at] of corners) if(Math.abs(at-s)<1)passed.add(name);
    for(const fore of [-1.775,1.775])for(const lat of [-.82,.82]) {
      const tyre=track.contact(x+fore*Math.cos(yaw)-lat*Math.sin(yaw),z+fore*Math.sin(yaw)+lat*Math.cos(yaw));
      assert.ok(tyre&&tyre.kind==='road'&&tyre.normal[1]>.98,'off road at '+s);
      maxOffset=Math.max(maxOffset,Math.abs(tyre.d));
    }
    steps++;
  }
  assert.equal(crossings,1);
  assert.equal(passed.size,14);
  assert.ok(travel>=length&&travel<length+1);
  console.log({steps,wheelContacts:steps*4,maxOffset,travel});
});

test('wall query follows each barrier and leaves pit lane connections open',()=>{
  for(const {a,b} of track.rails){
    const hit=track.wallContact((a[0]+b[0])/2,(a[2]+b[2])/2,.3);
    near(hit.depth,.3,1e-6);
    near(Math.hypot(...hit.normal),1,1e-6);
  }
  for(const s of [timing.pit.nose-5,timing.pit.tail+5]) {
    const [x,,z]=offset(frame(s),pitDivider(s));
    assert.equal(track.wallContact(x,z,.6),null);
  }
  for(const s of [timing.pit.nose,3602,timing.pit.limit,timing.pit.release,timing.pit.tail]) {
    const [x,,z]=offset(frame(s),pitDivider(s));
    assert.ok(track.wallContact(x,z,.05)?.rail.divider);
  }
});

test('the exit curves smoothly into the broken line, ending parallel to the straight',()=>{
  const {tail,merge,exit,halfWidth}=timing.pit;
  near(pitLane(merge)-halfWidth,verge(merge,1).edge-.075,.05);
  near(pitLane(tail+1),pitLane(tail),.001);
  near(pitLane(exit-1),pitLane(exit),.001);
  for(let s=tail;s<exit;s++) {
    const angle=pitLane(s)-pitLane(s+1);
    assert.ok(angle>0 && angle<.07);
    near(angle,pitLane(s-1)-pitLane(s),.0016);
  }
});
