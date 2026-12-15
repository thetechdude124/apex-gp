import * as T from 'three';
import { workshop, canvasMap, PI, sides } from '../surfaces.js';
import { fittings, face } from '../cockpit/controls.js';
import { drawInstruments, readings, sample } from './instruments.js';
import { racingWheel } from './wheel.js';

// The DDU is bolted to the column shroud. Only the quick release, wheel,
// paddles and hands turn. Local axes are across, up and towards the driver.
export function porscheCockpit(body, spin, team, car) {
  const accent = team.color2 || '#e82837';
  const k = workshop([team.color,accent,accent],false);
  const hardware = fittings(k);
  const dash = k.body;
  dash.position.set(...car.eye);
  dash.rotation.y = -PI/2;
  dash.scale.setScalar(.001);
  body.add(dash);
  const {m,rod} = k;
  rod(m.mesh,[0,-245,-493],[0,-226,-388],37,24,32);
  rod(m.gold,[0,-231,-421],[0,-228,-403],31,31,32);
  const gt3 = car.design == null;
  driverDoor(k,gt3);
  k.flush();
  const rightMonitor = fascia(k, hardware, gt3);
  const screen = cluster(k, hardware);
  const shift = racingWheel(k, spin, hardware, accent);
  let last;
  return {
    screen, rightMonitor, dispose:k.dispose,
    update(race,entry,replay,night,dt) {
      shift(entry.body.gear,dt);
      const data = readings(race, entry, replay);
      const key = Object.values(data).join('|');
      const {material} = screen;
      material.color.setScalar(night ? .75 : 1.45);
      m.caps.color.setScalar(night ? .34 : 1);
      if (key === last) return;
      last = key;
      drawInstruments(material.map.image.getContext('2d'),data);
      material.map.needsUpdate = true;
    },
  };
}

function driverDoor(k,gt3) {
  const {m,box,rod,surface,tube,add}=k;
  // A recessed pull and a short loop of webbing in the door card.
  const x=gt3 ? -325 : -383;
  box(m.rubber,[x-13,-308,-405],[56,224,335]);
  box(m.mesh,[x+15,-234,-405],[5,65,156]);
  box(m.black,[x+19,-234,-405],[5,54,146]);
  for(const z of [-485,-325]) rod(m.metal,[x+14,-234,z],[x+19,-234,z],4,4,8);
  const strap=canvasMap(256,64,(g,w,h)=>{
    g.fillStyle='#bd1125'; g.fillRect(0,0,w,h);
    g.fillStyle='#730e13';
    for(let i=0;i<w;i+=4) g.fillRect(i,0,1,h);
    g.fillStyle='#ff7b68';
    for(let i=0;i<w;i+=9) for(const y of [5,57]) g.fillRect(i,y,6,2);
  });
  const fabric=new T.MeshStandardMaterial({map:strap,side:T.DoubleSide,roughness:.82,emissive:0x280609});
  surface(fabric,24,3,(u,v)=>[x+20+30*Math.sin(PI*u),-219-43*Math.sin(PI*u)+4*v,-397-40*Math.cos(PI*u)-17*v]);
  if(gt3) {
    // Pad the exposed front leg of the earlier car's cage.
    const leg=t=>{
      const inset=40*(1-t)**2;
      return [-212-93*t+inset,140-440*t-inset,-305-285*t+inset];
    };
    const path=new T.CatmullRomCurve3([[-176,127,-12],leg(0),leg(.34),leg(.72),leg(1)]
      .map(p=>new T.Vector3(...p)));
    add(m.rubber,new T.TubeGeometry(path,48,29,24));
    for(const t of [.47,.74]) rod(m.mesh,path.getPointAt(t).toArray(),path.getPointAt(t+.018).toArray(),30,30,24);
    tube(m.rubber,[[-321,-179,-574],[-337,-172,-430],[-346,-148,-145]],11);
  }
}

