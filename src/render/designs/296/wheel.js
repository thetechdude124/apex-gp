import * as T from 'three';
import { canvasMap, PI, cos, sin, sides } from '../surfaces.js';
import { face } from '../cockpit/controls.js';
import { gloves } from '../cockpit/gloves.js';
import { badge } from './paint.js';

// Measured from the front-on wheel photo in Ferrari's 296 GT3 interior tour.
// Positions in millimetres, relative to the quick-release axis.
const red='#ff3035', green='#65ff29', blue='#3d78ff', yellow='#ffcc18', white='#ecf4ff';
const keys = [
  [117,66,'RADIO','START',white,red], [96,56,'FCY','PIT',green,red],
  [80,40,'SCROLL','OK',white,green], [78,17,'FLASH','DRINK',blue,blue],
  [72,-12,'WIPER','MARK',yellow,yellow], [71,-35,'←','→',green,green],
  [77,-57,'NEUTRAL','FUEL',blue,blue],
];
const selectors = [[-37,19,'ABS'],[37,19,'BRIGHT'],[-34,-37,'PEDAL'],[34,-37,'ENGINE']];

// A translucent light pipe around a black switch with a raised tactile rim.
// Bake the coloured spill into the weave, batch the luminous rings together.
export function pushButton(k,x,y,z,color,r=9) {
  const {m,rod,add}=k;
  rod(m.black,[x,y,z],[x,y,z+2],r+1.2,r+.5,22);
  const ring=add(m.caps,new T.RingGeometry(r-1.7,r+.3,32).translate(x,y,z+2.2));
  const tint=new T.Color(color);
  const rgb=new Float32Array(ring.attributes.position.count*3);
  for(let i=0;i<rgb.length;i+=3) tint.toArray(rgb,i);
  ring.setAttribute('color',new T.BufferAttribute(rgb,3));
  rod(m.mesh,[x,y,z+2],[x,y,z+4],r-1.8,r-2.5,20);
  rod(m.inner,[x,y,z+4],[x,y,z+6],r-2.5,r-3.3,20);
}

function wheelFace(k,outline) {
  face(k,outline,11,({ctx,label,ring})=>{
    for(const s of sides) for(const [u,y,left,right,a,b] of keys) {
      const x=s*u, color=s<0?a:b, name=s<0?left:right;
      ctx.shadowBlur=14;
      ctx.shadowColor=color;
      ring(x,y,9.5,color,1.15);
      ctx.shadowBlur=0;
      const inline = y<=40 && y!==17;
      const offset = 10+name.length*1.95;
      label(name,x-s*offset,y+(inline ? 0 : y===17 ? 9 : 5),name.length===1 ? 7.5 : 5.6,color);
    }
    for(const [x,y,name] of selectors) {
      ring(x,y,13,'#07090c',4);
      label(name,x-(y<0 ? Math.sign(x)*18 : 0),y-(y<0?14:21),5.7);
    }
    // The yellow Cavallino sits inside a numbered twelve-position ring.
    for(let n=1;n<=12;n++) {
      const angle=n*PI/6;
      label(n,19.5*sin(angle),-7+19.5*cos(angle),5.2,n===12?red:white);
    }
    ring(0,-7,14.6,'#040406',3);
    ctx.fillStyle='#ffcc00'; ctx.beginPath(); ctx.arc(0,7,14,0,PI*2); ctx.fill();
    ctx.fillStyle=red; ctx.beginPath(); ctx.moveTo(-2,-9); ctx.lineTo(2,-9); ctx.lineTo(0,-5); ctx.fill();
    ctx.translate(-12,-8); badge(ctx,24,30,null,'#101016');
  });
}

function selector(k,x,y) {
  const {m,rod,box,plate}=k;
  rod(m.black,[x,y,11],[x,y,14],13.8,13.5,30);
  rod(m.metal,[x,y,14],[x,y,22],13.5,12.6,32);
  rod(m.mesh,[x,y,22],[x,y,23],11.7,11.5,32);
  for (let i=0;i<16;i++) {
    const a=i*PI/8, u=x+12.9*sin(a), v=y+12.9*cos(a);
    rod(m.mesh,[u,v,15],[u,v,21],.65,.48,5);
  }
  const bar=[[4,8],[2.8,0],[4,-8],[-4,-8],[-2.8,0],[-4,8]];
  plate(m.metal,bar.map(([u,v])=>[x+u,y+v]),26,6,1.3);
  box(m.black,[x,y+9,27],[3,5,1]);
  box(m.light,[x,y+9,28],[1.3,4,1]);
}

