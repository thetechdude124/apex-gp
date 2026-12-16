import * as T from 'three';
import { workshop, canvasMap, PI, sides, sin, cos } from '../surfaces.js';
import { fittings, face } from '../cockpit/controls.js';
import { amrWheel } from './wheel.js';
import { telemetry, paint, sample } from './instruments.js';
import { cadence } from '../cockpit/readings.js';

// Driver-relative millimetres. The upright DDU stays bolted to the dash
// above the quick release. The video screen faces the left-hand seat.
function display(k,bolt) {
  const {m,plate,add,box,rod,tube}=k;
  const pod=new T.Group();
  pod.position.set(0,-99,-430);
  pod.rotation.x=-.242;
  pod.scale.setScalar(.84);
  k.body.add(pod);
  const profile=[[-134,55],[-126,63],[126,63],[134,55],[134,-52],[123,-63],[-123,-63],[-134,-52]];
  plate(m.rubber,profile,-24,40,4);
  plate(m.mesh,profile,-2,4,1);
  plate(m.inner,profile.map(([x,y])=>[x*.982,y*.975]),0,2,1);
  box(m.black,[0,62,-20],[267,4,52]);
  for (const s of sides) {
    for(const t of sides) bolt(125*s,50*t,2);
    for(let i=-1;i<=1;i++) box(m.mesh,[s*126,16*i,3],[6,9,3]);
    // The logger carrier is clamped to the dash, clear of the wheel.
    box(m.mesh,[s*84,-89,-29],[12,72,15]);
  }
  const bracket=[[-101,-67],[101,-67],[101,-95],[72,-113],[-72,-113],[-101,-95]];
  plate(m.inner,bracket,-24,12,2);
  for (const s of sides) bolt(s*86,-84,-17);
  // Recessed cooling fins and a pair of cable glands behind the column.
  for (let i=-7;i<=7;i++) box(m.black,[i*8,-86,-16],[5,22,5]);
  for(const [x,z] of [[-58,-13],[56,-16]]) {
    rod(m.mesh,[x,-103,z],[x,-121,z],10,9,12);
    rod(m.black,[x,-119,z],[x,-126,z],9,8,14);
  }
  tube(m.rubber,[[56,-125,-16],[57,-138,-20],[46,-149,-27],[10,-163,-52]],5.5,false,16);
  // Route the coiled data lead behind the moving left paddle.
  const coil=Array.from({length:97},(_,i)=>{
    const a=i*PI/4;
    return [-64-1.12*i,-133-.43*i+8*sin(a),-29-.12*i+8*cos(a)];
  });
  tube(m.inner,[[-58,-125,-13],...coil,[-162,-206,-36],[-40,-233,-49]],3.7,false,140);
  const map=canvasMap(672,304,g=>paint(g,sample));
  map.anisotropy=1;
  map.minFilter=T.LinearMipmapNearestFilter;
  const lcd=new T.MeshBasicMaterial({map,toneMapped:false});
  add(lcd,new T.PlaneGeometry(234,106).translate(0,0,2.5));
  return k.flush(pod).get(lcd);
}

