// At the longest range a car is only a few dozen pixels wide. Keep the
// outline, large colour blocks and live lights. All dimensions are in the
// same axle frame as the moving rig, including the staggered tyre widths.
import { CircleGeometry, CylinderGeometry, SphereGeometry } from 'three';
import { mix, PI, sides } from './surfaces.js';
import { tireHalfWidth } from './wheels.js';
import { stripes } from './studies/markings.js';
import { wingPlan } from './studies/wing.js';

function wing(k, x, y, half, chord, base, mount, open = false) {
  const {m,box,plate} = k;
  box(open ? m.trim : m.carbon,[x+chord/2,y,0],[chord,open?.11:.045,2*half],-.21);
  if(open) box(m.paint,[x+chord*.65,y-.081,0],[chord*.7,.063,2*half],-.25);
  for (const s of sides) {
    plate(m.carbon,[[x,y+.09],[x+chord,y+.015],[x+chord,y-.11],[x,y-.14]],s*half);
    const offset = open ? 0 : .22;
    box(m.carbon,[x+chord*.66+offset/2,(base+y)/2,s*mount],
      [.09,Math.hypot(y-base,offset),.036],Math.atan2(offset,y-base));
  }
}

function formula(k, spec) {
  const {m,loft,box,add} = k, {a,b,driverEye,lampAt,flapAt} = spec;
  const junior = spec.id === 'formB', [tip,h] = lampAt, [tail,top] = flapAt;
  const span = junior ? .93 : .99, pod = junior ? .67 : .82;
  loft(m.paint,[[tail+.17,.18,.41,.15],[-b,.1,.53,.19],[-.4,.08,.67,.31],
    [.52,.09,.63,.32],[a,.23,.46,.15],[tip,h-.05,h+.05,.085]],1,10,8);
  loft(m.paint,[[-b,.46,.73,.09],[-.54,.53,.94,.2],[0,.56,1.04,.19]],1,4,8);
  for(const s of sides) {
    loft(m.paint,[[-b,.18,.32,.08,.3],[-.46,.16,.58,.25,pod-.25],
      [.42,.18,.61,.26,pod-.26],[junior?.79:.94,.25,.54,.19,pod-.23]],s,4,8);
    box(m.accent,[0,.42,s*pod],[1.12,.041,.012]);
  }
  box(m.carbon,[-.2,.092,0],[2.5,.099,2*pod]);
  box(m.carbon,[tail+.53,.168,0],[1.06,.145,1.11],-.11);
  box(m.inner,[tail+.14,.307,0],[.27,.24,.18]);
  for(const x of [-b,a]) box(m.carbon,[x,.38,0],[.11,.061,1.6]);
  box(m.carbon,[tip-(spec.sf21?.14:.26),.12,0],[.55,.08,span*2],-.18);
  box(m.paint,[tip-.47,.212,0],[.22,.06,span*2],-.23);
  add(m.accent,new SphereGeometry(.14,6,4).translate(driverEye[0]-.024,driverEye[1]-.022,0));
  if(junior) {
    const arch=t=>.947-.139*t**4;
    k.surface(m.trim,10,2,(u,v)=>[tail+.393*v,arch(2*u-1)-.123*v,(u-.5)*1.17]);
    for(const s of sides) {
      box(m.paint,[tail+.205,.53,.51*s],[.347,.466,.028],.068);
      box(m.carbon,[tail+.407,.578,.098*s],[.064,.602,.031]);
    }
  } else wing(k,tail,top-.08,spec.sf21?.519:.616,.41,.24,.085,true);
  if(spec.sf21) for(const s of sides) box(m.red,[tail-.012,.825,.519*s],[.025,.16,.019]);
  box(m.red,[tail,.262,0],[.025,.098,.078]);
}

function canopy(k, [front,a,b,rear,belt,h,w,cap], paint=k.m.paint) {
  const {m,surface} = k;
  surface(paint,1,4,(u,v)=>[mix(b,a,u),h-.06*(2*v-1)**2,cap*(2*v-1)]);
  for(const [x,foot] of [[a,front],[b,rear]]) {
    surface(m.glass,4,1,(u,v)=>[mix(x,foot,v),mix(h-.06*(2*u-1)**2,belt-.08,v),mix(cap,w,v)*(2*u-1)]);
  }
  for(const s of sides) {
    surface(m.glass,1,1,(u,v)=>[mix(mix(b,a,u),mix(rear,front,u),v),mix(h-.06,belt-.08,v),s*mix(cap,w,v)]);
  }
}

