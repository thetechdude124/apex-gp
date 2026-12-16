import * as T from 'three';
import { workshop, canvasMap, PI, sides, mix, cos, sin } from '../surfaces.js';
import { fittings, face } from '../cockpit/controls.js';
import { amgWheel } from './wheel.js';
import { drawDDU, amgReadings, parked } from './instruments.js';
import { cadence } from '../cockpit/readings.js';
import { amgMark } from './identity.js';

// Millimetres from the driver's eye. +X right, +Y up, -Z towards the nose.
// Batch the fixed hardware separately from the moving steering assembly.
export function amgCockpit(body, spin, team, car, fine) {
  const accent=team.color2 || '#db2632';
  const k=workshop([team.color,accent,accent],false,undefined,undefined,0,fine);
  k.noShadow = true;
  const {m,rod}=k, hardware=fittings(k);
  m.chrome.emissive.set(0x797f88);
  m.metal.emissive.set(0x41454c);
  m.garnet.emissive.set(0x680613);
  m.carbon.color.set(0x494c53);
  const dash=k.body;
  dash.position.set(...car.eye);
  dash.rotation.y=-PI/2;
  dash.scale.setScalar(.001);
  body.add(dash);

  rod(m.black,[0,-358,-592],[0,-330,-443],47,33,32);
  for(let j=0;j<7;j++) rod(m.rubber,[0,-350+j*2.3,-545+j*12],[0,-349+j*2.3,-540+j*12],43-j,43-j,32);
  rod(m.gold,[0,-333,-459],[0,-329,-439],32,30,32);
  scuttle(k);
  door(k);
  k.flush();
  const screen=cluster(k,hardware);
  const rightMonitor=passengerPanel(k,hardware);
  const shift=amgWheel(k,spin,hardware,accent);
  let last;
  const due=cadence();
  return {
    screen, rightMonitor, pitch: -11.8, dispose:k.dispose,
    update(race,entry,replay,night,dt) {
      shift(entry.body.gear,dt);
      const {material}=screen;
      material.color.setScalar(night?.68:1.38);
      m.caps.color.setScalar(night?.38:1);
      m.chrome.emissiveIntensity=night?.6:1;
      // Automatic gain on the LCD only. The wing glass stays at scene exposure.
      if(rightMonitor.material.map) rightMonitor.material.color.setScalar(night?2.85:1.13);
      if(!due(dt,entry.body.gear)) return;
      const data=amgReadings(race,entry,replay);
      const key=Object.values(data).join('|');
      if(key===last) return;
      last=key;
      drawDDU(material.map.image.getContext('2d'),data);
      material.map.needsUpdate=true;
    },
  };
}

function mount(k, position, pitch, yaw=0, roll=0) {
  const group=new T.Group();
  group.position.set(...position);
  group.rotation.set(pitch,yaw,roll,'YXZ');
  k.body.add(group);
  return group;
}

// A padded scuttle curves down to the base of the windscreen. The crown
// blends over the fixed instrument visor and tapers into the passenger side.
function scuttle(k) {
  const {m,surface,tube,box}=k;
  const suede=canvasMap(1024,256,(ctx,w,h)=>{
    const grad=ctx.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#27292e'); grad.addColorStop(.82,'#434347'); grad.addColorStop(1,'#191b21');
    ctx.fillStyle=grad; ctx.fillRect(0,0,w,h);
    let seed=37;
    const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<26000;i++) {
      ctx.fillStyle=i%2?'#cbd4df19':'#05051055';
      ctx.fillRect(rand()*w,rand()*h,1,1);
    }
    for(const y of [208,214]) {
      ctx.fillStyle='#080b11'; ctx.fillRect(0,y,w,3);
      ctx.fillStyle='#a6a7ab';
      for(let x=0;x<w;x+=6) ctx.fillRect(x,y,4,1);
    }
  });
  const pad=new T.MeshStandardMaterial({map:suede,roughness:.97,emissive:0x101013,side:T.DoubleSide});
  const top=(x,v)=>{
    const hump=79*Math.exp(-((Math.abs(x)/162)**2.4));
    const t=(x-332)/735;
    const y=mix(-144+hump,-189-20*t*t,v)+13*sin(PI*v);
    return [x,y,mix(-542-27*t*t,-991+160*t*t,v)];
  };
  surface(pad,114,19,(u,v)=>top(-385+1434*u,v));
  surface(pad,114,10,(u,v)=>{
    const [x,y,z]=top(-385+1434*u,0);
    return [x,y-18*(1-cos(v*PI/2))-196*v**4,z+17*sin(v*PI/2)];
  });
  tube(m.inner,Array.from({length:73},(_,j)=>{
    const [x,y,z]=top(-385+1434*j/72,0);
    return [x,y-15,z+17];
  }),3,false,90);
  // Inset carbon bulkhead, tunnel and demister slots.
  box(m.carbon,[325,-341,-600],[1395,309,120]);
  for(const x of [-212,300,722]) {
    for(let row=0;row<3;row++) {
      const v=.57+row*.034;
      surface(m.black,15,2,(u,f)=>{
        const [a,b,c]=top(x+148*(u-.5),v+.018*f);
        return [a,b+1,c];
      });
    }
  }
}

