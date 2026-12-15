import { mix, PI, sin, sides } from '../surfaces.js';
import { aperture, cabin } from '../cabin.js';
import { line, panels, join } from '../studies/skin.js';
import { mirrors, tailpipe } from '../studies/body.js';
import { amgShell } from './skin.js';
import { amgMark } from './identity.js';
import { amgFront } from './front.js';
import { amgRear } from './rear.js';

function side(k,spec,{flank},s) {
  const {surface,m,tube,rod}=k, {a,b}=spec;
  const door=(x,y,d=.004)=>flank(x,y,s,d);
  const sill=(u,t,d=0)=>{
    const x=mix(-b+.389,a-.365,u);
    return [x,.064+.032*t+d,s*mix(.634,1.006-.035*sin(PI*u),t)];
  };
  surface(m.carbon,41,5,sill);
  join(k,m.carbon,41,u=>sill(u,1),u=>sill(u,1,-.033));
  join(k,m.carbon,41,u=>sill(u,1),u=>door(sill(u,1)[0],.107));
  join(k,m.paint,41,u=>door(sill(u,1)[0],.104),u=>door(sill(u,1)[0],.169,.017));
  for(const u of [0,1]) join(k,m.carbon,8,v=>sill(u,v),v=>sill(u,v,-.025));
  // The trailing edge of the fender rolls back over the duct.
  const gill=(u,t,d=0)=>{
    const lip=.816+.099*t-.027*t**7;
    return door(lip-(.102+.05*t)*u,.461+.178*t+.013*u,d+.006);
  };
  surface(m.black,13,16,gill);
  join(k,m.carbon,18,t=>gill(.07,t,.016),t=>gill(.38,t,.003));
  join(k,m.paint,18,t=>gill(.07,t,.016),t=>gill(-.088,t,-.006));
  if(!k.low) for(let i=0;i<6;i++)
    tube(m.mesh,line(9,u=>gill(.38+.561*u,.138+.135*i,.004)),.0018);
  const outlet=(u,t,d=0)=>door(-.737+.223*u-.061*t,.096+.132*t-.044*u*t,d+.016);
  surface(m.black,19,12,outlet);
  surface(m.carbon,8,12,(u,t)=>outlet(.779+.225*u,t,.044*(1-u)*sin(PI*t)));
  if(!k.clay) {
    // The side graphic follows the concave door rather than a flat decal.
    const stroke=(mat,x0,x1,y0,y1,slant=0,d=.014)=>surface(mat,52,7,(u,v)=>{
      const x=mix(x0,x1,u)-slant*v;
      return door(x,mix(y0,y1,v)+.021*x,d);
    });
    stroke(m.trim,-.899,-.18,.527,.607,-.055);
    stroke(m.trim,.59,.785,.612,.629,-.061);
    stroke(m.trim,-.91,.807,.464,.488,-.012);
    stroke(m.trim,-.359,.766,.401,.424,-.012);
    for(const [x,w] of [[-.107,.014],[-.018,.019],[.121,.025],[.356,.032]]) {
      stroke(m.trim,x,x+w,.485,.624,-.089);
      stroke(m.trim,x+.049,x+.087+w,.615,.627);
    }
    surface(m.trim,46,7,(u,v)=>{
      const x=mix(-.688,.432-.034*(1-v)**3,u);
      return door(x,.379+.023*x-(1-v)*.112*(1-(1-u)**2),.014);
    });
    stroke(m.accent,-.557,.451,.37,.381);
    stroke(m.trim,-.88,.978,.131,.154);
    amgMark(k,(u,v)=>door(.551+.257*(s>0?u:1-u),.664+.038*v,.011),k.colors[1]);
  }
  if(k.distant) return;
  const seam=[[-.761,.783],[-.746,.659],[-.714,.471],[-.656,.325],[-.575,.281],
    [-.419,.269],[.284,.26],[.39,.291],[.415,.467],[.46,.679],[.478,.78]];
  tube(m.inner,seam.flatMap(([x,y],i)=>{
    const next=seam[i+1];
    return next?line(8,u=>door(mix(x,next[0],u),mix(y,next[1],u),.022)).slice(0,-1):[door(x,y)];
  }),.0022,false,85);
  const handle=(u,v,d=0)=>door(-.564+.096*u,.684+.032*v,.006+d);
  aperture(k,handle,m.paint,m.inner,.172,.812);
  surface(m.paint,17,6,(u,v)=>handle(1.968*u-.984,.742*v-.231,.014+.019*sin(PI*u)*sin(PI*v)));
  const exhaust=(u,v,d)=>door(-.184+.076*u,.178+.061*v,.021+d);
  tailpipe(k,exhaust,.81);
  for(let j=0;j<6;j++) {
    const vent=(u,t,d=0)=>door(.014+.084*j+.044*u+.053*t,.092+.094*t,.029+d);
    surface(m.inner,6,7,vent);
    surface(m.metal,4,8,(u,t)=>vent(u*.445,t,.012*u));
    rod(m.mesh,vent(.14,.081,.012),vent(.14,.93,.012),.003);
  }
  tube(m.mesh,line(29,u=>sill(u,1)),.003);
}