function oreca(k,{a,b,nose,tail}) {
  const {m,loft,box,plate}=k;
  loft(m.paint,[[tail,.22,.37,.54],[-b,.1,.625,.53],[.8,.09,.54,.56],
    [a,.1,.528,.52],[nose-.05,.08,.148,.56]],1,8,8);
  for(const s of sides) {
    loft(m.paint,[[tail,.13,.6,.18,.75],[-b,.1,.748,.231,.708],[.53,.12,.482,.216,.71],
      [a,.1,.723,.192,.75],[2.238,.09,.616,.18,.748]],s,9,8);
    box(m.accent,[0,.324,s*.918],[1.66,.066,.015]);
    box(m.red,[tail,.17,s*.784],[.015,.033,.217]);
  }
  box(m.carbon,[(nose+tail)/2,.069,0],[nose-tail,.052,1.884]);
  box(m.inner,[tail+.079,.29,0],[.148,.201,1.847]);
  plate(m.paint,[[-1.667,.39],[-1.663,1.034],[.673,1.034],[.649,.521]],0);
  canopy(k,[1.427,.761,.12,-.31,.547,.964,.421,.287]);
  box(m.carbon,[-1.971,.898,0],[.339,.045,1.835],-.243);
}
function prototype(k, {a,b,nose,tail,index,id}, {tip,tipH,breadth,roof,finTop,end,peak,wing:foil}) {
  const {m,loft,box,plate} = k;
  loft(m.paint,[[tail,.2,.52,.66],[-b,.09,.67,.58],[.8,.09,.54,.59],
    [a,.14,.52,breadth+.1],[tip,.12,tipH,id==='proto1'?.72:breadth*.68]],1,id==='proto1'?6:8,8);
  for(const s of sides) {
    loft(m.paint,[[tail,.17,.52,.24,.69],[-b,.11,.81,.27,.66],
      [.45,.12,.57,.29,.65],[a,.1,.797,.21,.72],[nose-.04,.12,.32,.15,.76]],s,8,8);
    if(id==='proto1') {
      // A single sloped strip carries the flash of colour at long range.
      k.surface(m.accent,1,1,(u,v)=>[.72-1.65*u,.343+.085*u+.039*v,s*.949]);
      box(m.red,[tail,.482,s*.952],[.036,.465,.05]);
    } else {
      box(m.accent,[0,.42,s*.934],[1.65,.055,.014]);
      box(m.red,[tail-.03,.46,s*.71],[.025,.034,.38]);
    }
  }
  const floorFront=id==='proto1'?nose:nose+.08, floorRear=id==='proto1'?tail-.1:tail-.08;
  box(m.carbon,[(floorFront+floorRear)/2,.093,0],[floorFront-floorRear,.1,1.94]);
  box(m.inner,[tail,.277,0],[.14,.31,1.7]);
  plate(index===3 && id!=='proto1' ? m.paint : m.trim,[[tail+.086,.517],[end,peak],
    [-b+.033,finTop-.034],[-.293,roof[5]+.014],[-.18,.54]],0);
  canopy(k,roof);
  if(id==='proto1') box(m.trim,[-.11,1.123,0],[.117,.09,.079]);
  const [leading,lo]=foil(0,0), [trailing,hi]=foil(0,1), span=foil(1,1)[2];
  wing(k,trailing,(lo+hi)/2,span,leading-trailing,.477,index===3 ? .609 : .418);
  if(id!=='proto1') box(m.red,[tail-.1,.346,0],[.01,.13,.07]);
}

