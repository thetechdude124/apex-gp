import {abs,cos,mix,PI,sides,sin} from '../surfaces.js';
import {ease,join,line} from './skin.js';
import {mclarenMark} from './markings.js';

function wing(k,h) {
  const {m,surface,tube,plate,rod}=k;
  // Inverted cambered section, rolled leading radius and kicked trailing
  // edge. u runs from nose to trailing edge, t is signed span.
  const foil=(u,t,side=1)=>{
    const chord=.372-.036*t*t;
    const thickness=.051*Math.sqrt(u)*(1-u)**1.5+.003;
    return [-1.899-.045*t*t-chord*u,1.146+.064*u*u-.026*sin(PI*u)+.019*t*t+side*thickness,t*.996];
  };
  for(const s of sides) {
    surface(m.carbon,42,60,(u,v)=>foil(u*u,2*v-1,s),s<0);
    join(k,m.mesh,56,t=>foil(s>0?1:0,t*2-1),t=>foil(s>0?1:0,t*2-1,-1));
    // Twin cantilevers hook over the leading edge. The underside of the
    // wing is uninterrupted all the way across the diffuser.
    for(const x of [-1.777,-1.526]) {
      const [a,b,z]=h.deck(x,s*.424);
      plate(m.carbon,[[a+.042,b-.014],[a-.027,b-.016],[-1.903,1.215],[-1.894,1.23],[-1.862,1.227]],z,.023,.004);
      const foot=(u,v)=>h.deck(x+.057*(u*2-1),s*(.398+.052*v),.005);
      surface(m.carbon,9,5,foot);
      if(!k.low) for(const q of [.083,.917]) {
        const p=foot(q,.5);
        rod(m.metal,p,[p[0],p[1]+.006,p[2]],.006);
      }
    }
    const y=foil(.314,.426)[1];
    plate(m.carbon,[[-1.859,1.185],[-1.899,1.204],[-1.93,1.207],[-2.014,y+.003],[-2.082,y+.009],
      [-2.088,y+.058],[-1.933,1.245],[-1.885,1.245],[-1.861,1.228]],s*.424,.022,.005);
    plate(m.mesh,[[-2.07,1.199],[-1.967,1.203],[-1.941,1.138],[-2.089,1.141]],s*.423,.029,.003);
    for(const x of [-1.981,-2.049]) rod(m.metal,[x,1.184,s*.397],[x,1.184,s*.447],.009);
    const end=(u,v,d=0)=>{
      const x=-2.304+.416*u+.031*(1-v)**7*(1-2*u)-.023*u*v**8;
      const bottom=1.008+.041*(1-u)**4+.052*u**6;
      const y=mix(bottom,1.263-.069*u-.011*u**6,v);
      return [x,y,s*(.993+.007*sin(PI*u)+d)];
    };
    surface(m.carbon,26,18,end);
    surface(m.accent,26,18,(u,v)=>end(u,v,.013));
    for(const t of [0,1]) {
      join(k,m.carbon,24,u=>end(u,t),u=>end(u,t,.013));
      join(k,m.carbon,18,u=>end(t,u),u=>end(t,u,.013));
    }
    if(!k.low) for(const u of [.12,.86]) rod(m.inner,end(u,.729,.013),end(u,.729,.017),.006);
  }
  surface(m.carbon,58,3,(u,t)=>{
    const [x,y,z]=foil(1,u*2-1);
    return [x,y+.015*t,z];
  });
  mclarenMark(k,(u,v)=>{
    const [x,y,z]=foil(.877-.528*v,1.65*(u-.5));
    return [x,y+.004,z];
  });
}