function rightCamera(k,bolt) {
  const {m,plate,box,add}=k;
  const console=new T.Group();
  console.position.set(255,-147,-370);
  console.rotation.set(-.326,-.56,.198,'YXZ');
  console.scale.setScalar(.735);
  k.body.add(console);
  const bezel=[[-108,53],[-101,60],[101,60],[108,53],[108,-147],[100,-155],[-100,-155],[-108,-147]];
  plate(m.rubber,bezel,-31,56,3);
  plate(m.mesh,bezel,-2,3,1);
  face(k,bezel,1,({ctx,label})=>{
    ctx.fillStyle='#030709';
    ctx.fillRect(-102,-40,204,92);
    label('ALDERROOK GALE',-52,48,10);
    label('RIGHT CAM',47,48,12);
    ctx.fillStyle='#58ffc7'; ctx.fillRect(85,-51,6,6);
    ctx.strokeStyle='#b9e736'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.roundRect(-96,62,192,82,8); ctx.stroke();
    ctx.fillStyle='#070b10'; ctx.fillRect(-92,65,184,76);
  });
  // Eight backlit membrane switches below the screen. Recess their
  // flanks into the carrier and batch the legends in a single atlas.
  const keys=['RADIO','FAN','DEMIST','RAIN','IGN','START','LIGHT','PUMP'];
  const pad=canvasMap(640,256,(g,w,h)=>{
    g.font='bold 33px Arial'; g.textAlign='center';
    keys.forEach((name,i)=>{
      const x=i%4*w/4, y=i<4?0:h/2;
      const cap=g.createLinearGradient(0,y,0,y+128);
      cap.addColorStop(0,'#f1f9f8');
      cap.addColorStop(.22,i===4?'#ff856a':i===5?'#c5eb6b':'#c6d3da');
      cap.addColorStop(1,i===4?'#b33223':i===5?'#759e31':'#7d8e99');
      g.fillStyle=cap; g.beginPath(); g.roundRect(x+4,y+4,152,120,17); g.fill();
      g.fillStyle='#162127'; g.fillText(name,x+80,y+86,130);
      g.fillStyle=i===4?'#981510':'#234640'; g.fillRect(x+57,y+23,46,10);
    });
  });
  const caps=new T.MeshBasicMaterial({map:pad,alphaTest:.5,toneMapped:false});
  for(let i=0;i<keys.length;i++) {
    const x=(i%4-1.5)*45, y=i<4?-85:-121;
    box(m.rubber,[x,y,4],[38,30,6]);
    const uv=add(caps,new T.PlaneGeometry(35,28).translate(x,y,7.5)).attributes.uv;
    for(let j=0;j<uv.count;j++) uv.setXY(j,(i%4+uv.getX(j))/4,((i<4?1:0)+uv.getY(j))/2);
  }
  for(const s of sides) {
    for(const y of [51,-57,-146]) bolt(s*100,y,1);
    box(m.inner,[s*97,-6,0],[5,87,3]);
  }
  // Match the physical right camera’s aspect ratio and share its target.
  const video=new T.MeshBasicMaterial({color:0x070b10});
  add(video,new T.PlaneGeometry(196,81).translate(0,-6,2));
  return {rightMonitor:k.flush(console).get(video),caps};
}

function fascia(k,bolt) {
  const {m,plate,box,rod,add,tube,surface}=k;
  const panel=new T.Group();
  panel.position.set(0,-240,-435);
  panel.rotation.x=-.19;
  k.body.add(panel);
  const profile=[[-383,9],[-338,60],[-241,69],[95,69],[228,64],[482,68],[849,45],[895,-197],[-388,-197]];
  plate(m.rubber,profile,-26,46,3);
  face(k,profile,1,({ctx,ring,label})=>{
    for(const x of [-224,163,476]) ring(x,3,49,'#080c11',6);
    label('ALDERROOK RACING',690,10,13,'#bac5c5');
    ctx.fillStyle='#b5dc34'; ctx.fillRect(583,6,214,2);
    for (let i=0;i<22;i++) {
      ctx.fillStyle='#0b1016'; ctx.fillRect(582+10*i,38,5,44);
    }
  });
  // Ball vents sit in recessed sockets with a knurled bezel and a thumb tab.
  for(const x of [-224,163,476]) {
    for(const [mat,z,r] of [[m.black,4,48],[m.mesh,7,46],[m.inner,10,43],[m.black,12,36]]) {
      rod(mat,[x,3,0],[x,3,z],r+1,r,36);
    }
    add(m.metal,new T.TorusGeometry(43,1.2,6,40).translate(x,3,10));
    for(let i=-2;i<=2;i++) {
      const half=Math.sqrt(34*34-(12*i)**2);
      box(m.rubber,[x,3+i*12,14],[2*half,5,7]);
    }
    box(m.mesh,[x,4,21],[25,8,9]);
    box(m.metal,[x,5,26],[21,2,1.5]);
  }
  for (const [x,y] of [[-321,23],[-152,-40],[125,38],[224,-42],[539,-50],[584,28],[798,28]]) bolt(x,y,1);

  // The rolled edge of the anti-glare pad sweeps around the column.
  const seam = [[-380,17,2],[-323,61,2],[-249,70,2],[-108,71,2],[160,66,2],[472,67,2],[835,48,2]];
  tube(m.rubber,seam,8,false,50);
  const curve=new T.CatmullRomCurve3(seam.map(p=>new T.Vector3(...p)));
  const thread=canvasMap(2048,16,(g,w,h)=>{
    g.fillStyle='#161d21'; g.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=18) {
      g.fillStyle='#939796'; g.fillRect(i,3,12,3);
      g.fillStyle='#a4bb55'; g.fillRect(i+4,10,12,3);
    }
  });
  surface(new T.MeshStandardMaterial({map:thread,roughness:.92,side:T.DoubleSide,
    emissiveMap:thread,emissive:0xffffff,emissiveIntensity:.2}),72,3,(u,v)=>{
    const p=curve.getPointAt(u);
    return [p.x,p.y-3+6*v,p.z+8.15];
  });
  // Red master cut-out with a recessed base, next to the passenger vent.
  rod(m.black,[416,36,0],[416,36,12],21,18,24);
  rod(m.metal,[416,36,12],[416,36,24],9,8,16);
  rod(m.kill,[416,36,24],[453,16,30],13,6,16);
  rod(m.kill,[416,36,23],[416,36,36],14,13,24);
  bolt(416,36,36);
  k.flush(panel);
}

