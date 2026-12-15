import * as T from 'three';
import { PI, sides, sin, cos, canvasMap } from '../surfaces.js';
import { face, shiftPaddles } from '../cockpit/controls.js';
import { gloves } from '../cockpit/gloves.js';

// The 720S wheel has open handholds and four pots, including the black
// function selector below the three anodised knobs. Coordinates in mm.
const keys = [
  [111,62,'FLASH','PIT','#ffd213','#43d7fe'],
  [84,51,'RADIO','LIMIT','#f4ead0','#ef1a21'],
  [72,29,'DRINK','START','#ff6b10','#1fec93'],
  [74,4,'PAGE','WIPER','#f6fbff','#f6fbff'],
  [75,-21,'CLEAR','WASH','#72e6ff','#72e6ff'],
  [80,-46,'BRIGHT','REV','#4b525e','#4b525e'],
];
const selectors = [
  [-37,17,'MAP','#168af2',1.25], [0,28,'TC','#edebe1',-1.08],
  [37,17,'ABS','#ee3027',.95], [0,-14,'FUNC','#5f6672',-.21],
];

function fascia({ctx,label,ring}) {
  for (const [x,y,left,right,a,b] of keys) {
    for (const s of sides) {
      const name = s<0 ? left : right, ink = s<0 ? a : b;
      const lx = (x - (y===-46 ? 18 : 19))*s, ly=y+(y===51 ? -5 : y===29 ? 6 : -9);
      ring(s*x,y,10.7,'#080a0e',4);
      ring(s*x,y,10.7,ink,2);
      if (y===62) {
        label(name,94*s,67,4.7,ink);
        continue;
      }
      const tape = y!==-46;
      if (tape) {
        ctx.fillStyle = ink;
        ctx.fillRect(lx-10.8,-ly-3.65,21.6,7.3);
      }
      label(name,lx,ly,name.length>4 ? 5.4 : 5.9,tape ? '#090d10' : '#f5f9ff');
    }
  }
  for (const [x,y,name,ink] of selectors) {
    ring(x,y,14.2,ink,1.4);
    for(let i=0;i<12;i++) {
      const a=i*PI/6;
      if(sin(a)>-.93) label(i+1,x+17*cos(a),y+17*sin(a),4);
    }
    label(name,x,y-18,5.7,ink==='#5f6672' ? '#d9e0e9' : ink);
  }
  ctx.font='italic 1000 16px Arial';
  ctx.save();
  ctx.scale(1.25,.84);
  ctx.fillStyle='#e7edf4'; ctx.fillText('SWIFT',-15,67,36);
  ctx.fillStyle='#ffae19'; ctx.fillText('GT3',21,67);
  ctx.restore();
}

function handle(k,s) {
  const {m, tube, surface}=k;
  // Sweep an oval section around the hand. Flatten the thumb web and
  // thicken the rim at the heel of the palm where it returns to the plate.
  const path = new T.CatmullRomCurve3([
    [94,56,-5],[113,63,-5],[132,50,-5],[141,17,-1],[141,-20,-2],
    [132,-52,-5],[115,-69,-6],[87,-62,-5],
  ].map(([x,y,z])=>new T.Vector3(x,y,z)));
  const rim=(t,a)=>{
    const p=path.getPoint(t), d=path.getTangent(t);
    const r=(13.4+3.3*sin(PI*t))*cos(a);
    return [s*(p.x-d.y*r),p.y+d.x*r,p.z+(16.6-3.4*cos(2*PI*t))*sin(a)];
  };
  surface(m.rubber,48,16,(u,v)=>rim(u,2*PI*v));
  for (const a of [1.62,1.77]) {
    tube(a<1.7 ? m.inner : m.mesh,Array.from({length:33},(_,i)=>rim(i/32,a)),.67,false,38);
  }
  tube(m.rubber,[[s*82,3,-5],[s*113,5,-7],[s*138,8,-3]],14,false,14);
}

