// Cadillac Racing V-Series.R, 2023 Le Mans body. Metres from the simulation
// origin. The render wheelbase is independent of the P1 handling tune.
import { sides, PI, sin, cos, abs, mix, clamp, sections } from '../surfaces.js';
import { cabin } from '../cabin.js';
import { line, between } from './curves.js';
import { nose } from './nose.js';
import { tail } from './tail.js';
import { stripes, markings } from './graphics.js';

export const cadillacSize = { a:1.69, b:1.458, radius:.355, track:.984 };
const smooth = t => clamp(t)**2*(3-2*clamp(t));

// X, spine, channel, shoulder crown, outer radius, roll height, half-width.
// Use a single continuous skin between the two axles, including the flanks
// of the front wheel housings. Only the nose and tail vary in plan.
const form = sections([
  [-2.31,.562,.521,.769,.085,.017,.977],
  [-2.18,.569,.522,.775,.088,.022,.983],
  [-1.83,.588,.547,.79,.102,.032,.994],
  [-1.46,.606,.584,.802,.112,.048,1],
  [-1.08,.608,.593,.779,.135,.057,.992],
  [-.72,.589,.565,.694,.146,.059,.981],
  [-.33,.576,.552,.611,.128,.049,.967],
  [.15,.565,.538,.577,.116,.04,.949],
  [.61,.56,.525,.561,.094,.044,.937],
  [.92,.565,.545,.608,.11,.053,.958],
  [1.17,.578,.572,.708,.12,.055,.987],
  [1.46,.562,.563,.771,.119,.039,.999],
  [1.66,.533,.521,.767,.117,.034,1],
  [1.85,.507,.49,.757,.116,.031,1],
  [2.08,.468,.455,.709,.138,.041,.996],
  [2.27,.428,.424,.606,.125,.054,.991],
  [2.47,.385,.388,.497,.087,.039,.974],
  [2.625,.348,.35,.406,.048,.007,.945],
]);
export function coachwork() {
  const front=2.625, rear=-2.31;
  function deck(x,t,d=0) {
    const [spine,valley,peak,radius,roll,width] = form(x);
    const z=abs(t), end=1-radius, apex=end-.082;
    const trough=.403+.078*smooth((x+.8)/1.97);
    const shoulder=smooth((z-trough)/(apex-trough));
    // Broad shallow V in the hood, rising smoothly up the inside of
    // the wheel arch, then tightening quickly into the vertical wall.
    let y=mix(spine,valley,smooth(z/trough))+(peak-valley)*shoulder;
    y-=roll*(.13*smooth((z-apex)/.082)+.87*(1-Math.sqrt(Math.max(0,1-clamp((z-end)/radius)**2))));
    const sweep=.207*z**2.45*smooth((x-2.05)/.575);
    return [x-sweep+.032*z*z*smooth((-1.86-x)/.45),y+d,t*width];
  }
  // Match the cut-outs to the physical X coordinate, independently of
  // the sweep of the bonnet. Use the same arc for lip and wheel tub.
  const side=(x,y,s,d=0)=>{
    const [px,top,z]=deck(x,1);
    const v=clamp((top-y)/(top-.115));
    const cabin=smooth((x+1.14)/.64)*smooth((1.17-x)/.42);
    const recess=.155*cabin*smooth((.435-y)/.246)*smooth((.99-x)/.47);
    const inlet=.152*smooth((x-.544)/.385)*smooth((1.293-x)/.078)*smooth((y-.299)/.138);
    const inset=inlet+.04*smooth((x-2.17)/.455)*v;
    return [px-.065*v*smooth((x-2.18)/.445),y,s*(z+.002*sin(v*PI)-recess-inset+d)];
  };
  return {front,rear,deck,side};
}

