import { cos, mix, PI, sides, sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { line, blend, join } from '../studies/skin.js';
import { amgMark, star } from './identity.js';

function lights(k,{back,deck,tail},s) {
  const {m,surface,tube}=k;
  const lamp=(u,v,d=0)=>{
    const t=u;
    const z=.364+.608*t+.014*v;
    const lo=.588+.019*t+.035*t**4;
    return back(z*s,lo+(.092+.014*sin(PI*u)-.02*t)*v,.006+d+.009*sin(PI*v));
  };
  aperture(k,(u,v,d)=>lamp(.5+.498*u,.5+.497*v,d),m.inner,m.garnet,.054,.489);
  const blade=(u,t)=>lamp(.066+.812*u,.774+.093*t-.165*sin(PI*u)+.066*u,.016);
  surface(m.red,47,3,blade);
  tube(m.red,line(29,t=>lamp(.069+.641*t,.321-.049*sin(PI*t),.014)),.0044);
  if(k.distant) return;
  for(let i=0;i<24;i++) {
    const u=.096+.026*i;
    surface(m.garnet,3,5,(a,v)=>lamp(u+.016*a+.018*v,.298+.309*v,.017));
    surface(m.red,2,5,(a,v)=>lamp(u+.006*a+.018*v,.31+.206*v,.018));
  }
  surface(m.mesh,7,5,(u,v)=>lamp(.744+.061*u+.028*v,.234+.416*v,.017));
  surface(m.cover,43,10,(u,v)=>lamp(.5+(u-.5)*(.856-.173*(2*v-1)**6),.092+.796*v,.022));
  tube(m.inner,line(19,t=>back(s*(.36+.113*t),.662+.136*t,.004)),.0021);
  tube(m.inner,line(24,t=>deck(tail+.335*t,s*(.473+.153*t),.003)),.0021);
  // A narrow NACA duct beside the rear glass.
  const scoop=(u,v,d=0)=>deck(-1.858+.329*u,s*(.752+.058*(1-u)*v+.021*u),.005+d);
  surface(m.trim,18,9,(u,v)=>scoop(u,2*v-1));
  surface(m.inner,4,12,(u,v)=>scoop(u*.22,2*v-1,.003));
  tube(m.paint,line(13,v=>scoop(.011,2*v-1,.009)),.006);
  const lock=(u,v,d=0)=>back(s*(.254+.054*u),.684+.031*v,.006+d);
  aperture(k,lock,m.inner,m.black,.08,.679);
  k.rod(m.enamel,lock(-.375,0,.009),lock(.282,.154,.012),.005);
}

function diffuser(k,{tail,back,exit,flank}) {
  const {m,surface,box,plate,rod,tube}=k;
  const tray=(u,t,d=0)=>[-1.668-.567*t+.083*u*u,.067+.166*t**1.7+.035*u**6+d,u*(.746+.126*t)];
  for(const h of [0,-.015]) surface(m.carbon,46,17,(u,t)=>tray(2*u-1,t,h));
  join(k,m.mesh,50,u=>tray(2*u-1,1),u=>tray(2*u-1,1,-.015));
  const rim=(u,v)=>{
    const z=.996*u;
    const p=back(z,exit(z),.003);
    return blend(p,[p[0]-.02,exit(z)-.041,p[2]],v);
  };
  surface(m.carbon,92,6,(u,v)=>rim(2*u-1,v));
  surface(m.inner,72,9,(u,v)=>{
    const z=u*2-1, p=rim(z,1);
    return blend(p,tray(z,.91),v);
  });
  // Close the bottom of each tunnel up to the rear wheel tub.
  surface(m.carbon,50,8,(u,t)=>blend(tray(2*u-1,t),[-1.667,.076,(2*u-1)*.72],1-t));
  box(m.inner,[-1.694,.23,0],[.079,.322,1.448]);
  for(const s of sides) {
    const duct=(u,t)=>{
      const p=back(s*mix(.644,.98,u),exit(mix(.644,.98,u))-.028,.004);
      return blend(tray(s*(.73+.27*u),1),p,t);
    };
    surface(m.carbon,25,8,duct);
    const fender=(u,v,d=.007)=>{
      const p=flank(mix(tail,-1.646,u),mix(.079,.455,v),s,d);
      return [p[0]-.081*(1-u)*(1-v),p[1],p[2]];
    };
    surface(m.paint,22,11,fender);
    join(k,m.carbon,20,t=>fender(0,t),t=>tray(s,.5+t*.5),4);
    join(k,m.carbon,20,t=>fender(t,0),t=>tray(s,1-t),5);
    const port=(u,v,d=0)=>back(s*(.876+.095*u+.007*v),.28+.131*v,.017+d);
    surface(m.black,20,13,(u,v)=>port(u*2-1,v*2-1));
    join(k,m.carbon,19,u=>port(1,2*u-1,.005),u=>fender(0,.897*u),6);
    if(!k.distant) {
      for(let i=0;i<3;i++) join(k,m.mesh,13,u=>port(-.73+i*.432,2*u-1),u=>port(-.701+i*.432,2*u-1,.014));
      tube(m.carbon,line(26,u=>duct(u,.09)),.014);
      surface(m.trim,22,3,(u,v)=>fender(u,.096+.107*v).map((n,i)=>i===2?n+.003*s:n));
    }
    for(const z of [.129,.382,.587,.746]) {
      const x=-2.226+.096*z*z;
      plate(m.carbon,[[x,.236+.021*z],[x+.019,.069],[x+.115,.051],[-1.646,.056],
        [-1.711,.072],[-1.978,.148]],z*s,.012,.002);
    }
  }
  if(k.distant) return;
  for(const s of sides) {
    const duct=(u,v,d=0)=>[-2.211+.089*u*u-d,.262+.067*v-.012*u*u,s*(.168+.399*u)];
    surface(m.black,24,6,duct);
    for(const v of [0,1]) tube(m.carbon,line(22,u=>duct(u,v,.003)),.007);
    if(!k.low) for(let i=1;i<18;i++) rod(m.mesh,duct(i/18,0,.003),duct(i/18,1,.003),.0016,.0016,5);
  }
  box(m.black,[-2.214,.283,0],[.054,.116,.103]);
  // The centre rain lamp operates independently of the brake strips.
  m.rain=m.garnet.clone();
  m.rain.emissive.set(0xff0801);
  m.rain.emissiveIntensity=0;
  k.own.add(m.rain);
  for(let j=0;j<3;j++) box(m.rain,[-2.243,.258+.023*j,0],[.007,.015,.079]);
  tube(m.enamel,[[-2.157,.344,.471],[-2.246,.342,.47],[-2.25,.298,.469],[-2.217,.304,.451]],.007);
}

function wing(k,{foil,tail}) {
  const {surface,m,plate,rod,tube}=k, {height,span,pitch,chord,overhang}=foil;
  const x=tail-overhang;
  const section=(u,v,d=0)=>{
    const t=.5-.5*cos(PI*v);
    const camber=.025*sin(PI*t);
    const thickness=.021*Math.sqrt(Math.max(0,t))*(1-t)*2.46+.0016;
    return [x+chord*(1-t)+.021*u*u,height+pitch*t-camber+u*u*.009+d*thickness,u*span];
  };
  for(const s of sides) {
    surface(m.carbon,52,26,(u,t)=>section(2*u-1,t,s));
    const z=span*s;
    plate(m.paint,[[x+.019,1.224],[x+.341,1.21],[x+.356,1.048],[x+.034,1.006],
      [x,1.019],[x,1.204]],z,.011,.003);
    plate(m.carbon,[[-2.179,.837],[-2.076,.83],[-1.871,.85],[-2.018,1.049],
      [-2.063,1.128],[-2.17,1.129],[-2.199,1.074],[-2.093,.919]],.412*s,.024,.003,
      [[-2.086,.874],[-2.078,.896],[-2.021,.981],[-2.006,.98],[-1.946,.891],[-1.953,.878]]);
    k.box(m.carbon,[-2.035,.829,.412*s],[.325,.023,.067],.054);
    if(k.distant) continue;
    plate(m.carbon,[[-2.243,1.188],[-2.101,1.198],[-1.953,1.129],
      [-1.975,1.096],[-2.163,1.129]],s*.412,.021,.002);
    for(const [a,b] of [[-2.138,1.111],[-2.154,1.082],[-2.136,1.053],[-2.113,.849]]) {
      rod(m.metal,[a,b,.421*s],[a,b,.432*s],.008,.008,8);
    }
    amgMark(k,(u,v)=>[x+.046+.261*(s>0?u:1-u),1.102+.039*v+.008*u,z+s*.01],k.colors[1]);
  }
  for(const t of [0,1]) join(k,m.carbon,52,u=>section(2*u-1,t,1),u=>section(2*u-1,t,-1));
  const end=u=>section(u*2-1,1,1);
  join(k,m.carbon,42,end,u=>end(u).map((p,i)=>i===1?p+.012:p));
  if(!k.distant) {
    tube(m.mesh,line(36,end),.0025);
    amgMark(k,(u,t)=>section((u-.5)*1.438,.719-.439*t,1.25));
  }
}

export function amgRear(k,spec,shell) {
  for(const s of sides) lights(k,shell,s);
  diffuser(k,shell);
  wing(k,shell);
  const {back,flank,tail}=shell, {m,surface}=k;
  const stop=(u,v,d=0)=>back(.203*u,.767+.016*v,.004+d);
  surface(m.garnet,24,3,(u,v)=>stop(2*u-1,2*v-1));
  surface(m.red,24,2,(u,v)=>stop(1.84*u-.92,v-.5,.003));
  if(k.distant) return;
  star(k,(u,v,d)=>back(u,.674+v,.008+d),.053,false);
  const stripe=(u,v)=>back(u*.97,.516+.057*v+.023*u**4,.004);
  surface(m.trim,90,5,(u,v)=>stripe(2*u-1,v));
  for(const s of sides) {
    // Wrap both strokes around the quarter into the rear wheel opening.
    const wrap=(u,v)=>flank(mix(tail,-1.762,u),.539+.057*v-.022*u,s,.006);
    join(k,m.trim,6,v=>stripe(s,v),v=>wrap(0,v),5);
    surface(m.trim,28,5,wrap);
    surface(m.trim,19,4,(u,v)=>flank(mix(tail,-1.817,u),.507+.013*v-.027*u,s,.005));
  }
  amgMark(k,(u,v)=>back((u-.5)*.284,.529+.036*v,.009));
}