function gt(k, spec, shell) {
  const {m,surface,box} = k, {a,b,id,study,variant,radius} = spec;
  const {tail,nose,flank} = shell;
  const roof = shell.roof ?? shell.glass;
  const deck = study ? (x,t)=>shell.deck(x,t*shell.width(x)) : shell.top;
  // The same stations meet both sides of the deck and follow the wheel
  // cutouts. Keep the real shoulder roll and the sweep of both bumpers.
  const r = radius+.019, diagonal = r*Math.SQRT1_2;
  const arch = x => [x-r-.04,x-r,x-diagonal,x,x+diagonal,x+r,x+r+.04];
  const split = shell.evo && (spec.livery===1 || spec.livery===2);
  const rear = [tail,...arch(-b)], seam = rear.length;
  const rows = [...rear,split ? -.402 : 0,...arch(a),nose-.16,nose];
  const n = rows.length-1, station = u => rows[Math.round(u*n)];
  // Keep the large dark nose when a 720S switches to its last two draws.
  const panels = split ? [[m.paint,0,seam],[m.trim,seam,n]] : [[m.paint,0,n]];
  for (const [mat,lo,hi] of panels) {
    surface(mat,hi-lo,8,(u,v)=>deck(rows[lo+Math.round(u*(hi-lo))],2*v-1));
  }
  if(study && !shell.evo && id!=='mercedes') {
    // Project the same livery bands onto the coarse panels.
    stripes(k,spec,(z,u)=>{
      const [x,y]=deck(station(1-4*u/n),0);
      return [x,y+.008,z];
    },4);
    stripes(k,spec,(z,u)=>[mix(roof[2],roof[1],u),roof[5]+.003,z],1);
    if(shell.rsr) {
      const [x,y]=deck(tail,0);
      stripes(k,spec,(z,u)=>[x-.022,mix(shell.exit(z),y,u),z],1);
    }
  }
  for(const s of sides) for(const [mat,lo,hi] of panels) {
    surface(mat,hi-lo,1,(u,v)=>{
      const x=rows[lo+Math.round(u*(hi-lo))], d=Math.min(Math.abs(x+b),Math.abs(x-a));
      const bottom=d>r+1e-6 ? .1 : radius+Math.sqrt(Math.max(0,r*r-d*d));
      return v ? deck(x,s) : flank(x,bottom,s);
    });
  }
  for(const x of [tail,nose]) {
    surface(split && x===nose ? m.trim : m.paint,8,1,(u,v)=>{
      const [px,y,z]=deck(x,2*u-1);
      return [px,mix(.1,y,v),z];
    });
  }
  canopy(k,roof,split ? m.trim : m.paint);
  // The floor follows the rounded plan, narrowing under the axles.
  box(m.carbon,[0,.085,0],[3,.064,1.53]);
  for(const x of [tail,nose]) {
    const dir = x===nose ? 1 : -1;
    surface(m.carbon,8,1,(u,v)=>{
      const [px,,z]=deck(x,2*u-1);
      return [px+dir*(v ? (shell.evo && x===nose ? .079 : .12) : -1),.066,z*1.04];
    });
  }
  const fascia = (x,mat,start,end,lo,hi,d) => surface(mat,8,1,(u,v)=>{
    const [px,,z] = deck(x,mix(start,end,u));
    return [px+d,mix(lo,hi,v),z];
  });
  if(study) {
    surface(m.inner,10,1,(u,v)=>{
      const [x,,z]=deck(nose,(2*u-1)*shell.opening/shell.width(nose));
      return [x+.016,v ? shell.mouth(z) : shell.chin(z),z];
    });
    surface(m.inner,10,1,(u,v)=>{
      const [x,,z]=deck(tail,(2*u-1)*.82);
      return [x-.016,mix(.071,shell.exit(z),v),z];
    });
  } else {
    fascia(nose,m.inner,-.72,.72,.1,.31,.016);
    fascia(tail,m.inner,-.73,.73,.071,.249,-.016);
    fascia(tail,m.inner,-.94,.94,.39,.644,-.016);
  }
  const {span,chord,height,pitch} = shell.foil ?? (shell.evo ? {span:1,chord:.36,height:1.17,pitch:0} : study ? wingPlan(id==='falke',variant)
    : {span:1.02,chord:.37,height:shell.wing,pitch:0});
  wing(k,tail-(shell.foil?.overhang ?? (shell.evo ? .31 : study ? .23 : .16)),height+pitch/2,span,chord,.63,.49);
  // Follow the rounded rear corners so the lamps stay outside the paint.
  const lightY = shell.evo ? .723 : id==='mercedes' ? .652 : shell.rsr ? .687 : id==='volante' ? .713 : .55;
  for(const s of sides) {
    if(id==='ashford') {
      surface(m.red,8,1,(u,v)=>{
        const f=.944*u, [x,,z]=deck(tail,s*f);
        return [x-.032,shell.bridge(f)+.027*v-.011,z];
      });
    } else fascia(tail,m.red,s*(shell.rsr?0:.43),s*.91,lightY,lightY+.032,-.032);
    surface(m.lens,1,1,(u,v)=>{
      const [x,y,z]=deck(nose-.14-.21*u,s*(.596+.245*v));
      return [x+.02,y+.031,z];
    });
    box(m.accent,[0,.127,s*.977],[1.7,.048,.022]);
  }
}

export function silhouette(k,spec,profile,wheels) {
  if (spec.open) formula(k,spec);
  else if (spec.p2) oreca(k,spec);
  else if (spec.family==='prototype') prototype(k,spec,profile);
  else gt(k,spec,profile);
  for(const w of wheels) {
    const {x,y:r,z} = w.steer.position, half = tireHalfWidth(spec,w.front);
    k.add(k.m.rubber,new CylinderGeometry(r,r,2*half,8).rotateX(PI/2).translate(x,r,z));
    k.add(k.m.carbon,new CircleGeometry(spec.sf21?.17:.22,8).translate(x,r,z+Math.sign(z)*(half+.003)));
  }
}
