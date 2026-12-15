import * as T from 'three';
import { PI, sides, canvasMap } from '../surfaces.js';
import { face } from '../cockpit/controls.js';
import { gloves } from '../cockpit/gloves.js';
import { drawCrest } from './graphics.js';
import { drawWheel, drawLights } from './instruments.js';

// Millimetres in the plane of the wheel. The centre display, bezel and
// arc of lamps are on the quick release, with the two paddles behind it.
const buttons = [
  [-102,48,'RAD','#ff7168'],[102,48,'PIT','#ffe535'],
  [-74,48,'BBT','#f7fcff'],[74,48,'FCY','#ffe535'],
  [-74,18,'MIG','#addefa'],[74,18,'N','#62f0a8'],
  [-74,-12,'LET','#b9eaff'],[74,-12,'START','#65f39b'],
  [-81,-43,'OK','#50ffaa'],[81,-43,'STOP','#ff5754'],
  [-103,-20,'DRK','#5dccff'],[103,-20,'LAT','#e8f4ff'],
];
const dials = [
  [-42,-44,'OPTION','#ffdc14',-.98],[42,-44,'MULTI','#2eed80',.53],
  [-20,-76,'STRAT A','#ff223b',.29],[20,-76,'STRAT B','#1487ff',-.51],
];

function levers(k,wheel) {
  const {m,plate,box,rod,tube}=k;
  const paddles=sides.map(s=>{
    const hinge=new T.Group();
    hinge.position.set(s*61,0,-36);
    wheel.add(hinge);
    const blade=[[0,15],[38,86],[61,96],[71,89],[59,17],[52,-20],[24,-18],[10,-10]];
    plate(m.mesh,blade.map(([x,y])=>[s*x,y]),0,4,1.5);
    box(m.metal,[s*15,0,0],[25,18,9]);
    box(m.light,[s*53,83,3.9],[14,2.4,1]);
    if(s>0) box(m.light,[s*53,83,3.9],[2.4,14,1]);
    // The fingertip follows the paddle while the knuckle stays inside the palm.
    tube(m.rubber,[[s*107,29,41],[s*101,31,11],[s*86,30,-5],[s*62,28,-9],[s*54,27,-6]],10,false,16);
    k.flush(hinge);
    return hinge;
  });
  // Split clutch paddles and knurled thumb rollers.
  for(const s of sides) {
    rod(m.metal,[s*62,0,-35],[s*62,0,-8],10,9);
    plate(m.inner,[[68,-33],[111,-42],[128,-77],[102,-83],[59,-53]].map(([x,y])=>[s*x,y]),-34,6,1.4);
    rod(m.mesh,[s*95,0,15],[s*95,28,15],6,6,18);
    for(let j=0;j<8;j++) box(m.black,[s*95,2+3.5*j,20],[8,1.4,2]);
    tube(m.rubber,[[s*28,0,-13],[s*58,-3,-19],[s*67,-24,-32]],3,false,12);
  }
  let previous;
  return (gear,dt)=>{
    for(const lever of paddles) lever.rotation.y*=Math.exp(-21*dt);
    if(gear>0 && previous>0 && gear!==previous) {
      const up=gear>previous;
      paddles[up?1:0].rotation.y=up?-.17:.17;
    }
    previous=gear;
  };
}

