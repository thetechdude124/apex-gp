import * as T from 'three';
import { workshop, canvasMap, PI, sides, sin, cos } from '../surfaces.js';
import { fittings, face } from '../cockpit/controls.js';
import { steering, pushButton } from './wheel.js';
import { drawDisplay, telemetry } from './instruments.js';
import { cadence } from '../cockpit/readings.js';

// Chassis tubes are in car space. Leave the cage in the exterior model too.
export function dashboard(k,spec) {
  if(k.low) return;
  const {m,rod,tube,loft}=k;
  for(const s of sides) {
    const foot=[-.245,.19,.623*s], corner=[-.205,.974,s*.522];
    tube(m.metal,[foot,corner,[-.2,1.035,s*.411],[-.188,1.061,0]],.022);
    rod(m.mesh,corner,[-.247,.199,-s*.572],.023);
    rod(m.metal,foot,[.938,.591,.64*s],.019);
    rod(m.metal,[-.212,.66,s*.63],[.907,.204,.627*s],.019);
    const leg=[[.967,.178,.657*s],[.964,.641,.66*s],[.958,.754,.676*s],
      [.798,.855,.646*s],[.6,.938,.585*s],[.403,.985,.494*s],[.273,1.016,.472*s],[-.184,1.04,.49*s]];
    tube(m.metal,leg,.019,false,52);
    tube(m.rubber,leg.slice(2,6),.023,false,38);
    for(const i of [2,4]) {
      const band=u=>leg[i].map((v,j)=>v+u*(leg[i+1][j]-v));
      rod(m.mesh,band(.24),band(.315),.024,.024,20);
      rod(m.black,band(.258),band(.299),.0245,.0245,20);
    }
  }
  if(k.racing || k.onboard) return;
  const [x,y,z]=spec.eye;
  loft(m.carbon,[
    [x+.477,y-.205,y-.077,.135,-z,.26],
    [x+.511,y-.216,y-.071,.137,-z,.27],
    [x+.628,y-.198,y-.116,.107,-z,.44],
    [x+.744,y-.189,y-.162,.076,-z,.71],
  ],-1,24,36);
}

// Millimetres from the driver's eyes, positive Z towards the driver.
function panel(k,x,y,z,pitch,yaw=0,roll=0) {
  const group=new T.Group();
  group.position.set(x,y,z);
  group.rotation.set(pitch,yaw,roll,'YXZ');
  k.body.add(group);
  return group;
}

function bosch(k,{bolt}) {
  const {m,plate,add,tube}=k;
  const pod=panel(k,0,-127,-531,-.25);
  pod.scale.setScalar(1.13);
  const half=[[29,66],[73,63],[109,57],[126,49],[132,40],[127,-52],[120,-64]];
  const surround=[...half,...half.map(([x,y])=>[-x,y]).reverse()];
  plate(m.rubber,surround,-41,70,4);
  face(k,surround,-1,()=>{});
  const bezel=[[-118,45],[-108,53],[108,53],[118,45],[118,-40],[110,-57],[-110,-57],[-118,-40]];
  plate(m.inner,bezel,.5,3,1.5);
  for(const s of sides) {
    for(const y of [39,-33]) bolt(s*113,y,4);
    for(let y=-24;y<=30;y+=9) k.box(m.black,[s*113,y,4],[5,2,1]);
  }
  // The overhung lip curves up over the shift lamps and around both sides.
  tube(m.carbon,surround.slice(0,6).reverse().concat(surround.slice(-6).reverse())
    .map(([x,y])=>[x,y,7+10*(1-Math.abs(x)/132)]),4,false,46);
  face(k,[[-104,-48],[104,-48],[104,-57],[-104,-57]],4,({label})=>{
    label('Motorsport',-84,-52,5.6,'#bdc5d2');
    label('TELEMETRY',83,-52,7.5);
  });
  const map=canvasMap(704,320,g=>drawDisplay(g,{
    speed:183,rpm:7240,gear:4,throttle:18,brake:0,leds:12,compound:'M',tyre:'96%',
    time:'1:12.4',status:'-0.12',session:'P4   L3',
  }));
  const lcd=new T.MeshBasicMaterial({map,toneMapped:false});
  add(lcd,new T.PlaneGeometry(211,96).translate(0,1,4));
  return k.flush(pod).get(lcd);
}

