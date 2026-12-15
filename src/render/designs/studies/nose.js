import { abs,cos,mix,PI,sides,sin,signedPow } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { projector } from '../optics.js';
import { stripes } from './markings.js';
import { splitter } from './floor.js';
import { join,line } from './skin.js';

// Curved projection glass and an aluminium reflector behind the RSR lens.
function lens(k,at,x,y,rx,ry,brightness) {
  const {m,surface}=k;
  const point=(u,r,d)=>at(x+rx*r*cos(2*PI*u),y+ry*r*sin(2*PI*u),d);
  const ring=(mat,a,b,c,d)=>surface(mat,32,3,(u,t)=>point(u,mix(a,b,t),mix(c,d,t)));
  ring(m.black,1.12,.99,.01,.017);
  ring(m.metal,.99,.937,.017,.02);
  ring(m.chrome,.937,.848,.02,.016);
  if(!k.low) {
    surface(m.metal,64,4,(u,t)=>point(u,.85-.234*t,.016+.003*sin(PI*32*u)));
    surface(m.lens,36,8,(u,t)=>point(u,t*.845,(brightness?.028:.033)-(brightness?.012:.017)*t*t));
    if(!brightness) for(let j=0;j<5;j++) {
      const z=y+ry*(j-2)*.197;
      surface(m.mesh,13,2,(u,t)=>at(x+rx*(u-.5)*1.003,z+t*ry*.061,.033));
    }
    surface(m.chrome,22,3,(u,t)=>point(.078+.291*u,.787+.046*t,.026));
  }
  if(brightness) {
    // Keep the four light guides behind the curved cover even at their
    // outer edge. A clear iris separates the guide from the emitter.
    ring(m.chrome,.713,.572,.023,.026);
    ring(m.light,.572,.367,.026,.029);
    ring(m.light,.227,0,.029,.03);
  } else ring(m.metal,.221,.11,.033,.034);
}

// Keep the four LED optics circular and aimed forwards. Projecting the
// individual reflectors onto the hood used to stretch and bury them.
function rsrLamps(k,spec,{lamp},s) {
  const {m,surface,tube}=k;
  const at=(u,v,d=0)=>{
    const [x,y,z]=lamp.point(u,v,d);
    return [x,y,z*s];
  };
  if(s>0) spec.lampAt=at(0,0,.042);
  const rim=(u,r,d=0)=>at(r*cos(u*2*PI),r*sin(u*2*PI),d);
  const band=(mat,from,to,a,b)=>surface(mat,88,4,(u,t)=>rim(u,mix(from,to,t),mix(a,b,t)));
  // The outer seal uses the same ellipse as the moulded fender seat.
  band(m.inner,1.044,1.018,-.003,.004);
  band(m.rubber,1.018,.992,.004,.008);
  band(m.carbon,.992,.946,.008,.009);
  band(m.chrome,.946,.929,.009,.008);
  band(m.black,.929,.869,.008,-.005);
  band(m.lens,.869,0,-.005,-.012);
  if(!k.low) {
    for(const side of sides) {
      surface(m.mesh,9,20,(u,t)=>at(side*(.145+.186*u),1.55*t-.775,.002+.004*sin(PI*u)));
      for(let i=-3;i<=3;i++) {
        surface(m.metal,12,2,(u,t)=>at(side*(.329+.501*u),i*.061+.013*t,.004+.002*t));
      }
    }
    lens(k,at,0,.166,.308,.239,false);
    lens(k,at,0,-.316,.228,.149,false);
  }
  // Four separate projectors inside the common polycarbonate cover.
  // The light guides stay bright even on the simplified race model.
  for(const a of sides) for(const b of sides) {
    const x=a*.471,y=b*.41;
    const optic=(u,v,d)=>at(u,v,d-.003);
    lens(k,optic,x,y,.196,.181,true);
    surface(m.light,12,5,(u,t)=>at(x+.199*(u-.5),y+.091*(t-.5),.029));
    if(k.low) continue;
    for(let j=-2;j<=2;j++) surface(m.chrome,2,3,(u,t)=>
      at(x+.032*(j+.45*u),b*(.127+.069*t),.014));
    surface(m.chrome,24,3,(u,t)=>{
      const theta=PI*(.117+.773*u);
      return at(x+(.141+.011*t)*cos(theta),y+(.12+.011*t)*sin(theta),.025);
    });
  }
  if(!k.low) {
    for(const [a,b] of [[.056,.439],[.573,.934]])
      tube(m.chrome,line(38,u=>rim(mix(a,b,u),.875,.01)),.0019);
    surface(m.cover,88,20,(u,t)=>rim(u,.957*t,.01+.039*(1-t*t)));
    for(let j=0;j<16;j++) {
      const a=.701+j*.0065;
      surface(m.metal,2,4,(u,t)=>rim(a+.003*u,.773+.066*t,.012));
    }
  }
}

