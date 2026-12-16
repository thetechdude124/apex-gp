import * as T from 'three';
import { workshop, canvasMap, PI, sides } from '../surfaces.js';
import { fittings, face } from '../cockpit/controls.js';
import { cadillacWheel, cadillacSleeve } from './wheel.js';
import { drawWheel, drawLights, drawStatus, telemetry, parked } from './instruments.js';
import { cadence } from '../cockpit/readings.js';

export function cadillacFov(setting,aspect) {
  // Preserve the driver's adjustment. Give the two outer displays some
  // breathing room on narrower windows, without fisheye on ultrawides.
  const fit=Math.atan(1.199/aspect)*360/PI;
  return Math.min(110,setting-2 + Math.max(0,Math.min(23,fit-66)));
}

// The tub, switch pad and monitors are fixed. Coordinates here are mm
// right, up and back relative to the driver's eye before harness travel.
export function cadillacCockpit(body,spin,team,car,fine=1) {
  const accent=team.color2 || '#e12d3f';
  const k=workshop([team.color,accent,accent],false,null,null,0,fine);
  k.noShadow = true;
  const hardware=fittings(k), {m}=k;
  const dash=k.body;
  dash.position.set(...car.eye);
  dash.rotation.y=-PI/2;
  dash.scale.setScalar(.001);
  body.add(dash);
  m.carbon.emissive.set(0x10141a);
  m.carbon.map.repeat.set(.028,.028);
  m.black.emissive.set(0x07080b);
  m.inner.emissive.set(0x0e1115);
  const lcd=(w,h,width,height,x,y,z,draw,cutout=false)=>{
    const map=canvasMap(w,h,g=>draw(g,parked));
    map.generateMipmaps=false;
    map.minFilter=T.LinearFilter;
    map.anisotropy=1;
    const mat=new T.MeshBasicMaterial({map,toneMapped:false,alphaTest:cutout?.45:0});
    k.add(mat,new T.PlaneGeometry(width,height).translate(x,y,z));
    return mat;
  };
  fascia(k,hardware);
  const indicators=switchPad(k,hardware);
  const rightMonitor=rightCam(k,hardware);
  const status=marshalPanel(k,hardware,lcd);
  const {screen,lights,pull}=cadillacWheel(k,spin,hardware,accent,lcd);
  // Independent invalidation keeps the arc and the fixed panel from
  // uploading new textures when only the rev counter is moving.
  function painter(mesh,draw) {
    const {material}=mesh, {map}=material, g=map.image.getContext('2d');
    let previous;
    return (data,key,night)=>{
      material.color.setScalar(night ? .62 : 1.28);
      if(previous===key) return;
      previous=key;
      draw(g,data);
      map.needsUpdate=true;
    };
  }
  const wheel=painter(screen,drawWheel), arc=painter(lights,drawLights), panel=painter(status,drawStatus), due=cadence();
  return {
    cadillac:true, screen, rightMonitor, status, lights, sleeve:cadillacSleeve(k,team.color), dispose:k.dispose,
    pitch:-8.7, fov:(aspect,base=68)=>cadillacFov(base,aspect),
    update(race,entry,replay,night,dt) {
      pull(entry.body.gear,dt);
      if(!due(dt,entry.body.gear)) return;
      const d=telemetry(race,entry,replay);
      wheel(d,[d.gear,d.speed,d.rpm,d.shift,d.throttle,d.brake,d.time,d.compound,d.tyre,d.charge].join('|'),night);
      arc(d,d.shift ? (d.flash ? 14:13) : d.leds,night);
      panel(d,d.title+'|'+d.value,night);
      indicators(race.rain>.02 || (race.wetness>.3 && d.speed>72),night);
      m.caps.color.setScalar(night ? .44 : 1);
    },
  };
}

function at(k,x,y,z,pitch,yaw=0,roll=0) {
  const group=new T.Group();
  group.position.set(x,y,z);
  group.rotation.set(pitch,yaw,roll,'YXZ');
  k.body.add(group);
  return group;
}