// Floor ramps meet a series of full depth fences. Keep the large empty
// volume between the upswept floor and the underside of the bumper.
function diffuser(k,{b}) {
  const {m,surface,box,rod}=k;
  box(m.inner,[.249,.079,0],[3.36,.036,1.165]);
  box(m.black,[.16,.082,0],[1.889,.034,1.946]);
  if(!k.low) for(const s of sides) {
    for(const x of [-.58,.84]) {
      rod(m.carbon,[x,.064,s*.704],[x,.059,s*.704],.069);
      rod(m.metal,[x,.059,s*.704],[x,.057,s*.704],.046);
      rod(m.inner,[x,.057,s*.704],[x,.056,s*.704],.028);
    }
    for(let i=0;i<8;i++) {
      const x=-.717+.251*i;
      rod(m.metal,[x,.065,s*.905],[x,.061,s*.905],.009);
    }
  }
  const ramp=(u,z,d=0)=>{
    const outer=ease((abs(z)-.579)/.272);
    return [mix(-1.147-.414*outer,-2.114+.179*outer,u),
      .072+.043*outer+(.214-.046*outer-.027*ease((abs(z)-.38)/.25))*u**1.89+d,z];
  };
  for(const d of [0,.017]) surface(m.pan,36,64,(u,v)=>ramp(u,(2*v-1)*.933,d));
  join(k,m.mesh,60,u=>ramp(1,(2*u-1)*.933),u=>ramp(1,(2*u-1)*.933,.017));
  for(const z of [-.93,-.744,-.549,-.278,0,.278,.549,.744,.93]) {
    const fin=(u,v,d=0)=>{
      const [x,y]=ramp(.171+.829*u,z);
      return [x+.029*(1-v)*(1-u),mix(.047+.022*u**4,y+.008,v),z*(.858+.142*u)+d];
    };
    for(const d of [-.006,.006]) surface(m.pan,24,6,(u,v)=>fin(u,v,d));
    join(k,m.mesh,15,t=>fin(1,t,-.006),t=>fin(1,t,.006));
    join(k,m.mesh,18,t=>fin(t,0,-.006),t=>fin(t,0,.006));
  }
  for(const s of sides) {
    // Blank off the wheel housings without sealing the central tunnels.
    box(m.black,[-b-.393,.346,s*.784],[.037,.555,.398]);
  }
}

function exhaust(k,s) {
  const {m,surface}=k;
  const pipe=(u,t,r)=>{
    const a=PI*2*u;
    return [-1.748-.273*t+.014*cos(a),.694-.064*t+r*cos(a),s*(.426+r*sin(a))];
  };
  surface(m.mesh,56,14,(u,v)=>pipe(u,v,.071));
  surface(m.chrome,56,5,(u,v)=>pipe(u,1,.071-.006*v));
  surface(m.inner,56,7,(u,v)=>pipe(u,v,.065));
  surface(m.black,54,2,(u,v)=>pipe(u,.715,.065*v));
  for(const t of [.848,.958]) surface(m.metal,54,4,(u,v)=>pipe(u,t+.017*v,.072));
}