export function steering(k,spin,accent) {
  const {m,plate,box,tube}=k;
  const wheel=new T.Group();
  wheel.rotation.y=-PI/2;
  wheel.scale.setScalar(.001);
  spin.add(wheel);
  const paddles=sides.map(s=>{
    const hinge=new T.Group();
    hinge.position.set(s*68,0,-38);
    wheel.add(hinge);
    const blade=[[-7,11],[-11,76],[-4,88],[15,91],[56,68],[57,35],[45,-41],[18,-32],[-7,-9]];
    plate(m.mesh,blade.map(([x,y])=>[s*x,y]),0,4,2);
    box(m.light,[s*4,78,4.7],[14,2.5,1]);
    if(s>0) box(m.light,[s*4,78,4.7],[2.5,14,1]);
    k.flush(hinge);
    // The index finger pulls from the back of the blade. Pivot about
    // the knuckle, opposite to the lever's inboard hinge.
    const finger=new T.Group();
    finger.position.set(s*164,30,0);
    wheel.add(finger);
    tube(m.rubber,[[s*5,0,5],[-s*5,0,-20],[-s*24,0,-38],[-s*45,0,-43]],10,false,16);
    k.flush(finger);
    return {hinge,finger};
  });
  // Re-entrant corners leave open pockets between the spokes and the grips.
  const half=[[9,42],[26,44],[46,51],[78,69],[98,80],[112,84],[121,83],[131,78],
    [139,69],[142,59],[137,54],[125,49],[116,52],[105,47],[95,40],[92,32],[93,22],
    [99,15],[109,12],[108,-9],[96,-13],[86,-19],[83,-27],[85,-39],[94,-51],
    [104,-54],[106,-76],[101,-81],[93,-79],[70,-66],[55,-61],[39,-59],[7,-58]];
  const outline=[...half,...half.map(([x,y])=>[-x,y]).reverse()];
  plate(m.rubber,outline,-5,21,2.7);
  plate(m.mesh,outline,8,3,1);
  wheelFace(k,outline);
  for(const s of sides) {
    for(const [x,y,,,a,b] of keys) pushButton(k,s*x,y,11,s<0?a:b);
    box(m.metal,[s*68,0,-26],[14,22,22]);
    const rim=[[126,62,0],[137,52,0],[143,31,0],[143,0,0],[137,-31,0],
      [122,-56,-1],[105,-65,-4],[90,-57,-10]];
    tube(m.rubber,rim.map(([x,y,z])=>[x*s,y,z]),16,false,46);
    tube(m.rubber,[[s*106,1,-3],[s*123,4,-6],[s*143,3,-5]],13,false,12);
    // Treaded thumbwheels set into the outboard ends of the spokes.
    for(const [x,y,a] of [[99,2,0],[132,55,-1.13*s]]) {
      box(m.black,[x*s,y,11],[8,17,4],a);
      for(let i=-2;i<=2;i++) box(m.mesh,[x*s-2.9*i*sin(a),y+2.9*i*cos(a),14],[5.5,2.2,3],a);
    }
    tube(m.inner,[[s*135,-35,17],[s*120,-55,17],[s*104,-66,15]],1.2,false,14);
  }
  for(const [x,y] of selectors) selector(k,x,y);
  const crest=canvasMap(128,164,(ctx,w,h)=>badge(ctx,w,h));
  const patch=new T.MeshStandardMaterial({map:crest,alphaTest:.5,roughness:.93,side:T.DoubleSide,
    emissiveMap:crest,emissive:0xffffff,emissiveIntensity:.24});
  gloves(k,accent,{freeIndex:true,patch});
  k.flush(wheel);
  let previous;
  return (gear,dt)=>{
    for(const {hinge} of paddles) hinge.rotation.y*=Math.exp(-dt*19);
    if(previous>0 && gear>0 && previous!==gear) {
      const up=gear>previous;
      paddles[up?1:0].hinge.rotation.y=up?-.29:.29;
    }
    for(const {hinge,finger} of paddles) finger.rotation.y=-hinge.rotation.y;
    previous=gear;
  };
}