function lamps(k,spec,shell,s) {
  if(shell.rsr) return rsrLamps(k,spec,shell,s);
  const {m,tube,surface}=k;
  const at=(u,t,d=0)=>{
    const [station,z]=shell.lamp.station(u,t);
    const [x]=shell.deck(station,z);
    return [x+.18*d,.609+.098*t-.013*u+.876*d,s*(z+.051*d)];
  };
  const rim=(u,r,d=0)=>at(r*signedPow(cos(u*2*PI),.621),r*signedPow(sin(u*2*PI),.621),d);
  const band=(mat,a,b,d,e)=>surface(mat,84,5,(u,t)=>rim(u,mix(a,b,t),mix(d,e,t)));
  band(m.black,1.043,.963,.004,.006);
  band(m.mesh,.965,.902,.007,-.003);
  band(m.inner,.904,.79,-.003,-.046);
  band(m.lens,.794,0,-.044,-.05);
  if(!k.low) surface(m.cover,84,18,(u,t)=>rim(u,t,.006+.024*(1-t*t)));
  // Each iris sits in a well, aimed forward independently of the rake
  // of the polycarbonate. Roll the bright outer guide into the mask.
  for(const [u,t,r] of [[-.166,-.186,.047],[.172,.293,.04]]) {
    const [x,y,z]=at(u,t,-.027);
    const optic=(a,b,d=0)=>[x-.029*b+.82*d,y+r*.78*b+.45*d,z+s*r*a];
    projector(k,optic,0,0,1,1);
    if(s>0 && t<0) spec.lampAt=optic(0,0,.034);
    if(!k.low) {
      const bowl=(u,f)=>optic(cos(u*PI*2),sin(u*PI*2),f);
      join(k,m.lens,44,u=>bowl(u,.009),u=>bowl(u,-.047));
      for(let i=0;i<3;i++) surface(m.chrome,15,2,(u,t)=>{
        const q=PI*(.122+.748*u),f=.46+.074*i+.023*t;
        return optic(f*cos(q),f*sin(q),.03);
      });
    }
  }
  tube(m.chrome,line(40,t=>rim(.041+.316*t,.889,.001)),.0024);
  tube(m.mesh,line(38,t=>rim(.56+.346*t,.87,-.006)),.003);
  if(!k.low) for(let i=0;i<6;i++) {
    surface(m.mesh,6,3,(u,t)=>at(.31+.059*i+.046*u,-.492+.31*t+.029*i,-.021));
  }
}