function door(k) {
  const {m,box,rod,oval,tube}=k;
  // Foam sleeve and clamping bands on the descending leg of the cage.
  const leg=[[-184,102,-104],[-224,62,-245],[-263,-14,-389],[-310,-132,-599],[-358,-249,-801]];
  tube(m.rubber,leg,29,false,48);
  const path=new T.CatmullRomCurve3(leg.map(p=>new T.Vector3(...p)));
  for(const t of [.27,.62,.84]) rod(m.mesh,path.getPointAt(t).toArray(),path.getPointAt(t+.015).toArray(),31,31,22);
  box(m.carbon,[-395,-309,-342],[46,251,763]);
  tube(m.inner,[[-364,-187,-713],[-371,-176,-509],[-371,-168,-283],[-368,-170,-63]],16);
  box(m.inner,[-363,-264,-477],[21,68,176]);
  box(m.black,[-351,-264,-477],[6,54,153]);
  tube(m.metal,[[-351,-273,-531],[-339,-262,-492],[-342,-249,-431]],6);
  for(const z of [-566,-389]) rod(m.metal,[-355,-265,z],[-350,-265,z],4,4,9);
  // Red release handle alongside the driver's left knee.
  rod(m.mesh,[-351,-353,-503],[-288,-226,-484],24,20,28);
  rod(m.garnet,[-298,-253,-495],[-287,-221,-478],37,39,36);
  oval(m.garnet,[-287,-221,-478],[37,9,37],-.38);
  rod(m.mesh,[-310,-151,-603],[-332,-341,-510],23,24,24);
  rod(m.inner,[-369,-163,-402],[-362,-183,-661],14,15,20);
  // Recessed red cut-out and safety surround beside the instrument housing.
  box(m.black,[-183,-218,-522],[52,79,30]);
  box(m.rubber,[-183,-218,-509],[43,69,15]);
  box(m.garnet,[-183,-218,-500],[24,48,12]);
  for(const y of [-243,-193]) box(m.black,[-183,y,-495],[39,5,19]);
  for(const y of [-234,-226,-218]) box(m.inner,[-183,y,-493],[17,1.5,1]);
}

function cluster(k,{bolt}) {
  const {m,plate,tube,add}=k;
  const pod=mount(k,[0,-121,-514],-.222);
  pod.scale.set(.94,.86,1);
  const shell=[[-152,-52],[-149,0],[-125,44],[-98,61],[-51,64],[0,66],[51,64],[98,61],
    [125,44],[149,0],[152,-52],[132,-79],[-132,-79]];
  plate(m.rubber,shell,-55,85,3);
  face(k,shell,-7,({ctx})=>{
    ctx.fillStyle='#06070b'; ctx.fillRect(-118,-60,236,120);
  });
  tube(m.inner,shell.slice(0,11).map(([x,y])=>[x,y,-4]),3,false,54);
  const rim=[[-116,-53],[-116,53],[-108,62],[108,62],[116,53],[116,-53],[107,-63],[-107,-63]];
  plate(m.mesh,rim,-4,7,1);
  plate(m.black,rim.map(([x,y])=>[x*.98,y*.966]),1,2,.7);
  for(const s of sides) for(const t of sides) bolt(s*109,t*44,3);
  const map=canvasMap(640,308,g=>drawDDU(g,parked));
  const lcd=new T.MeshBasicMaterial({map,toneMapped:false});
  add(lcd,new T.PlaneGeometry(207,100).translate(0,0,3.2));
  return k.flush(pod).get(lcd);
}

