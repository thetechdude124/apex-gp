import * as T from 'three';
import { canvasMap, workshop, PI, sides, sin, cos } from '../surfaces.js';
import { fittings, face } from '../cockpit/controls.js';
import { orecaWheel } from './wheel.js';
import { drawWheel, wheelData } from './instruments.js';
import { cadence } from '../cockpit/readings.js';

// Local units in mm, X right, Y up and Z towards the driver's seat.
export function orecaDriver(body,spin,team,car,fine) {
  const accent=team.color2 || '#00b878';
  const k=workshop([team.color,accent,accent],false,car.number,'Rillstone',0,fine);
  k.noShadow = true;
  const hardware=fittings(k);
  const {m,body:dash}=k;
  dash.position.set(...car.eye);
  dash.rotation.y=-PI/2;
  dash.scale.setScalar(.001);
  body.add(dash);
  const rightMonitor=monitor(k,hardware);
  const pad=consolePanel(k,hardware);
  const sleeve=overalls(k,accent);
  const {screen,shift}=orecaWheel(k,spin,hardware,accent);
  let last;
  const due=cadence();
  return {
    oreca:true,screen,rightMonitor,sleeve:{material:sleeve},dispose:k.dispose,
    update(race,entry,replay,night,dt) {
      shift(entry.body.gear,dt);
      const lcd=screen.material;
      lcd.color.setScalar(night ? .72 : 1.32);
      m.caps.color.setScalar(night ? .49 : 1.15);
      pad.emissiveIntensity=night ? .68 : .39;
      if(!due(dt,entry.body.gear)) return;
      const data=wheelData(race,entry,replay);
      const key=Object.values(data).join('|');
      if(key===last) return;
      last=key;
      drawWheel(lcd.map.image.getContext('2d'),data);
      lcd.map.needsUpdate=true;
    },
  };
}

function monitor(k,{bolt}) {
  const {m,plate,body,box}=k;
  const unit=new T.Group();
  unit.position.set(346,-134,-444);
  unit.rotation.set(-.23,-.51,.105,'YXZ');
  unit.scale.set(.932,.961,1);
  body.add(unit);
  const rim=[[-102,49],[-94,57],[94,57],[102,49],[102,-49],[93,-57],[-93,-57],[-102,-49]];
  // Attach the swivel behind the tilted face, in the monitor's frame.
  k.rod(m.rubber,[0,-54,-123],[0,-22,-31],23,26);
  plate(m.rubber,rim,-20,34,2.2);
  plate(m.mesh,rim,-2,3,.9);
  face(k,rim,1,({ctx,label})=>{
    ctx.fillStyle='#050809';ctx.fillRect(-97,-39,194,84);
    ctx.fillStyle='#00ffc1';ctx.fillRect(72,-50,5,5);
    label('P2',-72,47,10,'#91a6bc');
    label('RIGHT CAM',0,47,12.5);
    label('Rillstone',-64,-51,7,'#b6bbc1');
  });
  box(m.black,[0,-2,2],[193,82,2]);
  box(m.inner,[0,57,5],[187,3,14]);
  for(const s of sides) {
    bolt(91*s,44,1);
    bolt(91*s,-49,1);
  }
  const feed=new T.MeshBasicMaterial({color:0x06080a});
  k.add(feed,new T.PlaneGeometry(188,77.5).translate(0,-2,3.5));
  return k.flush(unit).get(feed);
}