// The grille is an opening with a return, two internal vanes and a fine
// radiator behind it. The painted lip ends at the same curve as the return.
function radiator(k,{mouth,chin,front,opening,rsr}) {
  const {m,tube,surface}=k;
  const at=(f,t,d=0)=>{
    const z=opening*f;
    return front(z,mix(chin(z),mouth(z),t),d);
  };
  const across=u=>sin(PI*(u-.5));
  const depth=rsr?.137:.108;
  surface(m.black,133,16,(u,t)=>at(across(u),t,-depth));
  for(const f of [0,1]) {
    surface(rsr?m.carbon:m.accent,152,8,(u,t)=>at(across(u),f,-depth*t));
    tube(rsr?m.carbon:m.accent,line(144,u=>at(across(u),f,.002)),rsr?.006:.007);
    if(!rsr) surface(m.accent,146,4,(u,t)=>{
      const p=at(across(u),f,.003);
      return [p[0],p[1]+(f?1:-1)*t*.012,p[2]*(1+.009*t)];
    });
  }
  if(!k.low) {
    k.graphic((g,w,h)=>{
      g.fillStyle='#101114';g.fillRect(0,0,w,h);
      g.fillStyle='#434447';
      for(let x=0;x<w;x+=4) g.fillRect(x,0,1,h);
      g.fillStyle='#27292f';
      for(let y=0;y<h;y+=6) g.fillRect(0,y,w,1);
    },(u,t)=>at(across(u),t,-depth+.005),4.14,96,12);
  }
  if(!rsr) {
    for(const s of sides) {
      const spar=(u,t,d=0)=>at(s*(.775-.124*t+.043*u),t,-.022-d+.006*sin(PI*u));
      surface(m.accent,7,23,spar);
      for(const u of [0,1]) surface(m.accent,6,23,(a,t)=>spar(u,t,.082*a));
    }
    // Two long vanes and the slim, flush laser light in the upper one.
    for(const top of [0,1]) {
      const edge=(u,t,d=0)=>{
        const f=2*u-1;
        return front(f*(top?.501:.542), (top?.361:.192)+.009*f*f+.014*t,d-.029);
      };
      for(const t of [0,1]) surface(m.carbon,56,8,(u,v)=>edge(u,t,-.078*v));
      surface(m.mesh,56,5,(u,t)=>edge(u,t,.008*sin(PI*t)));
      if(top) surface(m.metal,53,4,(u,t)=>edge(.043+.914*u,.213+.614*t,.009));
    }
    return;
  }
  for(const y of [.781]) {
    const blade=(u,t)=>at((rsr?.88:.952)*across(u),y-.045*t,-.084+.062*t);
    surface(m.carbon,56,7,blade);
    tube(m.mesh,line(55,u=>blade(u,1)),.007);
  }
  // The shell turns inwards at the chin. The side cooling feeds flank
  // a tri-part radiator, with visible rolled edges on the carbon spars.
  for(const s of sides) {
    const bridge=(u,t,d=0)=>at(s*(.514+.076*u+.067*t),t,d+.002);
    surface(m.paint,9,27,(u,t)=>bridge(u,t,.013*sin(PI*u)));
    surface(m.accent,4,24,(u,t)=>bridge(.102+.22*u,t,.003+.013*sin(PI*(.102+.22*u))));
    for(const f of [0,1]) surface(m.inner,4,18,(u,t)=>bridge(f,t,-depth*u));
    const cheek=(u,t,d=0)=>at(s*(.922-.036*t+.074*u),t,d);
    surface(m.carbon,8,21,(u,t)=>cheek(u,t,.004*sin(PI*u)));
    surface(m.carbon,9,19,(u,t)=>cheek(0,t,-u*depth));
    for(const edge of [.216,.436,.852]) {
      const post=(u,t)=>at(s*(edge+.023*t+.027*(u-.5)),t,-.017+.005*sin(u*PI));
      surface(m.carbon,7,17,post);
      tube(m.mesh,line(21,t=>post(1,t)),.004);
    }
    const duct=(u,t,d=0)=>at(s*(.739+.104*u),.475+.372*t,-.032+d);
    aperture(k,duct,m.carbon,m.inner,.13,.474);
    aperture(k,(u,t,d)=>duct(.63*u,.642*t,.007+d),m.mesh,m.black,.11,.981);
    // Polished bellmouth on the recessed circular brake feed.
    surface(m.carbon,36,7,(u,t)=>{
      const r=.586+.071*sin(PI*t);
      return duct(r*cos(2*PI*u),r*sin(2*PI*u),.012+.023*t);
    });
    tube(m.metal,line(34,u=>duct(.586*cos(2*PI*u),.586*sin(2*PI*u),.033)),.002);
    tube(m.inner,line(59,u=>front(s*.999*u,.351-.042*u*u,.002)),.00155);
    // Corner lamp behind a smoked cover, in the curved bumper return.
    const slit=(u,t,d=0)=>front(s*(.843+.108*u-.005*t),.272+.024*t-.006*u,.005+d);
    aperture(k,slit,m.carbon,m.black,.118,.45);
    surface(m.lens,28,6,(u,t)=>slit(1.64*u-.82,t-.5,.01));
    surface(m.light,29,3,(u,t)=>slit(1.491*u-.759,.216*t+.137,.014));
    if(!k.low) {
      for(let j=0;j<9;j++) surface(m.chrome,3,3,(u,t)=>slit(-.717+.166*j+.087*u,-.411+.369*t,.015));
      surface(m.cover,24,6,(u,t)=>slit(1.64*u-.82,1.26*t-.63,.017));
    }
  }
}