function bonnet(k,spec,{deck}) {
  if(k.clay) return;
  for(const s of sides) {
    const paint=(mat,w0,w1)=>k.surface(mat,10,78,(u,v)=>{
      const x=.484+1.713*v-.077*v**9*u**3;
      return deck(x,s*(mix(w0,w1,u)*(.879+.229*(1-v))),.003);
    });
    paint(k.m.trim,.369,.588);
    paint(k.m.accent,.315,.354);
    if(!k.low) {
      const mesh=(u,v,d=0)=>deck(.736+.068*v,s*(.377+.183*u),.006+d);
      k.surface(k.m.black,14,4,mesh);
      for(let i=0;i<14;i++) k.surface(k.m.mesh,1,4,(u,v)=>mesh((i+.18*u)/14,v,.004));
    }
  }
}

export function buildAMG(k,spec) {
  const {m,rod,tube}=k;
  const shell=amgShell(spec);
  spec.track=1.002;
  spec.radius=.34;
  spec.rearRadius=.3525;
  m.enamel=m.rubber.clone();
  m.enamel.color.set(0xe81b12);
  k.own.add(m.enamel);
  m.carbon.color.set(0x363a41);
  m.carbon.roughness=.395;
  m.mesh.color.set(0x464d57);
  m.glass.opacity=.72;
  m.glass.metalness=.48;
  if(!k.clay) {
    m.paint.roughness=.226;
    m.paint.metalness=.289;
  }
  panels(k,spec,shell);
  k.box(m.carbon,[0,.081,0],[3.48,.024,1.355]);
  k.box(m.inner,[-1.336,.644,0],[.992,.042,1.278]);
  k.box(m.inner,[.033,.415,0],[1.365,.079,1.475]);
  k.box(m.inner,[-.987,.481,0],[.051,.628,1.359]);
  cabin(k,spec,shell.roof,shell.deck);
  amgFront(k,spec,shell);
  amgRear(k,spec,shell);
  bonnet(k,spec,shell);
  for(const s of sides) {
    side(k,spec,shell,s);
    if(k.low) continue;
    const hip=[-.808,.357,.639*s], high=[-.748,1.115,.527*s];
    tube(m.mesh,[hip,high,[-.697,1.171,.413*s],[-.696,1.182,0]],.022);
    rod(m.mesh,high,[-1.586,.749,s*.527],.021);
    rod(m.mesh,high,[-.794,.354,-s*.593],.02);
    tube(m.mesh,[high,[-.244,1.128,.522*s],[-.105,1.071,.565*s],[.429,.77,.688*s]],.021);
    rod(m.mesh,hip,[.338,.741,.667*s],.022);
    rod(m.mesh,[-.742,.729,.688*s],[.356,.344,.654*s],.022);
  }
  mirrors(k,spec,shell);
  return shell;
}
