import * as T from 'three';
import { sides, PI, sin, cos, sections, canvasMap } from '../surfaces.js';

export function gloves(k, accent, {cuff=186, freeIndex=false, patch, decorate}={}) {
  const {m, surface,tube,oval}=k;
  // The glove back wraps from the fingertips to the same cuff position
  // used by the articulated forearm. Cross sections are [depth, x, y, rx, ry].
  const palm=sections([[-33,142,-1,5,24],[-17,158,0,20,45],[5,164,1,23,49],
    [24,161,-1,29,45],[43,164,-4,29,39],[61,cuff-7,-8,30,32],[77,cuff,-9,31,31]]);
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
    decorate?.(g,accent);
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
    oval(m.black,[s*cuff,-9,76],[31,31,8]);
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
