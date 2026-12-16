import * as T from 'three';
import { workshop, canvasMap, PI, sides, sin, cos, mix, sections } from '../surfaces.js';
import { fittings, face } from '../cockpit/controls.js';
import { drawEvo, evoReadings, sample } from './instruments.js';
import { cadence } from '../cockpit/readings.js';
import { cockpitFov, pitch } from './view.js';
import { evoWheel, racingSleeve } from './wheel.js';

// All dimensions below are mm from the driver's eye, +Z back towards
// the seat. Mount the displays to the dash independently of the column.
export function evoCockpit(body, spin, team, car, fine) {
  const accent = team.color2 || '#ff8a00';
  const k = workshop([team.color,accent,'#f52d24'],false,0,null,0,fine);
  k.noShadow = true;
  const hardware = fittings(k);
  k.body.position.set(...car.eye);
  k.body.rotation.y = -PI/2;
  k.body.scale.setScalar(.001);
  body.add(k.body);
  const {m,rod} = k;
  m.accent.emissive.setHex(0x450603);
  rod(m.mesh,[0,-281,-527],[0,-244,-382],38,23,28);
  rod(m.gold,[0,-259,-431],[0,-251,-405],32,30,32);
  dashboard(k,hardware);
  const screen = cluster(k,hardware);
  const rightMonitor = video(k,hardware);
  const shift = evoWheel(k,spin,hardware,accent);
  const sleeve=racingSleeve(k,team.color,accent);
  let last;
  const due = cadence();
  return {
    // Toe the glass about 20 degrees out from the rear centreline.
    evo:true, pitch, fov:cockpitFov, wingToe:.365, screen, rightMonitor, sleeve:{material:sleeve}, dispose:k.dispose,
    update(race,entry,replay,night,dt) {
      shift(entry.body.gear,dt);
      const {material} = screen;
      material.color.setScalar(night ? .74 : 1.38);
      // Night exposure for the video display. The exterior glass keeps
      // the unamplified image, with no extra scene lights or bloom pass.
      rightMonitor.material.color.setScalar(night ? 2.15 : 1);
      m.caps.color.setScalar(night ? .4 : 1);
      m.rubber.emissiveIntensity = night ? 1.65 : 1;
      if (!due(dt,entry.body.gear)) return;
      const data = evoReadings(race,entry,replay);
      const key = Object.values(data).join('|');
      if (key === last) return;
      last = key;
      drawEvo(material.map.image.getContext('2d'),data);
      material.map.needsUpdate = true;
    },
  };
}

function mount(k,x,y,z,yaw=0,pitch=-.27) {
  const group=new T.Group();
  group.position.set(x,y,z);
  group.rotation.set(pitch,yaw,0,'YXZ');
  k.body.add(group);
  return group;
}

function cluster(k,{bolt}) {
  const {m,plate,add} = k;
  const pod=mount(k,0,-125,-448);
  const outline=[[-126,38],[-115,57],[-92,63],[92,63],[115,57],[126,38],
    [124,-44],[107,-62],[-107,-62],[-124,-44]];
  plate(m.rubber,outline,-55,94,6);
  plate(m.mesh,outline,-6,7,1);
  plate(m.black,outline.map(([x,y])=>[x*.982,y*.976]),-2,3,.8);
  for(const s of sides) for(const y of [-37,37]) bolt(s*117,y,0);
  const map=canvasMap(640,320,g=>drawEvo(g,sample));
  const lcd=new T.MeshBasicMaterial({map,toneMapped:false});
  add(lcd,new T.PlaneGeometry(222,111).translate(0,0,1));
  return k.flush(pod).get(lcd);
}