// Bonnet catches, shoulder seams and swept heat extractors. The painted
// ramps and their vertical returns terminate at the same curved throat.
function hood(k,spec,{rsr,nose,roof,deck},s) {
  const {m,surface,tube,rod}=k;
  if(!rsr) {
    const latch=(x,z)=>(u,t,d=0)=>deck(x+.062*t,s*(z+.029*u+.006*t),.005+d*.54);
    for(const [x,z] of [[2.035,.505],[.941,.487]]) {
      const pin=latch(x,z);
      aperture(k,pin,m.mesh,m.inner,.131,.73);
      rod(m.metal,pin(0,.39,.009),pin(0,.39,.011),.01);
      rod(m.black,pin(0,.39,.011),pin(0,-.362,.011),.004);
    }
    tube(m.inner,line(42,t=>deck(nose-.18-.009*t*t,s*.61*t,.002)),.0017);
    tube(m.inner,line(53,t=>deck(.707+1.154*t,s*(.731-.086*t),.002)),.0016);
    // Each radiator exit steps down into a second, deeper throat.
    const duct=(u,t,d=0)=>{
      const z=.331+.285*u+.017*(1-t)**4;
      const x=1.764-.694*t-.092*(1-u)**3+.035*u*u;
      return deck(x,s*z,.007+d);
    };
    aperture(k,(u,t,d)=>duct(.5+.5*u,.5+.5*t,d*.27),m.inner,m.black,.034,.314);
    for(const f of [0,1]) {
      const ramp=(u,t,d=0)=>{
        const v=f?.583+.361*t:.064+.515*t;
        const [x,y,z]=duct(.04+.92*u,v);
        const crown=deck(x,.308)[1];
        return [x,Math.max(y+.003,crown-.082+.071*(1-t))+.004*sin(PI*u)+d,z];
      };
      surface(m.carbon,26,14,ramp);
      for(const j of [0,1]) join(k,m.inner,19,t=>ramp(j,t),t=>duct(j,f?.57+.399*t:.057+.532*t));
      join(k,m.mesh,25,u=>ramp(u,0),u=>duct(.04+.92*u,f?.581:.064));
    }
    const inlet=(u,t,d=0)=>deck(1.069+.128*t,s*(.212+u*(.046-.032*t)),d*.26+.005);
    aperture(k,inlet,m.trim,m.inner,.055,.427);
    surface(m.carbon,14,7,(u,t)=>inlet(1.82*u-.91,-.865+.395*t,.032*(1-t)));
    for(let j=0;j<5;j++) {
      const slot=(u,t,d=0)=>deck(spec.a-.187+.071*j+.061*t-.038*u,s*(.833+.149*u),.005+d);
      const rib=(u,t)=>slot(u,t,(.007+.019*sin(PI*u)**.58)*(1-t*t));
      surface(m.black,17,5,slot);
      surface(m.carbon,17,7,rib);
      join(k,m.inner,17,u=>rib(u,0),u=>slot(u,0));
      tube(m.mesh,line(16,u=>rib(u,0)),.002);
    }
    return;
  }
  const cut=.457;
  const corner=nose-.165;
  const tuck=.036;
  tube(m.inner,line(43,t=>deck(mix(corner,roof[0]+.016,t),
    s*mix(cut,.739,t**1.64),.002)),.0021);
  tube(m.inner,line(26,u=>deck(corner+tuck*(1-u*u),s*cut*u,.002)),.0021);
  const latch=(u,t,d)=>deck(corner-.085+.029*t+.011*u,
    s*(.374+.054*u-.006*t),d+.004);
  aperture(k,latch,m.mesh,m.inner,.082,.681);
  rod(m.metal,latch(-.542,0,.007),latch(.542,0,.007),.0028);
  rod(m.enamel,latch(-.514,0,.009),latch(0,0,.009),.003);

  // Two deep radiator exits with radiused leading corners and three
  // overlapping vanes. The throat remains visible between the vanes.
  const vent=(u,t,d=.003)=>deck(1.834-.102*u*u-.66*t,s*(.148+.349*u),d);
  const at=(u,t,d)=>vent(.5+.492*u,.535+.443*t,d+.004);
  aperture(k,at,m.carbon,m.black,.044,.316);
  surface(m.paint,36,12,(u,t)=>vent(.046+.908*u,.108+.278*t,.011));
  for(let j=0;j<3;j++) {
    const blade=(u,t)=>{
      const a=.055+.89*u, b=.383+j*.183+.143*t;
      const height=.016+(.054-.01*j)*t*sin(PI*u)**.6;
      return vent(a,b,height);
    };
    surface(m.carbon,34,7,blade);
    tube(m.mesh,line(32,u=>blade(u,1)),.004);
    for(const f of sides) join(k,m.inner,8,t=>blade(.5+.5*f,t),
      t=>vent(.5+.445*f,.383+j*.183+.143*t,.004));
  }
  // Wheelhouse pressure relief. The long ends follow the arch crown.
  const gill=(u,t,d=.004)=>{
    const z=.778+.167*u-.024*t, x=spec.a+.193-.439*t-.069*u;
    return deck(x,s*z,d);
  };
  aperture(k,(u,t,d)=>gill(.5+.5*u,.5+.5*t,d+.003),m.paint,m.inner,.069,.379);
  for(let j=0;j<6;j++) {
    const slat=(u,t)=>gill(.064+.872*u,.081+.14*j+.112*t,.008+.021*t*sin(PI*u)**.6);
    surface(m.carbon,19,4,slat);
    if(!k.low) tube(m.mesh,line(18,u=>slat(u,1)),.0019);
  }
}