function body(k,spec,shell,s) {
  const {m,surface,tube}=k, {front,rear,deck,side}=shell;
  const {a,b,radius:r}=spec;
  const arch=r+.02;
  // Real fender holes. Remove the crown between the two rails and return
  // the edges into a dark recessed well, leaving the tyre visible below.
  const hole=(x,v)=>{
    const f=(x-(a-.321))/.664;
    const w=.114*(1-.21*(2*f-1)**6);
    return .778+.011*f+(v*2-1)*w;
  };
  const panel=(start,end,l,h,nx,ny)=>surface(m.paint,nx,ny,(u,v)=>{
    const x=mix(start,end,u);
    return deck(x,s*mix(l(x),h(x),v));
  });
  // Trim a cockpit well out of the centre of the tub.
  const inside=x=>.417*smooth((1.29-x)/.38)*smooth((x+.75)/.37);
  const outside=()=>1;
  panel(rear,a-.321,inside,outside,154,48);
  panel(a-.321,a+.343,inside,x=>hole(x,0),36,31);
  panel(a-.321,a+.343,x=>hole(x,1),outside,36,14);
  panel(a+.343,front,inside,outside,40,52);
  const vent=(u,v,d=0)=>{
    const x=a-.321+.664*u;
    return deck(x,s*hole(x,v),d);
  };
  for(const axis of [0,1]) for(const j of [0,1]) {
    const edge=(u,d)=>axis?vent(j,u,d):vent(u,j,d);
    surface(m.carbon,24,3,(u,v)=>edge(u,-.096*v));
    if(!k.low && !(axis && j)) tube(m.carbon,line(23,u=>edge(axis?u:.75*u,.001)),.0035);
  }
  surface(m.black,22,4,(u,v)=>vent(u,v,-.095));
  if(!k.distant) for (let i=0;i<3;i++) surface(m.carbon,7,12,(u,v)=>
    vent(.026+.073*i+.047*u,.017+.966*v,-.043+.041*u));
  // Raised forward rim of the arch extractor.
  const scoop=(u,v)=>vent(.75+.25*u,v,.034*(1-u)*sin(PI*v)**.58);
  surface(m.paint,11,16,scoop);
  surface(m.black,16,2,(u,v)=>between(vent(.75,u,-.043),scoop(0,u),v));

  const wall=(x,lo,v)=>side(x,mix(lo,deck(x,1)[1],v),s);
  const span=(l,h,lo,n)=>surface(m.paint,n,15,(u,v)=>{
    const x=mix(l,h,u);
    return wall(x,lo(x),v);
  });
  span(rear,-b-arch,x=>.216+.012*smooth((-x-2)/.31),28);
  span(-b+arch,a-arch,()=>.116,92);
  span(a+arch,front,x=>.097+.098*smooth((x-2.138)/.487),36);
  for(const center of [a,-b]) {
    const foot=center>0?.097:.116;
    const archPoint=(u,d,t)=>{
      const x=center-(arch+d)*cos(PI*u);
      const y=r+(arch+d)*sin(PI*u);
      return side(x,y,s,t);
    };
    surface(m.paint,72,8,(u,v)=>wall(center-arch*cos(PI*u),r+arch*sin(PI*u),v));
    surface(m.carbon,72,3,(u,v)=>archPoint(u,.009*v,.002));
    surface(m.black,72,8,(u,v)=>{
      // The tunnel falls away beneath the inboard lip of the arch vent.
      const p=archPoint(u,0,-.367*v);
      const top=deck(p[0],abs(p[2])/deck(p[0],1)[2])[1];
      p[1]=Math.min(p[1],top-.014*clamp(v*8));
      return p;
    });
    for(const j of sides) {
      const x=center+j*arch;
      const y=j<0 && center<0?.216:j<0?.116:foot;
      surface(m.black,2,5,(u,v)=>side(x,mix(y,r,v),s,-u*.361));
      surface(m.carbon,2,5,(u,v)=>side(x+j*u*.008,mix(y,r,v),s,.002));
    }
    if(!k.distant) tube(m.inner,line(40,u=>archPoint(u,0,.003)),.004);
  }

  // Undercut floor edge, including the leading turning vane and a shadow
  // channel which narrows as it meets the rear wheel.
  const flank=(x,y,d=0)=>side(x,y,s,d);
  const sill=(u,v,d=0)=>{
    const x=mix(-b+arch,a-arch,u);
    return [x,.048+.05*v+.008*sin(PI*u)+d,s*(.964+.029*v-.008*u)];
  };
  for (const v of [0,1]) surface(m.carbon,50,4,(u,t)=>{
    const [x,y,z]=sill(u,v);
    return [x,y,t*z];
  });
  surface(m.carbon,48,6,sill);
  surface(m.inner,52,3,(u,v)=>between(sill(u,1),flank(mix(-b+arch,a-arch,u),.13),v));
  surface(m.paint,50,2,(u,v)=>sill(u,.15+.21*v,.001));
  // Turn the overhang back into the inlet instead of leaving an
  // open edge between the shoulder and the recessed wall.
  surface(m.carbon,38,9,(u,v)=>{
    const x=.544+.749*u;
    const p=deck(x,s);
    return between(p,flank(x,p[1]),v);
  });
  const wedge=(u,v,d=0)=>{
    const y=mix(.119,.598-.078*u,v);
    const x=mix(.562,1.309,u)+(.001+.511*(1-u))*v;
    return [x,y,s*(.996-.004*(1-u)*sin(v*PI)+d-.091*smooth((v-.68)/.32)*(1-u)**2)];
  };
  surface(m.paint,28,18,wedge);
  surface(m.carbon,12,3,(u,v)=>between(wedge(0,u),flank(wedge(0,u)[0]-.061,wedge(0,u)[1]),v));
  surface(m.inner,12,6,(u,v)=>wedge(.051+.196*u,.04+v*.423,.002));
  surface(m.paint,16,5,(u,v)=>between(wedge(u,1),flank(wedge(u,1)[0],wedge(u,1)[1]+.011),v));
  surface(m.inner,37,8,(u,v)=>flank(-.628+u*1.285+v*.21,.134+v*(.152+.09*u),.004));
  if(!k.distant) {
    tube(m.carbon,line(25,u=>wedge(0,u,.004)),.008);
    tube(m.black,line(18,u=>wedge(0,.55+.45*u,.006)),.005);
    for(let i=0;i<4;i++) surface(m.mesh,20,2,(u,v)=>
      flank(-.44+.83*u,.159+.029*i+.008*v+.018*u,.01));
  }
  // Each front arch ends in a flying bridge above the side inlet.
  // Return the blade into the fender and curl its outer edge downward.
  const tuck=([x,y,z])=>{
    const limit=deck(x,abs(z)/deck(x,1)[2])[1]-.012;
    return [x,mix(y,Math.min(y,limit),smooth((.94-abs(z))/.056)),z];
  };
  const vane=(u,v,d=0)=>{
    const z=.997-.433*v;
    return tuck([1.193-.14*u+.01*v,.643-.034*u-.015*v+.012*sin(v*PI)+d,s*z]);
  };
  const edge=(u,v,d=0)=>{
    const px=.659+.389*v, y=.31+.307*v;
    return tuck(between([px,y,s*(.998+d)],[px+.133,y+.011,s*(.682+d)],u));
  };
  surface(m.carbon,18,10,edge);
  surface(m.inner,18,8,(u,v)=>tuck([.713+.357*u,.341+.255*v,s*(.942-.191*(1-u))]));
  surface(m.mesh,13,6,(u,v)=>between(edge(u,0),wedge(.36*u,.36),v));
  for(const d of [0,-.018]) surface(m.carbon,12,15,(u,v)=>vane(u,v,d));
  surface(m.carbon,18,5,(u,v)=>[1.039+.146*u,.609+.033*v,s*.994]);
  surface(m.yellow,18,3,(u,v)=>vane(1,u,-.012*v));
  if(!k.distant) {
    tube(m.yellow,line(24,v=>edge(0,v,.001)),.004);
    tube(m.trim,line(27,u=>flank(-1.066+1.674*u,.539-.101*u,.003)),.002);
    surface(m.mesh,16,4,(u,v)=>flank(-.606+.912*u+.077*v,.164+.09*v+.025*u,.007));
    const cooling=(u,v,d=0)=>{
      const x=-1.002+.237*u;
      return flank(x,.162+.117*v,d+.004);
    };
    surface(m.trim,9,4,cooling);
    for(let i=0;i<3;i++) {
      const p=cooling(.19+.31*i,.331+.167*i,.003);
      k.rod(m.mesh,p,[p[0],p[1],p[2]+s*.004],.012,.011,10);
    }
  }
  stripes(k,spec,shell,s,wedge);
}