export function evoWheel(k, spin, {bolt,button,dial}, accent) {
  const {m, plate, box, rod} = k;
  const wheel = new T.Group();
  wheel.rotation.y = -PI/2;
  wheel.scale.setScalar(.001);
  spin.add(wheel);
  const paddles = sides.map(s=>{
    const hinge = new T.Group();
    hinge.position.set(s*59,0,-36);
    wheel.add(hinge);
    const paddle = [[-6,10],[33,53],[46,58],[53,51],[47,12],[51,-26],[41,-32],[23,-18],[-6,-9]];
    plate(m.mesh,paddle.map(([x,y])=>[x*s,y]),0,4,1.5);
    box(m.metal,[s*37,32,3],[15,2.5,1]);
    if(s>0) box(m.metal,[s*37,32,3],[2.5,15,1]);
    // The first finger curls around the lever and moves with it.
    k.tube(m.rubber,[[s*104,30,39],[s*99,30,16],[s*80,30,6],[s*58,29,-4],[s*41,28,-8]],10,false,16);
    k.flush(hinge);
    return hinge;
  });

  const edge = [[13,48],[35,44],[52,46],[75,62],[93,73],[111,76],[123,72],[117,50],
    [98,44],[83,22],[84,-4],[94,-42],[93,-56],[106,-65],[102,-76],[80,-70],[52,-66]];
  const outline = [[0,50],...edge,[0,-64],...edge.map(([x,y])=>[-x,y]).reverse()];
  plate(m.inner,outline,-7,23,3);
  plate(m.metal,outline,7.9,1.8,1);
  face(k,outline,10,fascia);
  for(const s of sides) {
    handle(k,s);
    // Double-stitched grip return below the hand.
    for(const z of [9,12]) k.tube(m.inner,[[s*101,-71,z],[s*113,-73,z],[s*127,-61,z]],.8,false,12);
    for (const [x,y] of [[20,-8],[45,-24],[66,50],[88,-60]]) bolt(s*x,y,10);
    box(m.mesh,[s*59,0,-27],[17,25,16]);
    for(const [x,y,,,a,b] of keys) button(s*x,y,10,s<0?a:b);
    rod(m.mesh,[s*110,62,-8],[s*110,62,10],13.5,12.2,26);
  }
  for(const [x,y,,ink,angle] of selectors) dial(x,y,10,ink,angle);
  gloves(k,accent,{decorate:gauntlet,freeIndex:true});
  k.flush(wheel);
  return shiftPaddles(paddles,.145);
}

// Silicone patches, a welt along the fingers and a stitched cuff. The
// fabric UVs follow the same curved palm on both hands.
function gauntlet(g,accent) {
  for(let i=0;i<4;i++) {
    g.fillStyle='#12151e';
    g.beginPath(); g.roundRect(173+i*46,187,36,111-10*Math.abs(i-1),15); g.fill();
    g.fillStyle=i%3 ? '#c1c3ca' : accent;
    for(let j=0;j<4;j++) g.fillRect(179+i*46,204+10*j,24,3);
  }
  g.strokeStyle='#0d1016'; g.lineWidth=8;
  g.beginPath(); g.moveTo(116,92); g.quadraticCurveTo(223,155,391,92); g.stroke();
  g.strokeStyle='#b2bac8'; g.lineWidth=2; g.setLineDash([7,5]); g.stroke();
  g.fillStyle='#f1f4f9'; g.font='italic bold 24px Arial'; g.textAlign='center';
  g.fillText('Sablewick',253,50);
}

export function racingSleeve(k,base,accent) {
  const map=canvasMap(256,512,(g,w,h)=>{
    g.fillStyle=base; g.fillRect(0,0,w,h);
    g.fillStyle='#242731'; g.fillRect(0,0,w,113);
    g.fillStyle=accent; g.fillRect(0,97,w,9);
    g.fillStyle='#101118'; g.fillRect(0,0,w,55);
    g.fillStyle='#f3f5ff'; g.fillRect(0,58,w,6);
    // Loose folds below the wrist, then a diamond quilt down the sleeve.
    for(let i=0;i<6;i++) {
      const y=74+i*32;
      g.beginPath(); g.moveTo(0,y);
      g.bezierCurveTo(50,y-22,202,y+27,256,y);
      g.strokeStyle='#0a0a1160'; g.lineWidth=5; g.stroke();
      g.strokeStyle='#ffffff30'; g.lineWidth=1; g.stroke();
    }
    g.setLineDash([4,2]); g.lineWidth=1.5;
    for(const s of sides) for(let x=-512;x<786;x+=64) {
      g.strokeStyle='#0c101451';
      g.beginPath(); g.moveTo(x,113); g.lineTo(x+s*456,h); g.stroke();
    }
    for(let i=0;i<16500;i++) {
      g.fillStyle=i%2 ? '#16161948' : '#ffffff24';
      g.fillRect(128+128*cos(i*3.04),256+256*sin(i*24.15),1,1);
    }
  });
  const mat=new T.MeshStandardMaterial({map,roughness:.96,emissive:0x191b22,emissiveMap:map});
  k.own.add(mat);
  return mat;
}