export function evoRear(k,spec,h) {
  const {m,surface,tube,rod,box}=k, {deck,tail,sweep,exit}=h;
  const lip=(z,t=0)=>{
    const [x,y]=deck(tail,z);
    return [x-.01*sin(PI*t),y-.043*t,z];
  };
  surface(m.paint,116,8,(u,t)=>lip(1.004*sin(PI*(u-.5)),t),true);
  // Deep continuous aperture below the lip, with two cutouts for the
  // high exhausts in the sill of the opening.
  const sill=z=>.576+.018*z*z-.052*Math.exp(-(((abs(z)-.426)/.083)**4))+.087*ease((abs(z)-.713)/.105);
  const bridge=(z,t,d=0)=>{
    const y=mix(exit(z),sill(z),t);
    return [sweep(tail,abs(z)/1.004)+.056+.036*(1-t)**2-.029*sin(PI*t)-d,y,z];
  };
  surface(m.paint,144,14,(u,t)=>bridge((2*u-1)*.847,t));
  const grill=(z,t,d=0)=>{
    const [x,y]=lip(z,1);
    return [x+.153-d,mix(sill(z)-.02,y+.011,t),z];
  };
  surface(m.inner,116,9,(u,t)=>grill((2*u-1)*.835,t));
  for(const t of [0,1]) join(k,m.carbon,110,u=>grill((2*u-1)*.831,t),
    u=>t?lip((2*u-1)*.831,1):bridge((2*u-1)*.831,1),7);
  if(!k.low) {
    for(let j=-43;j<=43;j++) {
      const z=j*.018;
      rod(m.mesh,grill(z,0,.004),grill(z,1,.004),.002,.002,5);
    }
    for(let j=1;j<11;j++) tube(m.mesh,line(73,u=>grill((2*u-1)*.794,.09*j,.006)),.002);
  }
  const lower=(z,t)=>[-1.783-.123*t+.081*z*z,mix(.301+.019*z*z,exit(z),t),z];
  surface(m.black,94,12,(u,t)=>lower((u*2-1)*.845,t));
  join(k,m.carbon,96,u=>bridge((2*u-1)*.846,0),u=>lower((2*u-1)*.846,1),8);
  tube(m.mesh,line(56,u=>bridge((2*u-1)*.819,0)),.007);
  const shelf=z=>[-2.114+.179*ease((abs(z)-.579)/.272),.302-.028*ease((abs(z)-.38)/.25),z];
  join(k,m.pan,76,u=>lower((2*u-1)*.766,0),u=>shelf((2*u-1)*.766),9);
  for(const s of sides) {
    // A tie rod and a rounded edge on each diffuser shoulder.
    rod(m.mesh,[-1.837,.447,s*.502],[-2.043,.294,s*.619],.009);
    tube(m.carbon,line(32,u=>shelf(s*.782*u)),.008);
  }
  box(m.inner,[-1.932,.399,0],[.065,.174,.091]);
  box(m.garnet,[-1.967,.399,0],[.011,.141,.062]);
  if(!k.low) for(let j=-3;j<=3;j++) for(let i=-1;i<=1;i++)
    rod(m.red,[-1.978,.4+j*.017,i*.017],[-1.986,.4+j*.017,i*.017],.006,.006,8);
  for(const s of sides) {
    const outer=(u,t,d=0)=>{
      const z=mix(.822+.041*sin(PI*t),1.004,u);
      const y=mix(.25+.022*(1-u),lip(z,1)[1],t);
      const inset=.047*ease(u/.19)*ease((.915-u)/.195)*ease((.71-t)/.135);
      return [sweep(tail,z/1.004)+.039*(1-t)*(1-u)+inset-d,y,s*(z-.009*u*(1-t)**2)];
    };
    surface(m.black,24,19,outer);
    // Run each outlet vane into its own recess. A straight rectangular
    // plane would slice through the painted bridge at the inner end.
    for(const row of [.095,.289,.483]) {
      const vane=(u,v,side=0)=>{
        const t=row+.024*u+.048*v+side;
        return outer(.027+.854*u,t,.006+.056*v*sin(PI*u));
      };
      for(const side of [0,.013]) surface(m.carbon,18,6,(u,v)=>vane(u,v,side));
      join(k,m.mesh,18,u=>vane(u,1),u=>vane(u,1,.013));
    }
    join(k,m.carbon,23,t=>outer(0,t),t=>bridge(s*.846,t),6);
    surface(m.paint,23,9,(u,t)=>outer(u,1-.102*(1-u)*t,.004));
    surface(m.paint,9,21,(u,t)=>outer(.906+.094*u,t,.003));
    // Long LED arc curving up into the shoulder, directly under the
    // painted lip. Dark surround, red reflector, luminous core and cover.
    const lens=(u,t,d=0)=>{
      const z=.454+.479*u;
      const [x,y]=lip(z,1);
      const w=.042*sin(PI*u)**.63+.005;
      return [x-.006-.019*sin(PI*u)-d,y-.022-.016*sin(PI*u)+.008*u+w*t,z*s];
    };
    surface(m.lens,53,12,(u,t)=>lens(u,t*2-1),s<0);
    surface(m.garnet,51,9,(u,t)=>lens(u,(t-.5)*1.04,.006));
    surface(m.red,52,6,(u,t)=>lens(u,(t-.5)*.442+.04,.009));
    tube(m.red,line(41,u=>lens(u,.116,.01)),.004);
    if(!k.low) {
      surface(m.cover,48,9,(u,t)=>lens(u,1.19*(t-.5),.013+.005*sin(PI*t)));
      for(let i=1;i<23;i++) rod(m.garnet,lens(i/23,-.134,.009),lens(i/23,.251,.009),.0012);
    }
    exhaust(k,s);
  }
  box(m.black,[-1.886,.679,0],[.123,.133,.66]);
  mclarenMark(k,(u,t)=>[-1.951,.64+.082*t,(u-.5)*.441]);
  diffuser(k,spec);
  wing(k,h);
}
