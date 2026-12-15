import { abs, cos, mix, PI, sections, sides, sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { blend, ease, join, line } from './skin.js';
import { porscheMark, stripes } from './markings.js';
import { wing } from './wing.js';
import { diffuser } from './floor.js';

function rainLight(k,at,w,h,cols,rows,lamp=k.m.red) {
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
    rod(lamp,[x-.014,a,b],[x-.017,a,b],.32*Math.min(h/rows,w/cols),undefined,8);
  }
}

// Span, top and sill of the lens. The lower edge hooks up over the
// bumper at the same station as the rear haunch rolls into the flank.
const lensSection=sections([
  [0,.719,.637],[.338,.719,.637],[.425,.717,.629],[.569,.719,.613],
  [.748,.728,.61],[.867,.726,.619],[.949,.714,.637],
  [.983,.693,.655],[1,.676,.67],
]);

function lights911(k,{back,width,tail}) {
  const {m,surface,tube}=k, w=width(tail);
  // A taut convex cover bridges the recess instead of following the
  // concave bumper. The normal rolls round the outside of each corner.
  const lens=(f,t,d=0)=>{
    const [top,bottom]=lensSection(abs(f));
    const z=f*(w-.001);
    const bulge=(.014*sin(PI*t)+d)*(1-.76*abs(f)**32);
    const a=back(z,top,bulge), b=back(z,bottom,bulge);
    return blend(a,b,t);
  };
  const outer=u=>1-(1-u)**1.52;
  const smoked=k.low ? null : m.cover.clone();
  if(smoked) {
    smoked.color.set(0x522334);
    smoked.opacity=.185;
    smoked.roughness=.124;
  }
  const ruby=m.garnet.clone();
  ruby.color.set(0x820013);
  ruby.emissive.set(0xfe0012);
  ruby.emissiveIntensity=.16;
  ruby.toneMapped=false;
  // Leave the core headroom to warm up at the race brake intensity.
  m.red.color.set(0x590009);
  m.red.emissive.set(0xe32319);
  for(const s of sides) {
    const face=(f,t,d=0)=>lens(s*f,t,d);
    const band=(mat,span,p,q,d,n=80)=>surface(mat,n,4,(u,v)=>
      face(span*outer(u),mix(p,q,v),d));
    // Recessed black surround and a smoked lip where the polycarbonate
    // returns to the metal. Reduce the centre to a single slim filament.
    surface(m.inner,100,15,(u,t)=>face(outer(u),t,.004));
    band(m.lens,.999,.048,.942,.006,96);
    band(m.garnet,.999,.074,.333,.008);
    band(ruby,.997,.109,.28,.01);
    band(m.red,.996,k.distant?.064:.128,k.distant?.4:.261,.012);
    if(k.distant) continue;
    // The pale reverse optic is set deep in a second reflector. The
    // lower blade sweeps up into the tip of the upper light guide.
    const hook=(u,t,d=0)=>{
      const q=outer(u), f=.434+.555*q;
      const y=.822-.043*sin(PI*q)-.61*q**4;
      const h=.108*ease(u*8)*(1-.9*q**8);
      return face(f,y+t*h,.011+d);
    };
    surface(m.garnet,62,7,(u,t)=>hook(u,1.39*(2*t-1)));
    surface(ruby,62,4,(u,t)=>hook(u,t-.5,.002));
    surface(m.red,62,3,(u,t)=>hook(u,.62*t-.31,.004));
    if(k.low) continue;
    const bevel=t=>line(78,u=>face(outer(u),t,.005));
    for(const t of [0,1]) tube(m.inner,bevel(t),.0027);
    const reverse=(u,t,d=0)=>face(.469+.233*u+.023*t,.462+.095*t-.02*u,.01+d);
    surface(m.mesh,25,5,(u,t)=>reverse(u,t));
    surface(m.metal,25,3,(u,t)=>reverse(u,.284+.25*t,.002));
    for(let j=0;j<15;j++) surface(m.chrome,3,3,(u,t)=>
      reverse((j+.14+.62*u)/15,.12+.647*t,.003+.003*sin(PI*u)));
    // Four slanted internal facets with narrow polished edges.
    for(let j=0;j<4;j++) {
      const facet=(u,t,d=0)=>face(.721+.048*j+.035*u+.014*t,.385+(.223-.038*j)*t,.009+d);
      surface(m.garnet,12,4,(u,t)=>facet(u,t,.003*sin(PI*u)));
      surface(m.red,4,6,(u,t)=>facet(.742+.207*u,t,.004));
    }
    surface(smoked,96,18,(u,t)=>face(.999*outer(u),.033+.919*t,.018));
    tube(m.inner,line(43,u=>back(s*mix(.659,w,1-(1-u)**2),.456-.022*u,.002)),.0016);
  }
  porscheMark(k,(u,t)=>lens((u-.5)*.498,.821-.424*t,.019),'#e2e4e8');
}