function passengerPanel(k,{bolt}) {
  const {m,box,rod,plate,add}=k;
  // Fill the bay above the original rocker strip with a 320:132 monitor.
  const monitor=mount(k,[277,-152,-460],-.29,-.36,.078);
  monitor.scale.setScalar(.944);
  const bezel=[[-111,48],[-101,59],[101,59],[111,48],[111,-50],[103,-58],[-103,-58],[-111,-50]];
  plate(m.rubber,bezel,-46,84,3);
  plate(m.mesh,bezel,-3,4,1);
  face(k,bezel,1,({ctx,label})=>{
    ctx.fillStyle='#06080b'; ctx.fillRect(-105,-38,210,92);
    label('RIGHT CAM',40,47,12.5);
    ctx.fillStyle='#48ffac'; ctx.fillRect(86,-50,6,6);
  });
  amgMark(k,(u,v)=>[-92+69*u,42+9*v,2],'#f5f6f9');
  for(const x of [-102,102]) bolt(x,45,1);
  const lcd=new T.MeshBasicMaterial({color:0x06080b});
  add(lcd,new T.PlaneGeometry(202,83.5).translate(0,-7,2));
  const rightMonitor=k.flush(monitor).get(lcd);

  const panel=mount(k,[347,-265,-479],-.41,-.35,.105);
  const edge=[[-151,20],[-136,39],[132,39],[148,22],[148,-25],[136,-39],[-132,-39],[-151,-28]];
  plate(m.inner,edge,-49,90,4);
  const switches=['FUEL','RESET','MAP','HAZARD','LIGHT','RAIN','FAN'];
  face(k,edge,0,({ctx,label})=>{
    switches.forEach((name,i)=>{
      const x=37*(i-3);
      ctx.fillStyle='#070809'; ctx.fillRect(x-13,-23,26,45);
      label(name,x,-29,7);
    });
  });
  for(const x of [-137,136]) bolt(x,0,1);
  switches.forEach((_,i)=>{
    const x=37*(i-3);
    add(i===3?m.garnet:m.rubber,new T.BoxGeometry(20,35,9).rotateX(i===5?.21:-.19).translate(x,0,6));
    if(i===3) {
      for(const s of sides) box(m.light,[s*3,0,13],[1.4,13,1],s*.51);
      box(m.light,[0,-5.5,13],[13,1.4,1]);
    } else box(m.mesh,[x,9,12],[11,2,1]);
  });
  plate(m.carbon,[[-144,-39],[143,-39],[123,-266],[-116,-266]],-34,60,3);
  const tunnel=[[-129,-49],[130,-49],[117,-239],[-108,-239]];
  face(k,tunnel,.7,({ctx,label,ring})=>{
    for(const [i,name] of ['MAIN','IGN','PUMP','FIRE'].entries()) {
      const x=i*53-79;
      ring(x,-79,18,'#06080a',4);
      label(name,x,-104,8);
    }
    ctx.strokeStyle='#b3b7bb'; ctx.lineWidth=.85;
    ctx.strokeRect(-98,119,196,92);
    label('ENGINE',-50,-195,8); label('FUEL PUMP',50,-195,8);
    ring(49,-158,25,'#e5e6ee',1);
  });
  for(const x of [-114,117]) bolt(x,-63,0);
  for(let i=0;i<4;i++){
    const x=i*53-79;
    rod(m.metal,[x,-79,-3],[x,-79,4],14,13,20);
    rod(i===0?m.garnet:m.inner,[x,-79,4],[x,-79,13],12,10,18);
    rod(m.metal,[x,-79,13],[x,-74,24],3.3,3.8,12);
  }
  box(m.garnet,[-50,-155,10],[42,17,26],-.67);
  for(const s of sides) box(m.garnet,[-50+30*s,-155,10],[4,51,31]);
  rod(m.black,[49,-158,0],[49,-158,10],19,17,26);
  rod(m.mesh,[49,-158,10],[49,-158,17],13,12,26);
  k.flush(panel);

  // Passenger-side spun aluminium eyeball vent with a recessed turbine.
  const vent=mount(k,[507,-173,-475],-.31,-.44);
  rod(m.black,[0,0,-102],[0,0,-38],60,56,44);
  rod(m.metal,[0,0,-54],[0,0,-3],54,52,44);
  for(let z=-36;z<-5;z+=5) add(m.mesh,new T.TorusGeometry(53,1,6,40).translate(0,0,z));
  rod(m.black,[0,0,-5],[0,0,0],48,46,44);
  for(const r of [48,52]) add(m.chrome,new T.TorusGeometry(r,1.6,8,48));
  for(let i=0;i<10;i++) {
    const a=i*PI/5;
    add(m.mesh,new T.BoxGeometry(36,6,10).rotateX(-.49).translate(26,0,4).rotateZ(a));
  }
  rod(m.rubber,[0,0,0],[0,0,11],13,11,30);
  rod(m.chrome,[0,0,11],[0,0,16],6,5.6,24);
  k.flush(vent);
  return rightMonitor;
}