function rightCamera(k,{bolt}) {
  const {m,plate,box}=k;
  const monitor=panel(k,314,-120,-419,-.235,-.45,.09);
  monitor.scale.setScalar(.84);
  const frame=[[-110,46],[-103,55],[103,55],[110,46],[110,-49],[103,-55],[-103,-55],[-110,-49]];
  // Twin supports run down behind the auxiliary screen into the scuttle.
  for(const x of [-65,65]) {
    box(m.mesh,[x,-67,-24],[12,52,16]);
    box(m.black,[x,-89,-26],[28,8,42]);
  }
  plate(m.rubber,frame,-26,44,4);
  plate(m.mesh,frame,-2,3,1);
  face(k,frame,1,({ctx,label})=>{
    ctx.fillStyle='#07080b'; ctx.fillRect(-104,-38,208,89);
    label('Emberfin Rondo',-69,46,11.3);
    label('RIGHT CAM',48,46,11.6);
    ctx.fillStyle='#42ffab'; ctx.fillRect(87,-49,6,6);
    for (const [i,c] of ['#12ae68','#f4f9fc','#f72830'].entries()) {
      ctx.fillStyle=c; ctx.fillRect(-40+i*9,-49,9,6);
    }
  });
  for(const x of [-101,101]) bolt(x,45,1);
  box(m.black,[0,-5,1],[206,87,1]);
  const lcd=new T.MeshBasicMaterial({color:0x06080b});
  k.add(lcd,new T.PlaneGeometry(202,83).translate(0,-5,2));
  return k.flush(monitor).get(lcd);
}

function vent(k,x,y,z,r) {
  const {m,rod,box}=k;
  for(const [mat,scale,h] of [[m.black,1,3],[m.metal,.94,5],[m.mesh,.91,7],[m.black,.85,8]]) {
    rod(mat,[x,y,z],[x,y,z+h],r*scale+1,r*scale,40);
  }
  for(let i=0;i<8;i++) {
    const a=PI*i/4;
    box(m.inner,[x+.47*r*cos(a),y+.47*r*sin(a),z+9],[.74*r,3,5],a+.2);
  }
  rod(m.mesh,[x,y,z+8],[x,y,z+13],r*.26,r*.19,22);
  rod(m.metal,[x,y,z+13],[x,y,z+15],r*.14,r*.12,22);
}

function fascia(k,{bolt}) {
  const {m,plate,tube,box,surface}=k;
  const dash=panel(k,0,-213,-476,-.25);
  const outline=[[-307,33],[-283,75],[-242,89],[-166,85],[-152,76],[-146,-5],[146,-5],[150,36],[229,30],
    [452,55],[545,72],[803,75],[859,64],[885,23],[867,-120],[540,-94],[437,-69],[-304,-67]];
  plate(m.rubber,outline,-21,36,3);
  face(k,outline,1,({ctx,ring})=>{
    ring(-212,26,46,'#0b0b0f',6);
    ctx.fillStyle='#090a0c';
    for(let i=0;i<26;i++) ctx.fillRect(570+i*9,-28,5,43);
    // Seam at the stitched edge of the dash cover.
    for(let x=236;x<810;x+=8) {
      ctx.fillStyle='#82838b'; ctx.fillRect(x,-42,5,1);
      ctx.fillStyle='#11131c'; ctx.fillRect(x,-40,5,1);
    }
  });
  for(const line of [outline.slice(0,5),outline.slice(7,14)]) {
    tube(m.rubber,line.map(([x,y])=>[x,y,1]),5,false,34);
  }
  for(const [x,y] of [[-287,25],[-284,-42],[-132,-42],[163,32],[473,-33],[550,23],[821,-41]]) bolt(x,y,1);
  vent(k,-212,26,2,44);
  // Carbon passenger air duct, recessed metal louvres and tab.
  const duct=[[145,10],[151,29],[228,24],[262,6],[262,-17],[248,-22],[158,-21],[141,-10]];
  plate(m.mesh,duct,6,6,4);
  plate(m.black,duct.map(([x,y])=>[204+(x-204)*.91,y*.81]),11,4,2);
  for(let i=0;i<3;i++) box(m.rubber,[200+i*3,-8+i*9,15],[96-i*6,3,6],-.08);
  box(m.mesh,[198,1,18],[23,6,6],-.08);
  k.flush(dash);

  // The door release hangs forward of the side intrusion bars.
  const strap=canvasMap(128,64,(g,w,h)=>{
    g.fillStyle='#b61520'; g.fillRect(0,0,w,h);
    g.fillStyle='#f35a54';
    for(let x=0;x<w;x+=4) for(const y of [4,58]) g.fillRect(x,y,2.5,2);
    g.fillStyle='#4c101333';
    for(let y=0;y<h;y+=3) g.fillRect(0,y,w,1);
  });
  const web=new T.MeshStandardMaterial({map:strap,roughness:.95,side:T.DoubleSide,emissive:0x300509});
  box(m.black,[-339,-221,-333],[25,68,142]);
  surface(web,26,3,(u,v)=>[-322+22*sin(PI*u),-197-63*sin(PI*u)+v*5,-332-33*cos(PI*u)-19*v]);
  k.flush();
}