function tail911(k,spec,shell) {
  const {m,surface,tube,rod}=k, {tail,back,deck,flank}=shell;
  lights911(k,shell);
  const half=.689, vent=.402, rise=.119;
  const lip=(f,t,d=0)=>{
    const root=deck(tail+.326+.047*f*f,f*.551);
    const z=f*mix(.551,half,t);
    return [mix(root[0],tail-.061+.128*f*f,t),mix(root[1]-.007,.744+rise-.018*f*f,t)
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
  const kicker=(f,t)=>{
    const [x,y,z]=lip(f,1);
    return [x-.006*t,y+.021*(1-f**8)*t,z];
  };
  surface(m.carbon,76,5,(u,t)=>kicker(2*u-1,t));
  tube(m.carbon,line(76,u=>kicker(2*u-1,1)),.003);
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
    const slot=(u,t,d=0)=>back(s*(.834+.125*u*(1+.11*t)+.009*t),.347+.069*t-.019*u,.004+d);
    aperture(k,slot,m.paint,m.black,.112,.439);
    for(let j=0;j<3;j++) {
      const louvre=(u,t)=>slot(1.61*u-.805,.684-.491*j-.226*t,.01+.023*t);
      surface(m.carbon,22,5,louvre);
      tube(m.mesh,line(23,u=>louvre(u,1)),.0027);
    }
    // Reflector above the bumper joint and the dark lower tub return.
    const marker=(u,t,d=0)=>back(s*(.875+.082*u),.482+.009*t-.009*u,.005+d);
    aperture(k,marker,m.inner,m.garnet,.173,.526);
    surface(m.garnet,21,4,(u,t)=>marker(1.8*u-.9,.78*t-.39,.009));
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
  rainLight(k,[x-.006,y,0],.084,.044,6,3);
  // Keep the central band continuous over the short trailing face.
  stripes(k,spec,(z,t)=>{
    const [x,y]=blend(lip(z/half,1),rail(z/half),t);
    return [x-.004-.003*sin(PI*t),y,z];
  },6);
  // A machined recovery loop sits just underneath the centre bumper.
  const tow=back(0,shell.exit(0)+.009);
  rod(m.metal,[tow[0]+.076,tow[1]-.017,0],[tow[0]-.018,tow[1]-.017,0],.012);
  tube(m.enamel,line(23,u=>[tow[0]-.046+.034*cos(PI*2*u*23/24),tow[1]-.017,.032*sin(PI*2*u*23/24)]),.0045,true);
}

function vantageTail(k,spec,{back,deck,tail,width,exit,bridge}) {
  const {m,surface,tube,rod}=k, half=width(tail);
  // The ledge continues directly from the deck's last station and
  // curls over the light guide. Its overhang falls to zero at the edge.
  const ledge=(f,t)=>{
    const [x,y,z]=deck(tail,half*f);
    return [x-.047*(1-f**4)*t,y+.005*sin(PI*t)*(1-f**4),z];
  };
  const upper=f=>ledge(f,1);
  surface(m.paint,128,6,(u,t)=>ledge(sin((u-.5)*PI),t));
  const lens=(f,t,d=0)=>{
    const u=abs(f), depth=(.042-.008*u+.064*ease((u-.334)/.319))*(1-.68*u**8);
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
  // Keep the full-width filament readable at chase-camera distance.
  m.red.emissive.setRGB(.95,.012,.016);
  strip(m.red,.138,.447,.007);
  if(!k.low) strip(m.cover,.04,.931,.009);
  for(const s of sides) {
    for(const a of [.531,.755]) surface(m.red,34,3,(u,t)=>lens(s*(.544+.399*u),a+.07*t,.007));
    join(k,m.inner,12,t=>lens(s,t),t=>back(s*half,lens(s,t)[1]));
    const port=(u,t,d)=>back(s*(.91+.069*u+.007*t),.466+.157*t+.021*u,.005+d);
    aperture(k,port,m.trim,m.inner,.074,.348);
    for(let i=0;i<6;i++) surface(m.carbon,16,6,(u,t)=>port(1.744*u-.872,.727-i*.286+.136*t,.01+.028*t));
    tube(m.accent,line(18,t=>port(-.931+.268*t**6,.883-1.802*t,.029)),.007);
    tube(m.inner,line(36,u=>back(s*(.376+.481*u),.455-.032*u,.002)),.0016);
    const pin=(u,t,d)=>back(s*(.515+.031*u),.565+.034*t,.004+d);
    aperture(k,pin,m.trim,m.black,.181,.991);
    rod(m.metal,pin(0,0,0),pin(0,0,.016),.009);

  }
  const [x,y]=back(0,.351,.026);
  const lock=(u,t,d=0)=>back(.024*u,.535+.023*t,.004+d);
  aperture(k,lock,m.trim,m.black,.1,.95);
  tube(m.mesh,line(42,t=>back(.724*(t-.5),.455,.002)),.0016);
  // The central array signals a wet track independently of the brakes.
  if(!k.distant) {
    m.rain=m.garnet.clone();
    m.rain.emissive.set(0xff0801);
    m.rain.emissiveIntensity=0;
  }
  rainLight(k,[x,y,0],.058,.121,3,7,m.rain);
}

export function tailDetails(k,spec,shell) {
  if(shell.rsr) tail911(k,spec,shell);
  else vantageTail(k,spec,shell);
  diffuser(k,spec,shell);
  wing(k,spec,shell);
}