function mirrors(k,spec,shell) {
  const {m,loft,surface,tube}=k;
  const x=1.125, y=.782, z=.892;
  spec.mirror=[x-.066,y,z];
  spec.curvedMirrors=true;
  for(const s of sides) {
    const foot=shell.deck(x+.024,s*.816);
    const stem=(u,t)=>{
      const r=.035+.017*(2*u-1)**4;
      return [mix(foot[0],x,u)+r*cos(t*PI*2),mix(foot[1]-.013,y-.044,u),
        mix(foot[2],s*z,u)+.014*sin(t*PI*2)];
    };
    surface(m.carbon,14,16,stem);
    tube(m.carbon,line(16,t=>between([1.135,.625,s*.927],[x-.044,y-.016,s*z],t)),.016);
    const housing=loft(spec.livery===1?m.paint:m.trim,[
      [x-.063,y-.045,y+.046,.108,z,.44],[x-.041,y-.055,y+.052,.119,z,.57],
      [x+.009,y-.051,y+.054,.118,z-.006,.65],[x+.095,y-.024,y+.025,.077,z-.029,.8],
      [x+.119,y-.008,y+.009,.031,z-.049,.97],
    ],s,28,32);
    if(!k.low) tube(m.carbon,line(30,t=>housing(x-.064,2*PI*t)),.005);
  }
}