function video(k,{bolt}) {
  const {m,plate,rod,box,add}=k;
  const monitor=mount(k,304,-110,-380,-.47);
  monitor.rotation.z=.122;
  monitor.scale.setScalar(.79);
  // Short adjustable stay on the carbon centre console.
  rod(m.mesh,[0,-91,-71],[0,-8,-30],16,12,20);
  box(m.inner,[0,-42,-43],[57,48,19]);
  const bezel=[[-111,49],[-104,57],[104,57],[111,49],[111,-49],[104,-58],[-104,-58],[-111,-49]];
  plate(m.rubber,bezel,-17,30,3);
  plate(m.mesh,bezel,-2,2,1);
  face(k,bezel,1,({ctx,label})=>{
    ctx.fillStyle='#080b0e';
    ctx.fillRect(-105,-38,210,90);
    ctx.fillStyle='#ff8400';
    ctx.fillRect(-95,-51,4,10);
    label('Sablewick',-63,46,11);
    label('RIGHT CAM',42,46,13);
    ctx.fillStyle='#45ffaf';
    ctx.fillRect(87,-49,7,7);
  });
  for(const s of sides) for(const y of [-49,47]) bolt(s*105,y,1);
  // The 2.42:1 screen and the driver's right mirror share one live target.
  const lcd = new T.MeshBasicMaterial({color:0x06080b});
  add(lcd,new T.PlaneGeometry(202,83.5).translate(0,-7,2));
  return k.flush(monitor).get(lcd);
}