function consolePanel(k,{bolt}) {
  const {m,plate,box,rod}=k;
  const stack=panel(k,327,-321,-393,-.4,-.29,.035);
  const edge=[[-113,101],[-102,113],[103,113],[114,101],[97,-123],[75,-227],[-73,-227],[-89,-121]];
  plate(m.rubber,edge,-31,56,3);
  face(k,edge,1,({label,ring})=>{
    label('BRAKE',-91,40,9);
    ring(-87,82,12,'#db2427',2);
    label('FIRE',-87,59,6);
    for(let i=0;i<4;i++) {
      const x=-51+i*44;
      label(['IGN','MASTER','MARSHAL','SP'][i],x,57,6.3);
      for(let j=0;j<4;j++) {
        const ink=['#ff4641','#7bff71','#558cff','#ffbf30'][j];
        const y=32-j*41;
        label([['START','CRANK','PBX RES','AUX'],['STD','24H','COCKPIT','M3'],['RAIN','WET','DEFROST','M2'],['AC ON','FAN','FUNC','M4']][j][i],x,y+14,6.2,ink);
        ring(x,y,10,ink);
      }
    }
  });
  for(const x of [-101,101]) bolt(x,101,1);
  for(const x of [-79,85]) bolt(x,-110,1);
  rod(m.garnet,[-87,82,1],[-87,82,14],11,10,24);
  for(let i=0;i<4;i++) {
    const x=-51+i*44;
    box(m.black,[x,83,4],[28,36,10]);
    plate(m.paint,[[x-11,98],[x+11,98],[x+9,66],[x-9,66]],16,14,2);
    box(m.metal,[x,99,19],[24,3,5]);
    for(let j=0;j<4;j++) pushButton(k,x,32-j*41,1,['#ff4231','#57ff50','#397bff','#ffbc37'][j],9.8);
  }
  vent(k,0,-167,1,48);
  k.flush(stack);
}

export function ferrariCockpit(body,spin,team,car,fine) {
  const accent=team.color2 || '#ef232c';
  const k=workshop(['#b51119',accent,accent],false,null,null,0,fine);
  k.noShadow = true;
  const hardware=fittings(k);
  const {body:dash,m,rod}=k;
  m.metal.emissive.set(0x4e5159);
  m.metal.color.set(0xc1c5ce);
  m.metal.roughness=.29;
  m.mesh.emissive.set(0x282b33);
  m.paint.emissive.set(0x470b0a);
  m.garnet.emissive.set(0x35070a);
  dash.position.set(...car.eye);
  dash.rotation.y=-PI/2;
  dash.scale.setScalar(.001);
  body.add(dash);
  rod(m.mesh,[0,-282,-564],[0,-262,-414],38,24,28);
  rod(m.gold,[0,-269,-463],[0,-266,-445],31,31,28);
  k.flush();
  fascia(k,hardware);
  consolePanel(k,hardware);
  const screen=bosch(k,hardware);
  const rightMonitor=rightCamera(k,hardware);
  const shift=steering(k,spin,accent);
  let last;
  const due=cadence();
  return {
    screen,rightMonitor,dispose:k.dispose,
    // Match the showroom at rest. Open the default view on 4:3 displays
    // to keep the outer edge of the right monitor within the frame.
    pitch:-9.65,
    fov:(aspect,base=68)=>base+Math.min(10,Math.max(0,(1.6-aspect)*34)),
    update(race,entry,replay,night,dt) {
      shift(entry.body.gear,dt);
      const {material}=screen;
      material.color.setScalar(night ? .63 : 1.26);
      m.caps.color.setScalar(night ? .54 : 1.3);
      if(!due(dt,entry.body.gear)) return;
      const data=telemetry(race,entry,replay);
      const key=Object.values(data).join('|');
      if(key===last) return;
      last=key;
      drawDisplay(material.map.image.getContext('2d'),data);
      material.map.needsUpdate=true;
    },
  };
}