export function cadillacWheel(k,spin,hardware,accent,lcd) {
  const wheel=new T.Group();
  wheel.rotation.y=-PI/2;
  wheel.scale.setScalar(.001);
  spin.add(wheel);
  const {m,plate,box,tube,rod}=k;
  const {bolt,dial}=hardware;
  const pull=levers(k,wheel);
  const edge=[[0,84],[23,83],[41,80],[56,76],[70,69],[102,65],[117,58],[121,48],
    [116,29],[114,4],[122,-25],[112,-47],[95,-56],[73,-63],[51,-86],[36,-103],[0,-103]];
  const shape=[...edge,...edge.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
  plate(m.rubber,shape,-6,21,3.5);
  plate(m.mesh,shape,8,3,1);
  face(k,shape,11,({ctx,label,ring,scale})=>{
    for(const [x,y,word,color] of buttons) {
      ring(x,y,10,'#070808',4);
      ring(x,y,10.4,color,1.5);
      label(word,x,y-14.6,6.3);
    }
    for(const [x,y,word,color] of dials) {
      scale(x,y,color);
      label(word,x,y-22.7,5.9,color);
    }
    ctx.fillStyle='#030407';
    ctx.fillRect(-60,-53,120,78);
    label('C A D I L L A C',0,59,9.4);
    ctx.save();
    ctx.translate(-17,32);
    ctx.scale(34/768,15/768);
    drawCrest(ctx);
    ctx.restore();
  });
  for(const [x,y,,ink] of buttons) {
    // A recessed black cap inside a translucent annular light pipe.
    hardware.button(x,y,11,ink);
    rod(m.black,[x,y,17.4],[x,y,20],5.1,4.85,16);
    rod(m.mesh,[x,y,20],[x,y,20.3],3.65,3.55,16);
  }
  for(const [x,y,,ink,angle] of dials) dial(x,y,11,ink,angle);
  for(const s of sides) {
    for(const [x,y] of [[60,64],[90,48],[60,-28],[61,-64],[107,-39]]) bolt(s*x,y,11);
    // Continuous D grips with a palm swell and contrasting lock stitches.
    const grip=[[119,49,0],[129,53,-1],[136,45,0],[140,21,2],[138,-12,2],
      [133,-42,1],[116,-60,0],[86,-63,-3],[66,-58,-5]].map(([x,y,z])=>[s*x,y,z]);
    tube(m.rubber,grip,17,false,40);
    tube(m.trim,grip.map(([x,y,z])=>[x,y,z+17]),1.3,false,40);
    for(let i=0;i<8;i++) box(m.metal,[s*(84+3.6*i),-61,13],[2.7,.6,1],s*.16);
    box(m.mesh,[s*59.5,14,12],[2.4,77,2]);
    box(m.mesh,[0,14+38*s,12],[120,2,2]);
  }
  const screen=lcd(512,320,116,73,0,14,13,drawWheel);
  const lights=lcd(512,80,107,16.7,0,72,12,drawLights,true);
  gloves(k,accent,{freeIndex:true});
  // Reinforced thumb pads with twin rows of contrasting thread.
  for(const s of sides) {
    for(let i=0;i<5;i++) {
      const x=115+i*5;
      const depth=35+6*Math.sin(.4+i*.36);
      box(m.metal,[s*x,18+i*1.6,depth],[2.8,.65,1.2],s*.35);
    }
    tube(m.mesh,[[s*153,34,22],[s*147,32,32],[s*143,23,39]],1.5,false,10);
  }
  const meshes=k.flush(wheel);
  return {screen:meshes.get(screen),lights:meshes.get(lights),pull};
}

// Taper the fireproof sleeve into the glove. Keep the same wrist attachment
// as the two-link driver rig, with the elbow end at local Y=0.
export function cadillacSleeve(k,color) {
  const geometry=new T.CylinderGeometry(.033,.046,1,20,34).translate(0,.5,0);
  const p=geometry.attributes.position;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    const fold=Math.sin(39*y+Math.atan2(x,z)*2)*.035+Math.sin(61*y+17*x)*.027;
    const r=y>.72 ? 1+.035*Math.sin(y*PI*10) : 1+fold;
    p.setXYZ(i,x*r,y,z*r);
  }
  geometry.computeVertexNormals();
  const map=canvasMap(512,512,(g,w,h)=>{
    g.fillStyle=color; g.fillRect(0,0,w,h);
    g.fillStyle='#0d121c'; g.fillRect(0,0,w,150);
    for(let i=0;i<512;i+=6) {
      g.fillStyle='#0a0a1133'; g.fillRect(i,0,2,h);
      g.fillStyle='#d0d6de'; g.fillRect(i,132,4,2);
    }
    for(let i=0;i<512;i+=512/3) {
      g.save(); g.translate(i+24,36); g.transform(.81,0,-.34,.83,32,0);
      for(const [j,ink] of ['#efb420','#fafaf9','#f02037'].entries()) {
        g.fillStyle=ink; g.fillRect(j*20,0,18,81);
        g.fillStyle='#171a20'; g.fillRect(j*20,35,18,9);
      }
      g.restore();
      g.fillStyle='#181b26'; g.fillRect(i,150,12,362);
      g.fillStyle='#eef1ff'; g.fillRect(i,151,5,361);
      for(let j=154;j<512;j+=9) g.fillRect(i+14,j,2,6);
    }
  });
  const material=new T.MeshStandardMaterial({map,roughness:.91,emissiveMap:map,
    emissive:0xffffff,emissiveIntensity:.18});
  k.own.add(material);
  k.own.add(geometry);
  return {material,geometry};
}