function dashboard(k,{bolt,button}) {
  const {m,surface,rod,tube,box,plate}=k;
  const grain=canvasMap(256,128,(g,w,h)=>{
    g.fillStyle='#292b2f'; g.fillRect(0,0,w,h);
    for(let i=0;i<12000;i++) {
      g.fillStyle=i%2 ? '#65646d55' : '#090a0c66';
      g.fillRect(128+128*sin(i*23.03),64+64*sin(i*10.62),1,1);
    }
  });
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.repeat.set(6,3);
  const suede=new T.MeshStandardMaterial({map:grain,roughness:.98,side:T.DoubleSide,emissive:0x101114});
  // Continuous sculpted brow crowns the DDU, bends over the eyeball
  // vents and runs back down to the windscreen under the demister slots.
  const brow=sections([[0,-48,-412],[112,-51,-421],[140,-83,-440],[163,-125,-485],
    [250,-144,-482],[295,-157,-485],[348,-178,-459],[570,-173,-450],[846,-173,-451]]);
  const skin=(u,v)=>{
    const x=mix(-347,846,u), [y,z]=brow(Math.abs(x));
    return [x,mix(y,-188,v*v)+sin(PI*v)*5,mix(z,-820,v)];
  };
  surface(suede,88,17,skin);
  surface(m.rubber,88,5,(u,v)=>{
    const [x,y,z]=skin(u,0);
    return [x,y-13*v,z-7*sin(PI*v)];
  });
  const lip=Array.from({length:68},(_,i)=>skin(i/67,0));
  tube(suede,lip,4,false,100);
  tube(m.inner,lip.map(([x,y,z])=>[x,y-6,z+1]),2.7,false,100);
  for(let i=0;i<154;i++) {
    const stitch=t=>{
      const [x,y,z]=skin(t,0);
      return [x,y-1,z+4];
    };
    rod(m.mesh,stitch(i/154),stitch((i+.64)/154),.78,.78,5);
  }
  // Driver's side cut-off pull with retaining loop and Bowden cable.
  tube(m.black,[[-338,-196,-440],[-359,-206,-470],[-370,-223,-396],[-371,-263,-318]],12);
  rod(m.mesh,[-338,-195,-441],[-326,-169,-379],22,18,32);
  rod(m.accent,[-326,-169,-379],[-322,-165,-369],20,19,32);
  rod(m.metal,[-322,-165,-369],[-318,-161,-359],16,14,32);
  rod(m.black,[-318,-161,-359],[-317,-160,-357],9,10,32);
  tube(m.accent,[[-313,-174,-377],[-294,-198,-353],[-309,-248,-327],
    [-319,-249,-333],[-324,-202,-359],[-321,-172,-376]],5.5,false,36);
  k.flush();

  const panel=mount(k,0,-205,-462,0,-.19);
  const outline=[[-348,-130],[-348,11],[-272,55],[-165,71],[-124,86],[-123,-6],[123,-6],[124,86],[165,71],[275,53],
    [343,23],[822,23],[834,-130]];
  plate(m.inner,outline,-28,49,2);
  face(k,outline,0,({ctx,label,ring})=>{
    for(const s of sides) {
      const shadow=ctx.createRadialGradient(186*s,-2,35,186*s,4,62);
      shadow.addColorStop(0,'#010309e6'); shadow.addColorStop(1,'#01030800');
      ctx.fillStyle=shadow; ctx.fillRect(s*186-62,-58,124,124);
      ring(186*s,2,45,'#0b0c11',7);
    }
    const shade=ctx.createLinearGradient(0,-36,0,87);
    shade.addColorStop(0,'#00000004'); shade.addColorStop(1,'#000008b0');
    ctx.fillStyle=shade; ctx.fillRect(-362,-36,1200,171);
    ctx.fillStyle='#0b0c10';
    for(let i=0;i<19;i++) ctx.fillRect(450+i*7,20,4,37);
    label('Sablewick Swift  GT3',667,-42,26,'#bac1ca');
    label('G T',666,-66,12,'#ff8a00');
  });
  for(const s of sides) {
    const x=s*186;
    for (const [mat,r,z] of [[m.black,43,7],[m.metal,41,10],[m.mesh,38,13],[m.black,36,14]]) {
      rod(mat,[x,2,0],[x,2,z],r+2,r,42);
    }
    for(let j=-2;j<=2;j++) {
      box(m.inner,[x,2+j*11,16],[2*Math.sqrt(34**2-(j*11)**2),4,5]);
    }
    box(m.mesh,[x,2,19],[68,8,6]);
    box(m.metal,[x,3,22],[36,2,2]);
    for(const [u,v] of [[249,21],[123,-38],[305,-26]]) bolt(s*u,v,1);
  }
  k.flush(panel);

  const stack=mount(k,311,-302,-356,-.49,-.53);
  stack.rotation.z=.24;
  const bank=[[-74,113],[73,113],[65,-110],[55,-119],[-56,-119],[-67,-111]];
  plate(m.inner,bank,-35,65,3);
  const labels=[['IGN','ENG'],['LIGHT','HIGH'],['PUMP','RAIN'],['FAN','AC'],['RESET','WIP'],['PIT','ACK']];
  face(k,bank,1,({ring,label})=>{
    labels.forEach((pair,i)=>pair.forEach((name,j)=>{
      const s=j*2-1, y=80-i*33;
      const ink=i===5 ? '#51ffb4' : '#ffbc53';
      ring(17*s,y,11.2,ink,2.4);
      label(name,s*45,y,7.2,ink);
    }));
  });
  for(const s of sides) {
    for(const y of [102,-105]) bolt(s*55,y,1);
    for(let i=0;i<6;i++) button(s*17,80-i*33,1,i===5 ? '#42efa7' : '#ffad34');
  }
  // Etch the actual switch faces in one atlas. The illuminated outer
  // collar stays visible around the dark push surface.
  const legends = canvasMap(256,768,(g,w,h)=>{
    g.fillStyle='#121315'; g.fillRect(0,0,w,h);
    g.textAlign='center'; g.font='bold 55px Arial';
    const marks=[['I','S'],['☼','HI'],['P','☂'],['✳','AC'],['R','W'],['PIT','✓']];
    for(let i=0;i<6;i++) for(let j=0;j<2;j++) {
      g.fillStyle=i===5?'#4ff6a8':'#ffbb65';
      g.fillText(marks[i][j],64+j*128,83+128*i,85);
    }
  });
  const keys=new T.MeshBasicMaterial({map:legends});
  for(let i=0;i<6;i++) for(let j=0;j<2;j++) {
    const key=new T.CircleGeometry(5.4,16).translate((j*2-1)*17,80-i*33,8.6);
    const uv=key.attributes.uv;
    for(let v=0;v<uv.count;v++) uv.setXY(v,(uv.getX(v)+j)/2,(uv.getY(v)+5-i)/6);
    k.add(keys,key);
  }
  k.flush(stack);
}
