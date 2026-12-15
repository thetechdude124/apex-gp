// ORECA 07, ELMS high-downforce bodywork. Stations in metres, +X forward.
// Keep the visual axles independent of the game's rounded handling parameters.
import { abs, clamp, cos, mix, PI, sections, sides, sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { ease, join, line } from '../studies/skin.js';
import { cockpit } from './cockpit.js';
import { frontBody } from './front.js';
import { rearBody } from './rear.js';

export const dimensions = { a:1.605, b:1.4, nose:2.6, tail:-2.145, half:.9475, height:1.045,
  frontTrack:1.57, rearTrack:1.55, radius:.335, rearRadius:.35 };

// Crown height, inboard valley height and half-beam. The saddle at the
// driver's elbow rolls up into the rear haunch, leaving the deck down low.
const stations=sections([
  [-2.122,.603,.366,.937],[-1.995,.617,.389,.946],[-1.77,.681,.42,.9475],
  [-1.54,.735,.432,.9475],[-1.37,.746,.444,.9475],[-1.11,.729,.458,.9475],
  [-.73,.699,.478,.944],[-.46,.649,.488,.936],[-.26,.546,.489,.916],
  [-.18,.495,.486,.898],[.21,.475,.476,.88],[.52,.493,.484,.929],
  [.66,.495,.486,.9475],[1.04,.499,.49,.9475],[1.17,.561,.486,.9475],
  [1.32,.665,.472,.9475],[1.51,.707,.436,.9475],[1.68,.711,.411,.9475],
  [1.9,.706,.363,.9475],[2.04,.691,.323,.946],[2.15,.659,.301,.933],
]);
// Grids reuse each station along a row. Cache only for this build.
const profiles=new Map();
function section(x) {
  if(profiles.has(x)) return profiles.get(x);
  const [h,valley,w]=stations(x);
  const rear=ease((-x-.12)/.61), front=ease((x-1.06)/.31);
  const roll=mix(.095,.019,Math.max(front,rear));
  const shoulder=sections([
    [.46,valley+.009],[.524,valley],[.556,mix(valley,h,.104+.19*rear)],
    [.608,mix(valley,h,.77-.17*rear)],[.659,h-.009],[.762,h],
    [w-.076,h-.004],[w-.028,h-.008],[w-.008,h-.014],[w,h-roll],
  ]);
  const profile={h,w,roll,shoulder};
  profiles.set(x,profile);
  return profile;
}
const deck=(s,x,z,d=0)=>[x,section(x).shoulder(z)[0]+d,s*z];
function wall(s,x,y,d=0) {
  const {h,w,roll}=section(x);
  const depth=ease((h-roll-y)/.27);
  const tuck=.187*ease((x+1.061)/.587)*ease((.64-x)/.208);
  return [x,y,s*(w-depth*.009-ease((.343-y+.094*x)/.175)*tuck+d)];
}

// The number panel and nose graphics follow the paint on both sides.
export function board(k,map) {
  if(k.clay) return;
  k.graphic((g,w,h)=>{
    g.fillStyle='#092f82'; g.fillRect(0,0,w,h);
    g.fillStyle='#f9fafb'; g.fillRect(0,0,w,h*.178);
    g.textAlign='center'; g.textBaseline='middle';
    g.font='italic 900 97px Arial';g.fillStyle='#132b55';g.fillText('Sprint',w/2,h*.1);
    g.font='italic 900 659px Arial';g.fillStyle='#fff';g.fillText(String(k.number),w*.478,h*.629,w*.948);
  },map,1.08);
}

function fender(k,s,x0,x1,axle,r,opening) {
  const {m,surface,tube}=k;
  const [start,end]=opening, arch=r+.015;
  const top=(x,t,d)=>deck(s,x,mix(.46,stations(x)[2],t),d);
  const cut=(x,v,d=0)=>top(x,mix(.392,.854,v),d);
  const patch=(l,r,b,t)=>surface(m.paint,Math.ceil(41*(r-l)),Math.ceil(46*(t-b)),
    (u,v)=>top(mix(l,r,u),mix(b,t,v)));
  patch(x0,start,0,1);
  patch(end,x1,0,1);
  if(k.distant) patch(start,end,0,1);
  else {
    patch(start,end,0,.392); patch(start,end,.854,1);
    // Open holes over the slicks, with the turned-down edge of the laminate.
    for(const v of [0,1]) join(k,m.carbon,24,u=>cut(mix(start,end,u),v),u=>cut(mix(start,end,u),v,-.017));
    for(const x of opening) join(k,m.carbon,19,v=>cut(x,v),v=>cut(x,v,-.048));
    surface(m.carbon,7,14,(u,v)=>cut(end-.019+.019*u,v,.003+.022*u));
    tube(m.inner,line(22,v=>cut(end,v,.024)),.002);
    surface(m.black,18,12,(u,v)=>cut(mix(start,end,u),v,-.166));
  }
  const skin=(x,y,v)=>wall(s,x,mix(y,top(x,1)[1],v));
  for(const [l,h] of [[x0,axle-arch],[axle+arch,x1]]) {
    surface(m.paint,Math.ceil(31*(h-l)),18,(u,v)=>skin(mix(l,h,u),.085,v));
  }
  surface(m.paint,62,9,(u,v)=>skin(axle-arch*cos(PI*u),r+arch*sin(PI*u),v));
  const lip=(u,d,z)=>{
    const a=PI*clamp((u-.16)/.68);
    return wall(s,axle-(arch+d)*cos(a),r+(arch+d)*sin(a)-(r-.084)*clamp((abs(u-.5)-.34)/.16),z);
  };
  surface(m.inner,82,3,(u,v)=>lip(u,0,-.298*v));
  surface(m.carbon,82,2,(u,v)=>lip(u,.005*v,.001));
  if(!k.low) {
    tube(m.mesh,line(65,t=>lip(t,.005,.001)),.0016);
    // Small quick releases either side of each wheel opening.
    for(const x of [start-.074,end+.047]) {
      const at=(u,v,d)=>top(x+.031*u,.61+.024*v,.002+d);
      aperture(k,at,m.mesh,m.inner,.14,.48);
      k.rod(m.metal,at(-.58,0,.008),at(.58,0,.008),.003);
    }
  }
}

function sidepod(k,s) {
  const {m,rod,surface,tube,label}=k;
  const side=(x,y,d=.003)=>wall(s,x,y,d);
  // Hollow out the lower sidepod and wrap the feed lip back into the sill.
  const flute=(x,t,d=0)=>{
    const f=ease((x+.994)/.45)*ease((.638-x)/.259);
    const y=.222+.094*x+.141*t;
    const [,,z]=side(x,y,0);
    return [x,y,s*(abs(z)+.002+f*.033*(1-t*t)+d)];
  };
  surface(m.carbon,58,14,(u,v)=>flute(mix(-.37,.622,u),mix(-.787,-.315,v)));
  surface(m.accent,58,4,(u,v)=>flute(mix(-.37,.622,u),mix(-.315,-.206,v),.002));
  const scoop=(u,v,d)=>flute(.026+.146*u+.061*v,.28+.457*v,d+.012);
  aperture(k,scoop,m.carbon,m.black,.104,.64);
  if(!k.low) for(let j=-2;j<=2;j++) rod(m.mesh,scoop(.25*j,-.58,.007),scoop(.25*j,.58,.007),.0024);
  // Flat floor with an upturned perimeter and a thicker replaceable rub strip.
  surface(m.carbon,40,15,(u,v)=>[mix(-1.034,1.25,u),.054+.018*v**6,s*.947*v]);
  surface(m.carbon,40,3,(u,v)=>[mix(-1.034,1.25,u),.054+.047*v,s*(.947-.023*v)]);
  tube(m.carbon,[[-1.034,.073,s*.936],[.33,.073,s*.936],[1.25,.073,s*.936]],.011);
  // The two side pipes sit in cutouts in the foil-faced heat shielding.
  const shield=(x,v,d=0)=>{
    const y=.101+v*(.246-.097*(x+1.044));
    const [,,z]=side(x,y,0);
    return [x,y,s*(abs(z)+.004+d)];
  };
  surface(m.mesh,36,13,(u,v)=>shield(mix(-1.034,-.371+.116*v*v,u),v));
  surface(m.metal,36,5,(u,v)=>shield(mix(-1.034,-.481,u),.145+.764*v,.002));
  if(!k.low) for(const x of [-.994,-.869,-.744,-.619,-.494]) for(const v of [.179,.849])
    rod(m.chrome,shield(x,v,.003),shield(x,v,.007),.004,.003,6);
  const port=(u,v,d)=>{
    const [x,y,z]=shield(-.784+.101*u,.437+v*.257,d+.006);
    return [x,y,s*Math.min(.946,abs(z))];
  };
  aperture(k,port,m.mesh,m.black,.125,.86);
  const bell=(t,r,d)=>{
    const a=2*PI*t;
    return [-.784+.068*r*cos(a)-.019*d,.199+.046*r*sin(a),s*(.877-.028*r*cos(a)+.038*d)];
  };
  for(const [mat,r0,r1,d0,d1] of [[m.metal,1.18,1,-.83,1],[m.chrome,1,.938,1,1],[m.inner,.938,.89,1,.17]]) {
    surface(mat,36,3,(u,v)=>bell(u,mix(r0,r1,v),mix(d0,d1,v)));
  }
  surface(m.black,32,2,(u,v)=>bell(u,.9*v,.18));
  if(k.clay) return;
  surface(m.trim,55,4,(u,v)=>side(mix(-2.122,-1.76,u),.09+.354*v,.003));
  // Swept shoulder graphic across the rear fairing, above the wheel cutout.
  const band=(u,t)=>{
    const x=mix(-1.044,-.221,u);
    return side(x,.37+.041*u+.024*t,.007);
  };
  surface(m.accent,43,4,band);
  // Wrap a pair of speed lines over the top of the haunch.
  const sweep=(u,v)=>{
    const x=mix(-1.937,-.39,u), t=.064+.211*u+.119*v;
    return deck(s,x,mix(.46,section(x).w,t),.003);
  };
  surface(m.accent,51,6,sweep);
  surface(m.trim,51,2,(u,v)=>sweep(u,1.09+.176*v));
  label('Rillstone',(u,v)=>side(-.734+(u-.5)*s*.467,.476+.098*v,.006),k.contrast,4.7);
  label('ENDURO',(u,v)=>side(-1.945+s*(u-.5)*.31,.317+.064*v,.007),k.contrast==='#fff'?'#101725':'white',5.1);
  board(k,(u,v)=>side(.82+(u-.5)*s*.324,.115+.303*v,.008));
  label('P2',(u,v)=>side(1.074+s*(u-.5)*.135,.245+.12*v,.006),'#123b80',1.14,.81,'white');
  if(!k.low) {
    for(const x of [.623,1.205]) tube(m.inner,line(14,v=>side(x,.088+.31*v,.003)),.0018);
    for(let i=0;i<3;i++) rod(m.black,side(.601,.164+.069*i),side(.601,.164+.069*i,.011),.022);
  }
}

export function oreca(k,spec) {
  Object.assign(spec,dimensions,{p2:true,lampAt:[2.239,.535,.785],mirror:[1.046,.759,.773],curvedMirrors:true,
    eye:[.404,.773,-.148],pod:[.447,1.119,0],roofHeight:.971});
  const {a,b,radius,rearRadius}=spec, {m}=k;
  m.carbon.color.setHex(0x32363e); m.carbon.roughness=.395;
  m.glass.opacity=.72; m.glass.metalness=.4; m.glass.roughness=.137;
  m.cover.opacity=.19;
  if(!k.clay) m.paint.roughness=.21;
  k.box(m.carbon,[.516,.065,0],[2.91,.042,1.18]);
  for(const s of sides) {
    fender(k,s,-2.122,.22,-b,rearRadius,[-1.663,-1.151]);
    fender(k,s,.22,2.05,a,radius,[1.364,1.817]);
    sidepod(k,s);
  }
  cockpit(k,spec,deck);
  rearBody(k,spec,deck);
  frontBody(k,spec,deck,wall,board);
  profiles.clear();
  return spec;
}