// Backlit membrane keys, recessed isolator and wire-guarded helmet fan.
// The camera takes the top of the navigator-side panel in this installation.
function consolePanel(k,{bolt}) {
  const {m,body,plate,rod,box,tube}=k;
  const panel=new T.Group();
  panel.position.set(312,-254,-410);
  panel.rotation.set(-.39,-.54,.185,'YXZ');
  body.add(panel);
  const rim=[[-150,37],[-138,51],[140,51],[150,41],[150,-99],[-150,-99]];
  plate(m.rubber,rim,-18,30,2);
  const rows=[['IGN','FUEL','PIT','TC','FAN'],['AC','+','−','R','LGT'],
    ['S+','S−','L','W','PMP'],['LO','HI','INT','WIP','ECU']];
  const keypad=face(k,rim,0,({ctx,label,ring})=>{
    ctx.fillStyle='#080b0e';ctx.fillRect(-39,-44,124,109);
    for(let i=0;i<4;i++) for(let j=0;j<5;j++) {
      const x=-25+j*24,y=30-i*24;
      ctx.fillStyle='#41454a';
      ctx.beginPath();ctx.roundRect(x-10,-y-10,20,21,3);ctx.fill();
      ctx.fillStyle=(i===0 && j<2) ? '#b0ffe0' : i===1 && j===3 ? '#ffda5f' : '#e1e7e8';
      ctx.beginPath();ctx.roundRect(x-8,-y-8,16,16,2);ctx.fill();
      label(rows[i][j],x,y,rows[i][j].length>2?6.2:9,'#050810');
    }
    ring(110,19,20,'#ff512c',2);
    label('MASTER',110,-6,8);
    label('START',110,-53,7,'#46ffb5');
    ring(110,-31,14,'#4bff9e',2);
    label('RILLSTONE DART',17,-76,13);
  });
  for(const s of sides) bolt(138*s,39,1);
  rod(m.black,[110,19,1],[110,19,9],17,16,26);
  box(m.garnet,[110,19,13],[10,33,14],-.52);
  rod(m.black,[110,-31,0],[110,-31,8],12,10,22);
  rod(m.trim,[110,-31,8],[110,-31,12],8,7,22);
  const x=-93, y=-9;
  rod(m.mesh,[x,y,0],[x,y,4],46,46,32);
  rod(m.black,[x,y,4],[x,y,6],43,43,36);
  for(let i=0;i<7;i++) {
    const a=i*2*PI/7;
    box(m.rubber,[x+24*cos(a),y+24*sin(a),7],[32,11,2],a+.27);
  }
  for(const r of [14,23,32,41]) {
    tube(m.metal,Array.from({length:24},(_,i)=>[x+r*cos(i*PI/12),y+r*sin(i*PI/12),11]),1.2,true,32);
  }
  for(const s of sides) {
    rod(m.metal,[x-31,y-s*31,12],[x+31,y+s*31,12],1.4);
    for(const t of sides) bolt(x+32*s,y+t*32,4);
  }
  rod(m.mesh,[x,y,9],[x,y,15],11,10,18);
  bolt(x,y,15);
  k.flush(panel);
  return keypad;
}

// A single pair of Nomex sleeves. Put the seams and quilted elbow panels
// on the existing tapered arm rig so the cuffs stay in contact with the gloves.
function overalls(k,accent) {
  const map=canvasMap(384,512,(g,w,h)=>{
    g.fillStyle='#212531';g.fillRect(0,0,w,h);
    for(let y=72;y<h;y+=69) {
      const shade=g.createLinearGradient(0,y,0,y+69);
      shade.addColorStop(0,'#080a0f');shade.addColorStop(.18,'#222733');
      shade.addColorStop(.62,'#323644');shade.addColorStop(1,'#171b23');
      g.fillStyle=shade; g.fillRect(0,y,w,69);
    }
    for(let x=0;x<w;x+=96) {
      g.fillStyle='#141820';g.fillRect(x,0,12,h);
      g.fillStyle='#86899c';for(let y=0;y<h;y+=8) g.fillRect(x+4,y,1.6,5);
    }
    g.fillStyle='#101219';g.fillRect(0,0,w,49);
    g.fillStyle=accent;g.fillRect(0,49,w,16);
    g.fillStyle='#dee2ee';g.fillRect(0,70,w,5);
    for(let x=0;x<w;x+=4) for(let y=0;y<h;y+=4) {
      g.fillStyle='#05070b50';g.fillRect(x,y,2,2);
    }
  });
  const fabric=new T.MeshStandardMaterial({map,roughness:.95,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.17});
  k.own.add(fabric);
  return fabric;
}