export function cadillac(k,spec) {
  Object.assign(spec,cadillacSize,{nose:2.69,tail:-2.31,p2:false});
  const shell=coachwork(), {m}=k;
  m.enamel=m.garnet.clone();
  m.enamel.color.set(0xe51d27);
  m.yellow=m.garnet.clone();
  m.yellow.color.set(0xffbb17);
  m.blue=m.garnet.clone();
  m.blue.color.set(0x1357c9);
  m.edge=m.mesh.clone();
  m.edge.color.set(0x575a60);
  m.carbon.roughness=.445;
  m.glass.opacity=.696;
  m.glass.roughness=.132;
  if(!k.clay) {
    m.paint.roughness=.22;
    m.paint.metalness=.33;
    m.trim.roughness=.29;
    m.trim.metalness=.35;
  }
  for(const s of sides) body(k,spec,shell,s);
  k.box(m.inner,[.09,.213,0],[1.48,.041,.843]);
  k.surface(m.carbon,9,6,(u,v)=>[1.294+.812*u,.049+.019*u,(2*v-1)*.681]);
  if(!k.low) {
    // Skid rails recessed between the front and rear tunnels.
    for(const z of [-.183,.183]) {
      k.box(m.mesh,[.375,.044,z],[2.971,.009,.074]);
      for(let j=0;j<9;j++) k.rod(m.metal,[-1+j*.34,.038,z],[-1+j*.34,.045,z],.013);
    }
  }
  const roof=[.953,.411,-.249,-1.329,.557,1.035,.495,.36];
  cabin(k,spec,roof);
  mirrors(k,spec,shell);
  nose(k,spec,shell);
  const profile=tail(k,spec,shell);
  if(!k.clay) markings(k,spec,shell);
  return { ...profile, roof, tip:shell.front,tipH:.348,breadth:.481 };
}
