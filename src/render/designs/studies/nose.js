import { abs,cos,mix,PI,sides,sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { lampCase } from '../optics.js';
import { stripes } from './markings.js';
import { splitter } from './floor.js';
import { join,line } from './skin.js';

// Curved projection glass and an aluminium reflector, seen through a
// common smoke lens. The two Vanguard optics are staggered diagonally.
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
    const z=.689+.133*u*(1-.04*t)+.027*t;
    const x=shell.nose-.185-.146*t-.046*u-.026*u*t-.008*t*t;
    const [px,y]=shell.deck(x,z);
    return [px+.002+.655*d,y+.003+.765*d,s*(z+d*.111)];
  };
  if(s>0) spec.lampAt=at(0,0,.034);
  const ring=lampCase(k,at,.562);
  const arc=(mat,start,end,rad,radius,d=.017)=>tube(mat,line(38,u=>ring(mix(start,end,u),rad,d)),radius);
  // The dark mask extends below the smaller projector. Only the
  // running-light blades follow the outside of the clear cover.
  surface(m.mesh,23,8,(u,t)=>at(-.88+.894*u,-.676+.914*t-.078*u,.013));
  lens(k,at,-.365,-.322,.409,.412,false);
  lens(k,at,.339,.172,.359,.452,false);
  if(!k.low) for(const [x,y] of [[-.365,-.322],[.339,.172]]) {
    // Fresnel highlights at the lip of each projected beam.
    for(let j=0;j<3;j++) surface(m.chrome,15,3,(u,t)=>{
      const a=.524*PI*u+.221*PI, r=.18+.018*j+.012*t;
      return at(x+r*cos(a),y+r*sin(a),.034);
    });
  }
  arc(m.chrome,.023,.271,.85,.0035);
  arc(m.metal,.596,.841,.844,.002);
  arc(m.light,.041,.355,.869,.0052);
  arc(m.light,.68,.812,.843,.003);
  if(!k.low) for(let j=0;j<6;j++) {
    surface(m.metal,5,3,(u,t)=>at(.161+.078*j+.047*u,-.513+.146*t+.023*j,.017));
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
    surface(m.carbon,152,8,(u,t)=>at(across(u),f,-depth*t));
    tube(m.carbon,line(144,u=>at(across(u),f,.003)),rsr?.006:.008);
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
  for(const y of rsr?[.781]:[.273,.828]) {
    const blade=(u,t)=>at((rsr?.88:.952)*across(u),y-.045*t,-.084+.062*t);
    surface(m.carbon,56,7,blade);
    tube(m.mesh,line(55,u=>blade(u,1)),.007);
  }
  if(!rsr) return;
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
  const cut=rsr?.457:.379;
  const corner=nose-(rsr?.165:.106);
  const tuck=rsr?.036:.053;
  tube(m.inner,line(43,t=>deck(mix(corner,roof[0]+.016,t),
    s*mix(cut,.739,t**1.64),.002)),.0021);
  tube(m.inner,line(26,u=>deck(corner+tuck*(1-u*u),s*cut*u,.002)),.0021);
  const latch=(u,t,d)=>deck(corner-(rsr?.085:.13)+.029*t+.011*u,
    s*((rsr?.374:.425)+.054*u-.006*t),d+.004);
  aperture(k,latch,m.mesh,m.inner,.082,.681);
  rod(m.metal,latch(-.542,0,.007),latch(.542,0,.007),.0028);
  rod(rsr?m.enamel:m.red,latch(-.514,0,.009),latch(0,0,.009),.003);

  if(rsr) {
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
    return;
  }
  const duct=(u,t,d=0)=>{
    const w=.277;
    const z=.279+w*u-.078*t;
    const x=1.608-.643*t+.073*u-.062*u*u;
    return deck(x,z*s,.004+d);
  };
  aperture(k,(u,t,d)=>duct(.5+.489*u,.5+.486*t,d),m.trim,m.black,.046,.347);
  const scoop=(u,t)=>duct(.024+.944*u,.054+.364*t,.012+.023*(1-t)*sin(PI*u)**.541);
  surface(m.paint,28,9,scoop);
  join(k,m.carbon,28,u=>scoop(u,0),u=>duct(.024+.944*u,.054));
  const vane=(u,t)=>duct(.071+.851*u,.456+.449*.55*t,.007+.029*t);
  surface(m.carbon,28,7,vane);
  tube(m.mesh,line(23,u=>vane(u,1)),.003);
  for(let j=0;j<6;j++) {
    const slot=(u,t,d)=>deck(spec.a-.271+.064*j+.046*t,s*(.858+(u-.5)*.123),.004+d);
    const rim=u=>slot(u,0,.022*sin(PI*u)**.53);
    surface(m.black,18,4,(u,t)=>slot(u,t,0));
    surface(m.carbon,18,6,(u,t)=>slot(u,t,.022*sin(PI*u)**.53*(1-t)));
    join(k,m.mesh,18,rim,u=>slot(u,0,0));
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
      const vent=(u,t,d=0)=>front(s*(.829+.068*u*(1+.093*t)-.043*t),.267+.124*t,.007+d);
      aperture(k,vent,m.trim,m.black,.081,.477);
      for(let j=0;j<4;j++) surface(m.carbon,15,5,(u,t)=>vent(1.549*u-.775,.649-.399*j-.066*t,.008+.026*t));
      const duct=(u,t,d)=>deck(.903+.062*t,.176*s+(.056+.021*t)*s*u,d+.004);
      aperture(k,duct,m.carbon,m.inner,.105,.611);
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