export function noseDetails(k,spec,shell) {
  const {rsr,nose,deck,front,flank}=shell, {m,surface,rod,tube}=k;
  radiator(k,shell);
  splitter(k,spec,shell);
  for(const s of sides) {
    lamps(k,spec,shell,s);
    hood(k,spec,shell,s);
    if(!rsr) {
      const vent=(u,t,d=0)=>front(s*(.844+.071*u-.044*t),.251+.12*t,.005+d);
      aperture(k,vent,m.trim,m.black,.068,.611);
      aperture(k,(u,t,d)=>vent(.847*u,.852*t,.007+d*.24),m.inner,m.black,.088,.6);
      const fastener=(u,t,d)=>deck(1.76+.031*t,s*(.929+.033*u),.004+d*.4);
      aperture(k,fastener,m.inner,m.mesh,.114,.42);
    } else {
      const lock=(u,t,d)=>flank(nose-.241+.021*u-.023*t,.307+.047*t,s,.005+d);
      aperture(k,lock,m.metal,m.black,.119,.543);
      rod(m.mesh,lock(0,-.563,.009),lock(0,.518,.009),.005);
      tube(m.inner,line(38,u=>flank(mix(spec.a+.359,nose,u),.368-.059*u**1.38,s,.002)),.00165);
    }
  }
  if(rsr) {
    const lip=(z,t)=>{
      const u=z/.435;
      return deck(nose-.123-.042*t-.045*u*u,z,.004+.017*t*(1-u**6));
    };
    surface(m.paint,56,6,(u,t)=>lip(.87*(u-.5),t));
    stripes(k,spec,(z,t)=>{
      const [x,y]=lip(z,t);return [x,y+.002,z];
    },6);
    join(k,m.inner,48,u=>lip(.87*(u-.5),1),
      u=>deck(nose-.177-.046*(2*u-1)**2,.87*(u-.5),.003));
    const scoop=(u,t,d)=>deck(nose-.336+.073*t,(.039-.014*t)*u,.005+d);
    aperture(k,scoop,m.trim,m.black,.118,.456);
    const slot=(u,t,d)=>front(-.338+.065*u,.342+.01*t,.006+d);
    aperture(k,slot,m.mesh,m.inner,.113,.331);
    const [x,y,z]=slot(0,0,.017);
    rod(m.metal,[x-.068,y,z],[x+.009,y,z],.009);
    tube(m.enamel,line(19,u=>[x+.015+.021*cos(2*PI*u*19/20),y-.024+.026*sin(2*PI*u*19/20),z]),.004,true);
  }
}
