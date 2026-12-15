import * as T from 'three';
import { canvasMap, sides, PI, cos, sin, sections } from '../surfaces.js';
import { wings } from '../studies/aston.js';
import { face } from '../cockpit/controls.js';

// The two satin switch banks drop down the inside of the open grips.
// Follow the AMR launch wheel, including the raised guards on PIT and FCY.
const keys = [
  [-112,50,'RAD','#ff343c'], [-90,41,'WIP','#dbdfeb'], [-68,32,'F','#148bff'],
  [-78,4,'+','#20dc65'], [-78,-19,'−','#ff3038'], [-78,-42,'DRK','#ff8429'],
  [112,50,'PIT','#ff343c'], [90,41,'X','#dbdfeb'], [68,32,'ALA','#148bff'],
  [78,4,'S/S','#20dc65'], [78,-19,'FCY','#ffe033'], [78,-42,'N','#414656'],
];
const selectors = [[-32,17,'#ff4947',-.93],[32,17,'#66ed65',1.02],[0,-40,'#637eff',-.14]];
const bank = [[54,41],[117,68],[127,64],[132,50],[125,39],[97,27],[93,21],
  [92,-51],[85,-63],[73,-61],[64,-48],[61,14],[53,27]];
const cheek = [[0,45],[44,50],[111,77],[122,76],[134,67],[136,43],[127,35],
  [103,26],[97,15],[97,-36],[121,-47],[128,-62],[115,-75],[80,-75],[54,-62],[0,-62]];