function cluster(k, {bolt}) {
  const {m,plate,box,body,add} = k;
  const pod = new T.Group();
  pod.position.set(0,-153,-460);
  pod.rotation.x=-.3;
  body.add(pod);
  const outline = [[-119,40],[-109,53],[109,53],[119,40],[119,-42],[103,-54],[-103,-54],[-119,-42]];
  plate(m.rubber,outline,-43,75,4);
  plate(m.mesh,outline,-3,3,1);
  plate(m.black,outline.map(([x,y])=>[x*.986,y*.963]),-1,2,.5);
  for(const s of sides) {
    for(const t of sides) bolt(s*110,35*t,.4);
    box(m.rubber,[s*115,3,0],[5,69,7]);
  }
  // The visor tapers into the side cheeks of the enclosure.
  plate(m.inner,[[-124,45],[-110,56],[110,56],[124,45],[109,51],[-109,51]],-27,85,1);
  const map = canvasMap(640,256,g=>drawInstruments(g,sample));
  const lcd = new T.MeshBasicMaterial({map,toneMapped:false});
  add(lcd,new T.PlaneGeometry(200,78).translate(0,0,1.5));
  return k.flush(pod).get(lcd);
}

function fascia(k, {bolt}, gt3) {
  const {m,rod,box,plate,body,tube} = k;
  const panel = new T.Group();
  panel.position.set(0,-238,-459);
  panel.rotation.x=-.32;
  body.add(panel);
  const edge = gt3 ? -313 : -354;
  const outline = [[edge,30],[edge+40,63],[135,63],[215,57],[839,57],[852,-154],[edge,-154]];
  plate(m.rubber,outline,-26,47,2);
  face(k,outline,1,({ctx,ring})=>{
    for(const x of [-222,191]) ring(x,3,49,'#090b0e',5);
    ctx.fillStyle='#101115';
    for (let i=0;i<24;i++) ctx.fillRect(574+8*i,-25,4,45);
  });
  for(const [x,y] of [[edge+16,18],[-292,-47],[-148,24],[135,25],[249,23],[240,-45],[503,5]]) bolt(x,y,1);
  for(const x of [-222,191]) {
    // Recessed, concentric metal air vents with adjustable horizontal vanes.
    for(const [mat,r,z] of [[m.black,48,4],[m.metal,44,7],[m.mesh,41,9],[m.black,38,10]]) {
      rod(mat,[x,3,0],[x,3,z],r+2,r,48);
    }
    for(let i=-3;i<=3;i++) {
      const half=Math.sqrt(36*36-(i*10)**2);
      box(m.rubber,[x,3+i*10,12],[half*2,4,5],.015);
    }
    box(m.mesh,[x,3,16],[25,7,9]);
  }
  const top = [[edge,34,3],[edge+42,66,3],[-158,67,3],[0,75,3],[213,59,3],[500,59,3],[824,59,3]];
  tube(m.rubber,top,6,false,58);
  tube(m.trim,top.map(([x,y,z])=>[x,y-2,z+5]),1.6,false,58);
  k.flush(panel);

  // Angle the screen towards the driver. Match the right mirror's crop
  // (46% of the width and 76% of the height of the 4:1 rear camera).
  const monitor = new T.Group();
  monitor.position.set(288,-163,-391);
  monitor.rotation.set(-.3,-.36,.092,'YXZ');
  monitor.scale.setScalar(.84);
  body.add(monitor);
  const bezel=[[-108,49],[-100,57],[100,57],[108,49],[108,-49],[100,-57],[-100,-57],[-108,-49]];
  plate(m.rubber,bezel,-41,76,3);
  plate(m.mesh,bezel,-2,3,1);
  face(k,bezel,1,({ctx,label})=>{
    ctx.fillStyle='#06080b';
    ctx.fillRect(-104,-39,208,92);
    label(gt3?'911 GT3 R':'911 RSR',-65,47,12);
    label('RIGHT CAM',55,47,11,'#eaf4ff');
    ctx.fillStyle='#36efae';
    ctx.fillRect(91,-50,6,6);
  });
  for(const x of [-101,101]) bolt(x,46,1);
  const lcd = new T.MeshBasicMaterial({color:0x06080b});
  k.add(lcd,new T.PlaneGeometry(202,83.5).translate(0,-7,2));
  return k.flush(monitor).get(lcd);
}