function fascia(k,{bolt}) {
  const {m,box,plate,tube,rod}=k;
  rod(m.carbon,[0,-239,-510],[0,-199,-411],42,28,24);
  rod(m.metal,[0,-211,-443],[0,-205,-427],32,32,24);
  rod(m.gold,[0,-205,-427],[0,-199,-412],31,30,24);
  // Padding follows the inside of the structural windscreen hoop.
  for(const s of sides) {
    const leg=t=>[147+s*(337+117*t),96-332*t,-214-516*t];
    tube(m.rubber,[leg(0),leg(.22),leg(.62),leg(1)],16,false,16);
    for(const t of [.18,.72]) rod(m.mesh,leg(t),leg(t+.019),17,17,16);
  }
  // The upper rail turns into the padding, just inside the roof skin.
  const rail=Array.from({length:33},(_,i)=>{
    const u=i/16-1;
    return [147+337*u,143-47*u*u,-282+68*u*u];
  });
  for(const s of sides) {
    const p=rail[s<0?0:32];
    k.oval(m.rubber,p,[16.5,17,17]);
    tube(m.rubber,[p,[147+345*s,103,-174],[147+351*s,97,-30]],15,false,16);
  }
  tube(m.rubber,rail,14,false,36);
  tube(m.mesh,rail.map(([x,y,z])=>[x,y-10,z+9]),1.3,false,34);
  // Red door release webbing, with a folded and stitched return.
  box(m.carbon,[-321,-268,-272],[27,176,300]);
  box(m.black,[-306,-228,-266],[11,72,145]);
  const strap=(u,v)=>[-298+39*Math.sin(PI*u),-213-46*Math.sin(PI*u)+4*v,-293+55*u+18*v];
  k.surface(m.garnet,18,3,strap);
  m.garnet.emissive.set(0x4b0002);
  for(const v of [.1,.9]) tube(m.metal,Array.from({length:16},(_,i)=>strap(i/15,v)),.65,false,16);
  k.flush();
  const panel=at(k,0,-235,-464,-.32);
  const outline=[[-342,12],[-289,49],[-145,55],[-76,62],[75,62],[145,55],[456,48],[583,24],[621,-149],[-342,-149]];
  plate(m.inner,outline,-33,59,3);
  face(k,outline,1,({ring,ctx})=>{
    ctx.fillStyle='#06090c';
    for(let i=0;i<22;i++) ctx.fillRect(354+i*7,-35,3,36);
    // Harness seam under the stitched lip of the carbon panel.
    ctx.fillStyle='#999c9e';
    for(let x=-260;x<452;x+=8) ctx.fillRect(x,-39-8*Math.exp(-((x/140)**2)),4,1.5);
    ring(-265,-38,35,'#06070b',7);
  });
  const edge=outline.slice(0,8).map(([x,y])=>[x,y,2]);
  tube(m.rubber,edge,6.5,false,44);
  tube(m.mesh,edge.map(([x,y])=>[x,y-4,7]),1.2,false,44);
  for(const [x,y] of [[-319,7],[-160,41],[-134,-55],[140,44],[343,38],[507,25]]) bolt(x,y,2);
  // Deep metal eyeball vent with adjustable louvers and a centre tab.
  for(const [mat,r,z] of [[m.black,36,3],[m.mesh,33,7],[m.metal,30,9],[m.black,28,10]]) {
    rod(mat,[-265,-38,1],[-265,-38,z+2],r+1,r,36);
  }
  for(let i=-3;i<=3;i++) box(m.rubber,[-265,-38+i*7,13],[2*Math.sqrt(27**2-(i*7)**2),2.7,6]);
  box(m.metal,[-265,-38,17],[16,5,6]);
  // The recessed footwell remains visible at wider FOVs.
  plate(m.carbon,[[-166,-57],[166,-57],[139,-190],[-139,-190]],-16,19,2);
  for(const side of sides) {
    tube(m.mesh,[[side*121,-69,1],[side*116,-102,4],[side*103,-158,19]],4,false,12);
    bolt(side*120,-89,3);
  }
  k.flush(panel);
}

