import { cos,mix,PI,sides,sin } from '../surfaces.js';
import { aperture,cabin } from '../cabin.js';
import { skin,panels,join,line } from './skin.js';
import { markings } from './markings.js';
import { floor } from './floor.js';
import { noseDetails } from './nose.js';
import { tailDetails } from './rear.js';

export function mirrors(k,spec,{rsr,roof,deck}) {
  const curved=rsr || spec.id==='mercedes';
  const {m,loft,surface}=k;
  const x=roof[0]-(spec.id==='mercedes'?.067:curved?.137:.096), y=curved?.919:.948, z=curved?1.054:1.018;
  spec.mirror=[x-(curved?.059:.052),y,z];
  spec.curvedMirrors=curved;
  for(const s of sides) {
    const root=deck(x,s*.833);
    // Sweep an elliptical stay into the underside of the mirror housing.
    // The section follows the bend so it also has thickness head-on.
    const stay=(u,t)=>{
      const angle=PI*2*t;
      const dy=y-.014-root[1]-.023*PI*cos(u*PI);
      const dz=z-.833+.021*PI*cos(u*PI);
      const cross=(curved?.012:.015)*sin(angle)/Math.hypot(dy,dz);
      return [mix(root[0],x+.004,u)+(.031+.009*(1-u))*cos(angle),
        mix(root[1]-.009,y-.023,u)-.023*sin(u*PI)+cross*dz,
        s*(mix(.833,z,u)+.021*sin(PI*u)-cross*dy)];
    };
    aperture(k,(u,t,d)=>deck(x+.052*u,s*(.833+.027*t),d+.002),m.trim,m.carbon,.17,.635);
    surface(m.carbon,25,16,stay);
    if(curved) {
      // A taper in both plan and elevation, with a separate rolled rim
      // around the live rear-view glass and a painted upper shell.
      const housing=loft(m.carbon,[
        [x-.056,y-.049,y+.049,.109,z,.44],
        [x-.029,y-.057,y+.055,.118,z,.56],
        [x+.034,y-.052,y+.048,.11,z-.009,.67],
        [x+.089,y-.028,y+.023,.077,z-.026,.81],
        [x+.108,y-.009,y+.007,.039,z-.037,.97],
      ],s,32,36);
      const cap=(u,t)=>{
        const [a,b,c]=housing(x-.046+.149*u,(t-.5)*(2.53+.43*u));
        return [a,b+.003,c+.001*s*(t-.5)];
      };
      surface(spec.id==='mercedes'?m.paint:m.accent,26,17,cap);
      k.tube(m.inner,line(35,t=>housing(x-.05,2*PI*t)),.003);
      k.tube(m.trim,line(38,t=>housing(x-.056,2*PI*t)),.004);
      if(!k.low) {
        for(const f of [0,1]) k.tube(m.mesh,line(25,u=>cap(u,f)),.0016);
        const [x0,y0,z0]=root;
        k.rod(m.mesh,[x0,y0,z0],[x+.006,y0+.013,z0+.021*s],.019,.015);
      }
      continue;
    }
    const lens=loft(m.trim,[[x-.049,y-.047,y+.047,.107,z,.287],
      [x+.02,y-.056,y+.057,.108,z,.411],[x+.084,y-.029,y+.025,.093,z,.623],
      [x+.096,y-.009,y+.006,.072,z,.836]],s,27,31);
    surface(m.accent,21,19,(u,t)=>lens(x-.047+.135*u,2.03*(t-.5)).map((n,i)=>i===1?n+.003:n));
  }
}

export function buildStudy(k,spec) {
  const shell=skin(spec);
  k.m.carbon.color.set(0x383b43);
  k.m.carbon.roughness=.421;
  // The tunnel floor has a satin finish, unlike the polished wing.
  k.m.pan=k.m.carbon.clone();
  k.m.pan.roughness=.685;
  k.m.pan.metalness=.12;
  k.m.pan.color.set(0x292b31);
  k.m.mesh.color.set(0x454955);
  if(!k.clay) k.m.paint.roughness=.215;
  if(shell.rsr) {
    // Only the rear emitters share the game's brake intensity.
    k.m.enamel=k.m.rubber.clone();
    k.m.enamel.color.set(0xeb1915);
    // Exposed cut edges catch light even in the shadow of the bumper.
    k.m.edge=k.m.mesh.clone();
    k.m.edge.color.set(0x6c7079);
    k.m.edge.metalness=.28;
    k.m.edge.roughness=.4;
    k.m.carbon.roughness=.36;
    k.m.pan.color.set(0x363941);
    k.m.glass.opacity=.67;
    k.m.glass.metalness=.42;
    k.m.glass.roughness=.15;
    k.m.cover.opacity=.154;
  }
  spec.track=shell.rsr?1.005:.996;
  panels(k,spec,shell);
  floor(k,spec,shell);
  cabin(k,spec,shell.roof,shell.deck);
  for(const s of sides) door(k,spec,shell,s);
  mirrors(k,spec,shell);
  noseDetails(k,spec,shell);
  tailDetails(k,spec,shell);
  if(!k.clay) markings(k,spec,shell);
  return shell;
}

// Side outlet with a double rolled tip and an inset heat shield.
export function tailpipe(k,at,shape) {
  const {m,surface,rod}=k;
  const ring=(u,r,d)=>at(r*cos(2*PI*u),r*sin(2*PI*u),d);
  aperture(k,at,m.mesh,m.black,.091,shape);
  for(const [mat,r0,r1,d0,d1] of [[m.inner,.87,.835,.006,.02],
    [m.metal,.787,.777,.019,.035],[m.chrome,.777,.697,.035,.036],[m.inner,.697,.658,.036,.011]]) {
    surface(mat,44,4,(u,t)=>ring(u,mix(r0,r1,t),mix(d0,d1,t)));
  }
  surface(m.black,36,3,(u,t)=>ring(u,t*.684,.012));
  if(!k.low) for(let j=0;j<8;j++) rod(m.metal,ring(j/8,.955,.006),ring(j/8,.955,.016),.0035);
}