function doorAndColumn(k) {
  const {m,rod,box,tube,surface}=k;
  rod(m.rubber,[0,-325,-520],[0,-300,-406],38,27,28);
  rod(m.gold,[0,-311,-456],[0,-307,-438],35,34,28);
  // Recessed door pull and loop of stitched rescue webbing.
  box(m.rubber,[-376,-298,-392],[61,238,360]);
  box(m.mesh,[-343,-225,-397],[5,72,181]);
  box(m.black,[-340,-225,-397],[4,65,174]);
  for (const z of [-468,-326]) rod(m.metal,[-338,-209,z],[-332,-209,z],5,5,12);
  const belt=canvasMap(256,48,(g,w,h)=>{
    g.fillStyle='#ce2025'; g.fillRect(0,0,w,h);
    for(let i=0;i<w;i+=4) { g.fillStyle='#930a1a'; g.fillRect(i,0,2,h); }
    for(let i=0;i<w;i+=10) for(const j of [4,41]) { g.fillStyle='#ffb79b'; g.fillRect(i,j,6,2); }
  });
  const strap=new T.MeshStandardMaterial({map:belt,side:T.DoubleSide,roughness:.96,emissive:0x250508});
  surface(strap,28,3,(u,v)=>[-337+36*sin(PI*u),-205-37*sin(PI*u)-20*v,-402-41*cos(PI*u)+8*v]);
  tube(m.inner,[[-335,-163,-525],[-334,-162,-417],[-350,-142,-200]],10);
  k.flush();
}

export function vantageCockpit(body,spin,team,car,fine) {
  const accent='#d3f036';
  const k=workshop(['#00716b',accent,accent],false,95,'KERB',0,fine);
  k.noShadow = true;
  const {m}=k;
  const hardware=fittings(k);
  m.kill=new T.MeshStandardMaterial({color:0xdd1122,emissive:0x46030b,roughness:.42});
  k.body.position.set(...car.eye);
  k.body.rotation.y=-PI/2;
  k.body.scale.setScalar(.001);
  body.add(k.body);
  doorAndColumn(k);
  fascia(k,hardware.bolt);
  const {rightMonitor,caps}=rightCamera(k,hardware.bolt);
  const screen=display(k,hardware.bolt);
  const shift=amrWheel(k,spin,hardware,accent);
  let previous;
  const due=cadence();
  return {
    screen,rightMonitor,dispose:k.dispose,
    pitch:-10.7, vantage:true,
    // Give the video monitor breathing room on 4:3 tablets. Leave the
    // saved field of view alone and taper the extra width out at 3:2.
    fov:(aspect,base=68)=>base+Math.min(9,Math.max(0,(1.5-aspect)*40)),
    // Preserve the rack response near centre. At full lock the driver's
    // visual reach stops short of crossing the fixed display.
    wheelAngle:angle=>.86*Math.tanh(angle/.86),
    update(race,entry,replay,night,dt) {
      shift(entry.body.gear,dt);
      const {material}=screen;
      material.color.setScalar(night?.74:1.22);
      m.caps.color.setScalar(night?.62:1);
      caps.color.setScalar(night?.35:.85);
      if (!due(dt,entry.body.gear)) return;
      const data=telemetry(race,entry,replay);
      const key=Object.values(data).join('|');
      if (previous===key) return;
      previous=key;
      paint(material.map.image.getContext('2d'),data);
      material.map.needsUpdate=true;
    },
  };
}