function controls(k,hardware) {
  const {m,plate,rod,box,add} = k;
  const {bolt,button} = hardware;
  const outline = [...cheek,...cheek.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
  plate(m.rubber,outline,-3,20,2.4);
  plate(m.mesh,outline,7,3,.8);
  face(k,outline,9.5,({ctx,ring})=>{
    for (const [x,y,color] of selectors) {
      ring(x,y,15,'#050608',4);
      ctx.lineCap='round';
      for (const [ink,width] of [['#07090a',7.4],[color,5.1]]) {
        ctx.lineWidth=width; ctx.strokeStyle=ink;
        ctx.beginPath(); ctx.arc(x,-y,20,-2.3,-.84); ctx.stroke();
      }
    }
    ctx.translate(-32,3);
    wings(ctx,64,14);
  });
  for (const s of sides) {
    plate(m.rubber,bank.map(([x,y])=>[s*x,y]),10,5,1.2);
    for (const [x,y] of [[49,40],[82,21],[78,-56],[27,-47],[121,63],[52,-20]]) {
      bolt(s*x,y,x>=78?13:10);
    }
    for(const x of [79,101]) box(m.inner,[x*s,37+(x-79)*.41,15],[2,16,7],s*.39);
    for(const y of [-7.5,-30.5]) box(m.inner,[s*78,y,15],[20,1.8,6]);
  }
  // A single alpha-tested atlas for the twelve backlit cap legends.
  const labels = canvasMap(768,256,g=>{
    g.textAlign='center'; g.textBaseline='middle';
    keys.forEach(([,,,color],i)=>{
      const name=keys[i][2];
      g.fillStyle=['#dbdfeb','#ffe033','#20dc65'].includes(color)?'#00130e':'#fff';
      g.font='900 '+(name.length===1?95:61)+'px Arial';
      g.fillText(name,(i%6+.5)*128,i<6?65:193,123);
    });
  });
  const ink=new T.MeshBasicMaterial({map:labels,alphaTest:.34,toneMapped:false});
  for(const [i,[x,y,name,color]] of keys.entries()) {
    const guard=name==='PIT' || name==='FCY';
    if (guard) rod(m.mesh,[x,y,13],[x,y,17],11.8,11.3,24);
    const z=guard?17:13;
    button(x,y,z,color);
    const cap=add(ink,new T.PlaneGeometry(11.5,11.5).translate(x,y,z+7.7)), uv=cap.attributes.uv;
    for(let j=0;j<uv.count;j++) uv.setXY(j,(i%6+uv.getX(j))/6,((i<6?1:0)+uv.getY(j))/2);
  }
  for(const [x,y,,angle] of selectors) {
    rod(m.black,[x,y,10],[x,y,16],15.4,15.4,32);
    rod(m.mesh,[x,y,16],[x,y,18],15.2,14,32);
    rod(m.inner,[x,y,18],[x,y,19],14,13,32);
    // The selector has a raised, tapered fin and a small white index.
    plate(m.black,[[-6,-12],[6,-12],[3,13],[-3,13]].map(([u,v])=>
      [x+u*cos(angle)-v*sin(angle),y+u*sin(angle)+v*cos(angle)]),23,8,1);
    add(m.metal,new T.BoxGeometry(4,22,2).rotateZ(angle).translate(x,y,27));
    add(m.light,new T.BoxGeometry(2.6,7,1).translate(0,8,0).rotateZ(angle).translate(x,y,28.5));
    bolt(x,y,28);
  }
}

// The wrists terminate at the same points as the two articulated sleeves
// in carmodel. Cinch the cuff, build up the knuckles and curl each finger
// back round the suede. The thumb rides clear of the upper buttons.
function gauntlets(k,accent) {
  const {m,surface,tube,oval}=k;
  const palm=sections([[-32,144,0,8,24],[-17,158,0,19,42],[5,163,1,24,48],
    [26,160,-1,29,44],[42,164,-3,28,39],[61,178,-8,30,33],[78,186,-9,32,32]]);
  const fabric=canvasMap(512,384,(g,w,h)=>{
    g.fillStyle='#151820'; g.fillRect(0,0,w,h);
    g.fillStyle='#263337'; g.fillRect(0,98,w,210);
    for(let j=0;j<h;j+=6) for(let i=0;i<w;i+=6) {
      g.fillStyle='#7a8f973b'; g.fillRect(i+j%4,j,3,2);
    }
    for(const x of [81,355]) {
      for(const [width,offset,color] of [[53,0,'#dce2dd'],[21,22,accent],[3,40,'#abbab8']]) {
        g.beginPath(); g.moveTo(x+offset,0);
        g.bezierCurveTo(x+offset+63,90,x+offset-59,214,x+offset+21,h);
        g.strokeStyle=color; g.lineWidth=width; g.setLineDash(width===3?[6,6]:[]); g.stroke();
      }
    }
    g.fillStyle='#091313'; g.fillRect(0,0,w,58);
    g.fillStyle=accent; g.fillRect(0,54,w,12);
    g.fillStyle='#e4e9ed'; g.fillRect(0,35,w,5);
  });
  const cloth=new T.MeshStandardMaterial({map:fabric,side:T.DoubleSide,roughness:.98,
    emissiveMap:fabric,emissive:0xffffff,emissiveIntensity:.28});
  for (const s of sides) {
    const hand=(u,v)=>{
      const z=-32+110*v, [x,y,rx,ry]=palm(z);
      return [s*(x+rx*cos(2*PI*u)),y+ry*sin(2*PI*u),z];
    };
    surface(cloth,32,20,hand);
    oval(m.black,[s*186,-9,75],[31,31,9]);
    for(const v of [.84,.99]) tube(m.inner,Array.from({length:18},(_,i)=>hand(i/18,v)),1.6,true,18);
    for(let i=0;i<4;i++) {
      const y=30-i*20;
      tube(m.rubber,[[s*165,y,4],[s*162,y,-20],[s*136,y,-32],[s*116,y,-19],[s*115,y,-3]],10,false,14);
    }
    oval(m.rubber,[s*145,10,26],[22,21,14]);
    tube(m.rubber,[[s*157,6,27],[s*138,16,31],[s*124,21,27],[s*112,19,20]],12,false,18);
    oval(m.rubber,[s*112,19,20],[11.8,12,12]);
    for (const [mat,dy,r] of [[m.trim,0,1.5],[m.mesh,-5,1.1]]) {
      tube(mat,[[s*160,11+dy,40],[s*141,22+dy,43],[s*123,24+dy,39],[s*111,22+dy,32]],r,false,16);
    }
  }
}

export function amrWheel(k, spin, hardware, accent) {
  const {m,rod,plate,box,tube}=k;
  const wheel = new T.Group();
  wheel.rotation.y=-PI/2;
  wheel.scale.setScalar(.001);
  spin.add(wheel);
  const paddles=sides.map(s=>{
    const paddle=new T.Group();
    paddle.position.set(54*s,0,-21);
    wheel.add(paddle);
    plate(m.mesh,[[-9,12],[18,89],[34,100],[53,90],[54,-32],[23,-36],[7,-8]]
      .map(([x,y])=>[x*s,y]),0,5,1.6);
    box(m.light,[s*34,89,4],[14,2.3,1]);
    if (s>0) box(m.light,[s*34,89,4],[2.3,14,1]);
    k.flush(paddle);
    return paddle;
  });
  controls(k,hardware);
  for(const s of sides) {
    rod(m.metal,[s*54,0,-21],[s*54,0,-8],9,8,14);
    const grip=[[109,57,-4],[132,53,-3],[141,29,-1],[141,-27,-1],[132,-54,-4],[116,-60,-3],[94,-60,-4]];
    tube(m.rubber,grip.map(([x,y,z])=>[s*x,y,z]),16,false,42);
    for (const t of sides) {
      tube(m.inner,[[s*112,58*t,10],[s*129,53*t,10],[s*138,40*t,14]],2,false,12);
    }
  }
  gauntlets(k,accent);
  k.flush(wheel);
  let previous;
  return (gear,dt)=>{
    for (const paddle of paddles) paddle.rotation.y*=Math.exp(-20*dt);
    if (gear>0 && previous>0 && gear!==previous) {
      const up=gear>previous;
      paddles[up?1:0].rotation.y=up?-.33:.33;
    }
    previous=gear;
  };
}