function door(k,spec,shell,s) {
  const {m,rod,tube,surface}=k, {rsr,edge,flank,deck}=shell;
  const {a,b}=spec;
  const side=(x,y,d=.003)=>flank(x,y,s,d);
  const handle=rsr?-.168:-.528, front=rsr?.888:.604, rear=rsr?-.306:-.709;
  const seam=[[rear,edge(rear)],[rear+.013,.593],[rear+.069,.422],[rear+.147,.273],
    [rear+.188,.233],[rear+.254,.216],[front-.114,.213],[front-.021,.226],[front+.012,.28],
    [front+.037,.461],[front+.03,.558],[front,edge(front)]];
  const pts=seam.flatMap(([x,y],i)=>{
    if(!seam[i+1]) return [side(x,y)];
    const [a,b]=seam[i+1];
    return line(8,u=>side(mix(x,a,u),mix(y,b,u),.0025)).slice(0,-1);
  });
  tube(m.inner,pts,.0021);
  for(const x of [rear,front]) tube(m.inner,line(23,u=>{
    const w=shell.width(x);
    return deck(x+.037*u,s*mix(w,.773,u*u),.002);
  }),.0022);
  const lock=(u,t,d)=>side(handle+.091*u,.621+.026*t+.005*u,.004+d);
  aperture(k,lock,m.trim,m.inner,.134,.633);
  const grip=(u,t)=>lock(1.952*u-.976,t-.253,.012+.023*sin(PI*u)*sin(PI*t));
  surface(m.paint,23,9,grip);
  join(k,m.trim,23,u=>grip(u,0),u=>grip(u,1));
  if(rsr) {
    // Scoop ahead of the rear arch. The inner vane curls forward
    // and returns into the recessed door at the base of the intake.
    const port=(u,t,d=0)=>{
      const y=.388+.312*t+.021*u*t;
      const x=-.471-.206*t+.016*sin(PI*t)+(.079+.207*t-.027*sin(PI*t))*u;
      return side(x,y,.006+d);
    };
    const intake=(u,t,d)=>port(.5+.498*u,.5+.495*t,d);
    aperture(k,intake,m.paint,m.black,.074,.346);
    surface(m.mesh,17,22,(u,t)=>port(.227+.604*u,.122+.758*t,.011));
    for(let j=0;j<7;j++) surface(m.inner,9,3,(u,t)=>port(.21+.657*u,.177+j*.101+.049*t,.014));
    surface(m.carbon,13,38,(u,t)=>port(.214+.221*u,.073+.865*t,.014+.026*(1-u)*sin(PI*t)));
    surface(m.inner,12,39,(u,t)=>port(.692+.224*u,.065+.858*t,.016+.029*u*sin(PI*t)));
    surface(m.paint,12,37,(u,t)=>port(.011+.202*u,.073+.865*t,.004+.036*u*sin(PI*t)));
    tube(m.trim,line(28,t=>port(.213,.073+.865*t,.014+.026*sin(PI*t))),.0035);
    tailpipe(k,(u,t,d)=>side(-b+.476+.079*u-.014*t,.174+.073*t,.024+d),.936);
    for(let j=0;j<3;j++) {
      const x=handle+.047+.034*j, y=.543-.062*j;
      rod(m.trim,side(x,y),side(x,y,.008),.016);
      rod(m.mesh,side(x,y,.007),side(x,y,.01),.01);
    }
    const vent=(u,t,d=0)=>side(a-.368-(.063+.032*t)*u,.111+.275*t-.031*u,.006+d);
    surface(m.inner,8,18,vent);
    surface(m.carbon,8,18,(u,t)=>vent(.5+.5*u,t,.014*(1-u)));
    for(const x of [a-.499,-b+.398]) {
      const pin=(u,t,d)=>side(x+.014*u,.325+.054*t,.003+d);
      aperture(k,pin,m.metal,m.black,.12,.49);
      rod(m.metal,pin(0,-.45,.007),pin(0,.45,.007),.004);
    }
  } else {
    const gill=(u,t,d=0)=>{
      const y=.316+.369*t+.028*u;
      const x=a-.367-.063*t-u*(.163+.213*t+.054*sin(PI*t));
      return side(x,y,.006+d);
    };
    aperture(k,(u,t,d)=>gill(.498+.498*u,.497+.489*t,d),m.trim,m.black,.074,.382);
    for(let j=0;j<5;j++) surface(m.mesh,16,5,(u,t)=>gill(.136+.694*u,.175+.154*j+.057*t,.009+.02*t));
    const fin=(u,t)=>gill(.504+.217*u+.129*t-.481*u**11,.113+.832*u-.047*t,.024+.018*sin(t*PI));
    surface(m.carbon,28,8,fin);
    tube(m.accent,line(26,u=>fin(u,0)),.008);
    join(k,m.mesh,24,u=>fin(u,1),u=>gill(.733,.089+.853*u,.008));
    tailpipe(k,(u,t,d)=>side(a-.577+.144*u,.168+.061*t-.011*u,.021+d),.651);
    const fuel=(u,t,d)=>side(-b+.404+.061*u,.657+.061*t,.004+d);
    aperture(k,fuel,m.trim,m.inner,.112,1);
    aperture(k,(u,t,d)=>fuel(.74*u,.74*t,.009+d),m.metal,m.mesh,.127,1);
  }
}