function switchPad(k,{bolt,button}) {
  const {m,plate,box,rod,tube}=k;
  const panel=at(k,353,-270,-394,-.51,-.51,.2);
  const outline=[[-99,41],[-92,49],[92,49],[99,41],[99,-85],[-99,-85]];
  plate(m.rubber,outline,-14,24,2.5);
  face(k,outline,1,({label,ring,ctx})=>{
    ctx.fillStyle='#d7ff32';
    ctx.fillRect(-93,-43,126,12);
    for(let i=0;i<5;i++) label(i+1,-80+25*i,37,9,'#0a1006');
    for(const [i,name] of ['WIP','WASH','FAN','RAIN','LIGHT','AUX','PUMP','RAD','DIM','ACK'].entries()) {
      const x=-80+i%5*25,y=17-37*Math.floor(i/5);
      label(name,x,y-15,6.4);
      ring(x,y,11,'#dfff41',1.2);
      button(x,y,1,i===3||i===4?'#cce83e':'#303a42');
    }
    label('MASTER',65,35,8);
    ring(65,7,23,'#efefeb',2.5);
    label('FIRE',65,-30,8,'#ff7550');
  });
  for(const x of [-93,93]) for(const y of [39,-57]) bolt(x,y,1);
  rod(m.mesh,[65,7,1],[65,7,9],21,18,28);
  rod(m.garnet,[65,7,9],[65,7,18],16,16,28);
  box(m.red,[66,9,21],[10,34,8],-.5);
  tube(m.garnet,[[49,-45,0],[48,-49,28],[66,-52,44],[81,-44,26],[80,-43,0]],4,false,25);
  for(let i=0;i<4;i++) tube(i===1?m.garnet:i===2?m.mesh:m.inner,[[96,18-11*i,-6],[137,10-11*i,-15],[154,-15-12*i,-40],[151,-84,-96]],3.7);
  const lamps=[-80,-5,20].map(x=>{
    const lens=new T.MeshBasicMaterial({color:0x1c2830});
    rod(lens,[x,17,8.5],[x,17,9],4.5,4.5,16);
    return lens;
  });
  k.flush(panel);
  return (rain,night)=>{
    lamps[0].color.set(rain ? 0x5ad4ff : 0x1c2830);
    lamps[1].color.set(rain ? 0xff9137 : 0x1c2830);
    lamps[2].color.set(night ? 0x5aff91 : 0x1c2830);
  };
}

function rightCam(k,{bolt}) {
  const {m,plate,rod}=k;
  const mount=at(k,381,-148,-431,-.26,-.64,.147);
  mount.scale.setScalar(.776);
  const outline=[[-99,43],[-92,51],[92,51],[99,43],[99,-43],[93,-49],[-93,-49],[-99,-43]];
  rod(m.mesh,[10,-41,-22],[10,-94,-40],16,22,20);
  plate(m.rubber,outline,-23,42,3);
  plate(m.mesh,outline,-1,1.5,.5);
  face(k,outline,1,({ctx,label})=>{
    ctx.fillStyle='#030608'; ctx.fillRect(-94,-31,188,77);
    label('RIGHT CAM',-44,40,11.5);
    label('VESPERWEALD PIKE',50,40,8,'#bdc6cf');
    ctx.fillStyle='#45ff8e'; ctx.fillRect(-86,-43,5,6);
  });
  for(const s of sides) for(const y of [41,-40]) bolt(s*94,y,2);
  const display=new T.MeshBasicMaterial({color:0x030609});
  k.add(display,new T.PlaneGeometry(184,184*160/392).translate(0,-7,2));
  return k.flush(mount).get(display);
}

function marshalPanel(k,{bolt},lcd) {
  const {m,plate,box}=k;
  const panel=at(k,-268,-126,-291,-.314,.67,-.184);
  panel.scale.setScalar(.657);
  const outline=[[-72,25],[-65,33],[65,33],[72,25],[72,-27],[66,-33],[-66,-33],[-72,-27]];
  plate(m.rubber,outline,-20,37,3);
  plate(m.mesh,outline,-2,2,1);
  box(m.black,[0,0,1],[130,59,2]);
  plate(m.inner,[[-26,-24],[26,-24],[16,-66],[-16,-66]],-37,23,3);
  box(m.mesh,[0,-52,-25],[29,16,3]);
  for(const x of [-10,10]) bolt(x,-52,-23);
  k.tube(m.black,[[0,-61,-30],[14,-75,-50],[63,-86,-123],[70,-90,-160]],5,false,16);
  for(const s of sides) for(const y of [-23,23]) bolt(s*68,y,1);
  const mat=lcd(360,156,124,54,0,0,3,drawStatus);
  return k.flush(panel).get(mat);
}
