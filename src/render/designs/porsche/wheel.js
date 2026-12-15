import * as T from 'three';
import { sides, PI, sin, cos, sections, canvasMap } from '../surfaces.js';
import { drawPorscheMark } from '../studies/markings.js';
import { face } from './controls.js';

const switches = [
  [-91,30,'RAD','#ff3533'], [91,30,'PIT','#ffc515'],
  [-63,12,'FL','#25baff'], [63,12,'WIP','#33e072'],
  [-91,-10,'BB −','#f2f6ff'], [91,-10,'BB +','#f2f6ff'],
  [-74,-42,'ACK','#ffe32d'], [74,-42,'DRK','#369fff'],
];
const rotaries = [[-44,-24,'TC','#23c6fc',-.54],[0,-36,'MAP','#ff3f2d',.15],[44,-24,'ABS','#ffe940',.5]];

export function racingWheel(k, spin, hardware, accent) {
  const {m, plate, tube, box} = k;
  const {bolt,button,dial} = hardware;
  const wheel = new T.Group();
  wheel.rotation.y = -PI/2;
  wheel.scale.setScalar(.001);
  spin.add(wheel);
  const paddles = sides.map(s => {
    const hinge = new T.Group();
    hinge.position.set(s*68,0,-34);
    wheel.add(hinge);
    const shape = [[-11,8],[33,71],[51,86],[65,74],[43,-25],[9,-11]];
    plate(m.mesh,shape.map(([x,y])=>[s*x,y]),0,5,2);
    box(m.light,[s*48,73,4],[14,2.6,1]);
    if(s>0) box(m.light,[s*48,73,4],[2.6,14,1]);
    k.flush(hinge);
    return hinge;
  });
  const right = [[46,31],[76,54],[99,54],[116,35],[113,3],[126,-29],
    [104,-61],[72,-61],[50,-74],[31,-74],[20,-66]];
  const outline = [...right,...right.map(([x,y])=>[-x,y]).reverse()];
  plate(m.rubber,outline,-5,20,3);
  plate(m.mesh,outline,8,3,1);
  face(k,outline,11,({ctx,label,ring,scale})=>{
    for(const [x,y,name,color] of switches) {
      ring(x,y,10.6,'#000',4); ring(x,y,11.5,color,1.3);
      label(name,x,y+(y===12?-16:16),6.1);
    }
    for(const [x,y,name,color] of rotaries) {
      scale(x,y,color);
      label(name,x,y-25,7.1,color);
    }
    label('M O T O R S P O R T',0,3,5.3,'#d8e2ed');
    ctx.translate(-47,-22);
    drawPorscheMark(ctx,94,11);
  });
  for(const [x,y,,ink] of switches) button(x,y,11,ink);
  for(const [x,y,,ink,angle] of rotaries) dial(x,y,11,ink,angle);

  // Swept thumb rests and a return under each palm.
  for(const s of sides) {
    for(const [x,y] of [[108,24],[43,25],[58,-57],[19,-13],[16,-59]]) bolt(x*s,y,11);
    box(m.metal,[s*70,0,-26],[14,24,24]);
    const grip=[[98,33,-4],[120,49,-6],[135,44,-3],[139,20,0],
      [140,-22,0],[127,-57,-6],[106,-68,-6],[75,-55,-5]];
    tube(m.rubber,grip.map(([x,y,z])=>[s*x,y,z]),17,false,44);
    tube(m.trim,[[s*118,49,10],[s*133,45,14],[s*139,27,17]],1.3,false,12);
    tube(m.trim,[[s*128,-52,11],[s*109,-68,11],[s*84,-60,11]],1.4,false,12);
  }
  gloves(k, accent);
  k.flush(wheel);

  let lastGear;
  return (gear,dt) => {
    for(const paddle of paddles) paddle.rotation.y *= Math.exp(-dt*21);
    if (gear > 0 && lastGear > 0 && gear !== lastGear) {
      const up = gear > lastGear;
      paddles[up ? 1 : 0].rotation.y = up ? -.28 : .28;
    }
    lastGear = gear;
  };
}

export function gloves(k, accent, {freeIndex=false, patch}={}) {
  const {m, surface,tube,oval}=k;
  // The glove back wraps from the fingertips to the same cuff position
  // used by the articulated forearm. Cross sections are [depth, x, y, rx, ry].
  const palm=sections([[-33,142,-1,5,24],[-17,158,0,20,45],[5,164,1,23,49],
    [24,161,-1,29,45],[43,164,-4,29,39],[61,179,-8,30,32],[77,186,-9,31,31]]);
  const fabric=canvasMap(512,512,(g,w,h)=>{
    g.fillStyle='#1b1f27'; g.fillRect(0,0,w,h);
    g.fillStyle='#424957'; g.fillRect(0,142,w,199);
    for(let i=0;i<w;i+=7) for(let j=0;j<h;j+=7) {
      g.fillStyle='#080b11a6'; g.fillRect(i+(j%2)*3,j,3,3);
    }
    for(const [x,width,color] of [[88,52,'#e2e6ef'],[157,13,accent],[377,8,accent],[401,68,'#ced3da']]) {
      g.beginPath(); g.moveTo(x,0); g.bezierCurveTo(x+48,156,x-88,320,x+16,h);
      g.strokeStyle=color; g.lineWidth=width; g.stroke();
    }
    g.fillStyle='#0b0f13'; g.fillRect(0,0,w,90);
    g.fillStyle=accent; g.fillRect(0,61,w,16);
    g.fillStyle='#dee3e9'; g.fillRect(0,45,w,8);
  });
  const cloth=new T.MeshStandardMaterial({map:fabric,side:T.DoubleSide,roughness:.96,
    emissiveMap:fabric,emissive:0xffffff,emissiveIntensity:.23});
  for(const s of sides) {
    const hand=(u,v)=>{
      const depth=-33+110*v, [x,y,rx,ry]=palm(depth);
      return [s*(x+rx*cos(2*PI*u)),y+ry*sin(2*PI*u),depth];
    };
    surface(cloth,36,24,hand);
    if(patch) {
      // Follow the stitched gauntlet instead of hovering over it. Reverse
      // the along-wrist direction on the left hand so the crest reads upright.
      surface(patch,8,8,(u,v)=>{
        const p=hand(.405-.1*(v-.5),.739+s*.153*(u-.5));
        return [p[0]-s*.66,p[1]+.5,p[2]+.4];
      });
    }
    oval(m.black,[s*186,-9,76],[31,31,8]);
    for(const v of [.91,.995]) tube(m.black,Array.from({length:24},(_,j)=>hand(j/24,v)),1.6,true,24);
    // Curl the fingers behind the grip, then wrap the thumb over its front.
    for(let i=freeIndex ? 1 : 0;i<4;i++) {
      const y=30-20*i;
      tube(m.rubber,[[s*169,y,5],[s*161,y,-20],[s*139,y,-29],[s*119,y,-19],[s*115,y,-6]],10,false,14);
    }
    oval(m.rubber,[s*144,14,27],[21,22,14]);
    tube(m.rubber,[[s*152,7,27],[s*136,20,30],[s*124,25,29],[s*112,23,23]],12,false,20);
    oval(m.rubber,[s*112,23,23],[11.8,12,12]);
    tube(m.trim,[[s*150,17,40],[s*137,24,41],[s*123,29,40],[s*111,28,34]],1.55,false,20);
    tube(m.mesh,[[s*151,10,41],[s*137,18,42],[s*125,20,40],[s*110,22,35]],.85,false,20);
  }
}
