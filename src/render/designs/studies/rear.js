import { abs, cos, mix, PI, sides, sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { blend, ease, join, line } from './skin.js';
import { stripes } from './markings.js';
import { wing } from './wing.js';
import { diffuser } from './floor.js';

function rainLight(k,at,w,h,cols,rows) {
  const {m,box,rod}=k, [x,y,z]=at;
  box(m.inner,[x+.012,y,z],[.039,h+.018,w+.016]);
  box(m.garnet,[x-.01,y,z],[.008,h+.002,w+.002]);
  // At a distance the LED array reads as a single illuminated panel.
  if(k.distant) {
    box(m.red,[x-.016,y,z],[.003,h*.8,w*.8]);
    return;
  }
  for(let i=0;i<cols;i++) for(let j=0;j<rows;j++) {
    const a=y+h*((j+.5)/rows-.5), b=z+w*((i+.5)/cols-.5);
    rod(m.red,[x-.014,a,b],[x-.017,a,b],.32*Math.min(h/rows,w/cols),undefined,8);
  }
}

// The upper red guide turns the corner above a bank of prisms. The
// lower return dies away earlier, exposing the sweep of the quarter panel.
function lamp911(k,{back,width,tail},s) {
  const {m,surface,tube}=k, w=width(tail);
  const start=.412, height=.099;
  function lamp(u,t,d=0) {
    const top=.732-.02*u-.019*u**4;
    const inner=start+.027*sin(t*PI)-.011*t;
    const outer=w-(.022+.023*t+.058*t*t);
    const z=mix(inner,outer,1-(1-u)**1.49);
    const drop=height*(1-.22*u-.21*u**3-.34*u**7);
    return back(z*s,top-t*drop,d);
  }
  // The recess follows the rub strip under the light instead of being
  // a flat trapezoid viewed through glass.
  const skin=(mat,from,to,lo,hi,d,depth=0,n=46)=>surface(mat,n,9,(u,t)=>
    lamp(mix(from,to,u),mix(lo,hi,t),d+depth*sin(PI*t)));
  skin(m.inner,0,1,0,1,.004);
  skin(m.garnet,.012,.955,.073,.93,.006,.004);
  skin(m.black,.028,.872,.239,.75,.011,.002);
  skin(m.red,.022,.949,.108,.269,.019,.002);
  skin(m.garnet,.018,.806,.71,.963,.012,.003);
  skin(m.red,.029,.736,.801,.905,.02);
  skin(m.red,.138,.839,.297,.34,.016);
  if(!k.low) {
    skin(m.chrome,.047,.416,.467,.611,.015);
    for(let j=0;j<24;j++) {
      const a=.049+j*.0275;
      surface(j<12?m.metal:m.garnet,3,3,(u,t)=>lamp(a+.017*u+.011*t,.378+.291*t,.016+.004*sin(PI*u)));
    }
    skin(m.cover,.009,.953,.025,.966,.021,.011);
    tube(m.inner,line(32,u=>lamp(u,1,.003)),.003);
    tube(m.garnet,line(14,u=>lamp(.015,u,.012)),.004);
  }
  // The ridge continues beyond the lens to the release catch.
  tube(m.inner,line(23,u=>back(s*(w-.022*(1-u)**2),.693,.003)),.0016);
  tube(m.inner,line(43,u=>back(s*mix(.659,w,1-(1-u)**2),.456-.022*u,.002)),.0016);
}

function tail911(k,spec,shell) {
  const {m,surface,tube,rod}=k, {tail,back,deck,flank,width}=shell;
  const half=.63, vent=.402, rise=.102;
  const lip=(f,t,d=0)=>{
    const root=deck(tail+.326+.047*f*f,f*.551);
    const z=f*mix(.551,half,t);
    return [mix(root[0],tail-.061+.128*f*f,t),mix(root[1]-.007,.744+rise-.005*f*f,t)
      -.024*sin(PI*t)+d,z];
  };
  const lower=f=>deck(tail,f*.565);
  const rail=f=>{
    const [x,y,z]=lip(f,1);
    return [x+.014,y-.033-.013*f**4,z-.006*f];
  };
  const aft=(u,t)=>lip(2*u-1,t);
  surface(m.paint,74,23,aft);
  stripes(k,spec,(z,t)=>lip(z/mix(.551,half,t),t,.003),21);
  surface(m.paint,74,8,(u,t)=>{
    const f=2*u-1,[x,y,z]=blend(lip(f,1),rail(f),t);
    return [x-.003*sin(PI*t),y,z];
  });
  const throat=(f,h)=>{
    const upper=rail(f*vent/half);
    return blend(deck(tail,f*vent),[upper[0]+.017,upper[1]-.003,upper[2]],h);
  };
  surface(m.black,62,9,(u,t)=>throat(2*u-1,t));
  tube(m.inner,line(58,u=>throat(2*u-1,0)),.003);
  join(k,m.carbon,58,u=>rail((2*u-1)*vent/half),u=>throat(2*u-1,1));
  if(!k.low) for(let i=-17;i<=17;i++) {
    const f=i/18;
    const [x,y,z]=throat(f,0);
    const [a,b,c]=throat(f,1);
    rod(m.inner,[x-.002,y,z],[a-.002,b,c],.0032,.0032,5);
  }
  for(const s of sides) {
    const from=vent/half;
    const corner=(u,t)=>{
      const [x,y,z]=blend(throat(s,t),blend(lower(s),rail(s),t),u);
      const rim=deck(tail,s*mix(vent,.565,u));
      const foot=blend(throat(s,0),lower(s),u);
      return [x+(rim[0]-foot[0])*(1-t)-.011*sin(PI*u)*t,y+(rim[1]-foot[1])*(1-t),z];
    };
    surface(m.paint,26,14,corner);
    join(k,m.paint,26,u=>rail(s*mix(from,1,u)),u=>corner(u,1));
    surface(m.paint,29,12,(u,t)=>blend(deck(tail+.373*(1-u),s*(.551+.014*u)),lip(s,u),t));
    join(k,m.paint,8,u=>blend(lower(s),rail(s),u),u=>blend(deck(tail,s*.565),lip(s,1),u));
    lamp911(k,shell,s);
    // Latches and panel gaps are projected on the turned-in body.
    const latch=(u,t,d)=>flank(tail+.048+.026*u+.033*t,.626+.056*t,s,d+.004);
    aperture(k,latch,m.metal,m.inner,.106,.514);
    rod(m.chrome,latch(0,-.48,.009),latch(0,.48,.009),.005);
    tube(m.inner,line(21,u=>flank(tail+(-spec.b-.36-tail)*u,.434+.026*u,s,.002)),.0016);
    tube(m.inner,line(44,u=>deck(tail+.135+.348*u,s*(.548+.042*u),.002)),.0016);
    const lock=(u,t,d)=>deck(tail+.27+t*.069,s*(.537+.039*u+.007*t),.004+d);
    aperture(k,lock,m.metal,m.inner,.123,.765);
    rod(m.mesh,lock(0,-.56,.009),lock(0,.52,.009),.006);

    // A downward-facing cooling slit moulded into each return.
    const slot=(u,t,d=0)=>back(s*(.822+.122*u*(1+.16*t)+.009*t),.369+.041*t-.009*u,.004+d);
    aperture(k,slot,m.paint,m.black,.112,.439);
    surface(m.carbon,22,6,(u,t)=>slot(1.68*u-.84,.729-.508*t,.009+.019*(1-t)));
    // Carbon deck pockets and three rolled blades sit below the rear window.
    const pocket=(u,t,d=0)=>lip(s*(.432+.286*u),.31+.199*t,.004+d);
    aperture(k,pocket,m.trim,m.black,.061,.296);
    for(let i=0;i<3;i++) {
      const blade=(u,t)=>pocket(.86*(2*u-1),-.84+.57*i+.289*t,.006+.018*t);
      surface(m.carbon,25,5,blade);
      tube(m.mesh,line(24,u=>blade(u,1)),.0025);
    }
  }
  const [x,y]=throat(0,.501);
  rainLight(k,[x-.006,y,0],.096,.053,7,4);
  // Keep the central band continuous over the short trailing face.
  stripes(k,spec,(z,t)=>{
    const [x,y]=blend(lip(z/half,1),rail(z/half),t);
    return [x-.004-.003*sin(PI*t),y,z];
  },6);
  // A machined recovery loop sits just underneath the centre bumper.
  const tow=back(0,shell.exit(0)+.009);
  rod(m.metal,[tow[0]+.076,tow[1]-.017,0],[tow[0]-.018,tow[1]-.017,0],.012);
  tube(m.red,line(23,u=>[tow[0]-.046+.034*cos(PI*2*u*23/24),tow[1]-.017,.032*sin(PI*2*u*23/24)]),.0045,true);
}

function vanguardTail(k,spec,{back,deck,tail,width,exit,bridge}) {
  const {m,surface,tube,rod}=k, half=width(tail);
  // The ledge continues directly from the deck's last station and
  // curls over the light guide. Its overhang falls to zero at the edge.
  const ledge=(f,t)=>{
    const [x,y,z]=deck(tail,half*f);
    return [x-.084*(1-f**4)*t,y+.005*sin(PI*t)*(1-f**4),z];
  };
  const upper=f=>ledge(f,1);
  surface(m.paint,128,6,(u,t)=>ledge(sin((u-.5)*PI),t));
  const lens=(f,t,d=0)=>{
    const u=abs(f), depth=(.068-.021*u+.055*ease((u-.334)/.319))*(1-.68*u**8);
    const y=bridge(u)+.017-depth*t-.012*ease((u-.903)/.097);
    const p=upper(f), q=back(f*half,y);
    const fold=t*t*.782;
    return [mix(p[0],q[0],fold)-.004-d*(1-u**8),y,mix(p[2],q[2],fold)+f**9*d];
  };
  join(k,m.paint,114,u=>upper(sin((u-.5)*PI)),u=>lens(sin((u-.5)*PI),0));
  surface(m.inner,144,11,(u,t)=>lens(sin((u-.5)*PI),t));
  join(k,m.inner,144,u=>lens(sin((u-.5)*PI),1),u=>{
    const f=sin((u-.5)*PI);return back(half*f,lens(f,1)[1]);
  });
  const strip=(mat,lo,hi,d)=>surface(mat,136,4,(u,t)=>lens(.995*sin((u-.5)*PI),mix(lo,hi,t),d));
  strip(m.garnet,.08,.89,.003);
  strip(m.red,.184,.393,.007);
  if(!k.low) strip(m.cover,.04,.931,.009);
  for(const s of sides) {
    for(const a of [.531,.755]) surface(m.red,34,3,(u,t)=>lens(s*(.558+.409*u),a+.081*t,.007));
    join(k,m.inner,12,t=>lens(s,t),t=>back(s*half,lens(s,t)[1]));
    const port=(u,t,d)=>back(s*(.922+.056*u+.014*t),.466+.149*t+.021*u,.005+d);
    aperture(k,port,m.trim,m.inner,.074,.348);
    for(let i=0;i<6;i++) surface(m.carbon,12,4,(u,t)=>port(1.744*u-.872,.722-i*.286+.112*t,.007+.02*t));
    tube(m.accent,line(14,t=>port(-.919,.798-1.624*t,.015)),.005);
    tube(m.inner,line(36,u=>back(s*(.376+.481*u),.455-.032*u,.002)),.0016);
    const pin=(u,t,d)=>back(s*(.515+.031*u),.565+.034*t,.004+d);
    aperture(k,pin,m.trim,m.black,.181,.991);
    rod(m.metal,pin(0,0,0),pin(0,0,.016),.009);
    const hatch=(u,t,d)=>deck(tail+.261+.067*t,s*(.638+.034*u),.004+d);
    aperture(k,hatch,m.metal,m.black,.109,.641);
  }
  const insert=(u,t,d=0)=>back(u*(.343+.11*t),.353+.104*t,.006+d);
  aperture(k,insert,m.trim,m.carbon,.062,.433);
  const [x,y]=insert(0,0,.035);
  rainLight(k,[x,y,0],.058,.121,3,7);
  tube(m.accent,line(96,u=>{
    const z=1.692*(u-.5);return back(z,exit(z)+.004,.003);
  }),.004);
}

export function tailDetails(k,spec,shell) {
  if(shell.rsr) tail911(k,spec,shell);
  else vanguardTail(k,spec,shell);
  diffuser(k,spec,shell);
  wing(k,spec,shell);
}
