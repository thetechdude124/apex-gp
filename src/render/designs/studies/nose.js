import { abs,cos,mix,PI,sides,sin } from '../surfaces.js';
import { aperture } from '../cabin.js';
import { lampCase } from '../optics.js';
import { blend,join,line } from './skin.js';

// Curved projection glass and an aluminium reflector, seen through a
// common smoke lens. The two Vantage optics are staggered diagonally.
function lens(k,at,x,y,rx,ry,brightness) {
  const {m,surface}=k;
  const point=(u,r,d)=>at(x+rx*r*cos(2*PI*u),y+ry*r*sin(2*PI*u),d);
  const ring=(mat,a,b,c,d)=>surface(mat,32,3,(u,t)=>point(u,mix(a,b,t),mix(c,d,t)));
  ring(m.black,1.12,.99,.01,.017);
  ring(m.metal,.99,.937,.017,.02);
  ring(m.chrome,.937,.848,.02,.016);
  if(!k.low) {
    surface(m.metal,64,4,(u,t)=>point(u,.85-.234*t,.016+.003*sin(PI*32*u)));
    surface(m.lens,36,8,(u,t)=>point(u,t*.845,.033-.017*t*t));
    for(let j=0;j<5;j++) {
      const z=y+ry*(j-2)*.197;
      surface(m.mesh,13,2,(u,t)=>at(x+rx*(u-.5)*1.003,z+t*ry*.061,.033));
    }
    surface(m.chrome,22,3,(u,t)=>point(.078+.291*u,.787+.046*t,.026));
  }
  if(brightness) ring(m.light,.676,0,.031,.035);
  else ring(m.metal,.221,.11,.033,.034);
}

function lamps(k,spec,{rsr,nose,deck},s) {
  const {m,tube,surface}=k, v=spec.variant;
  const at=(u,t,d=0)=>{
    const z=rsr?.679+.134*u+.012*t:.689+.133*u*(1-.04*t)+.027*t;
    const cx=nose-(rsr?.258:.185);
    const x=rsr ? cx-(.158+.008*(v===2))*t-.019*u+.009*u*t
      : cx-(v===3?.146:.18)*t-.046*u-.026*u*t-.008*t*t;
    const [px,y]=deck(x,z);
    return [px+.002+.655*d,y+.003+.765*d,s*(z+d*.111)];
  };
  if(s>0) spec.lampAt=at(0,0,.034);
  const ring=lampCase(k,at,rsr?.968:.562);
  const arc=(mat,start,end,rad,radius,d=.017)=>tube(mat,line(38,u=>ring(mix(start,end,u),rad,d)),radius);
  if(rsr) {
    // Cross-shaped central optics and four separate running lights.
    for(const q of sides) {
      surface(m.metal,12,4,(u,t)=>at(.923*(2*u-1),q*(.112+.013*t),.013));
      surface(m.mesh,4,12,(u,t)=>at(q*(.156+.254*u),(2*t-1)*.823,.012+.006*sin(PI*u)));
    }
    lens(k,at,0,.109,.284,.322,false);
    lens(k,at,0,-.341,.19,.158,false);
    for(const a of sides) for(const b of sides) {
      lens(k,at,a*.454,b*.428,v===1?.154:.139,v===1?.151:.135,true);
      if(!k.low) for(let j=-2;j<=2;j++) {
        surface(m.chrome,3,3,(u,t)=>at(a*(.341+j*.034+.017*u),b*(.161+.08*t),.02));
      }
    }
    arc(m.chrome,.047,.386,.878,.0027);
    if(v===1 || v===3) arc(m.light,.618,.882,.829,.0041);
  } else {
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
    if(v===1 || v===2) {
      arc(m.light,.058,.338,.88,.0045);
      arc(m.light,.598,.827,.836,.0031);
    } else {
      arc(m.light,.083,.312,.855,.0033);
      if(v===3) arc(m.light,.68,.812,.843,.003);
    }
    if(!k.low) for(let j=0;j<6;j++) {
      surface(m.metal,5,3,(u,t)=>at(.161+.078*j+.047*u,-.513+.146*t+.023*j,.017));
    }
  }
}

// The grille is an opening with a return, two internal vanes and a fine
// radiator behind it. The painted lip ends at the same curve as the return.
function radiator(k,{variant:v},{mouth,chin,front,opening,rsr}) {
  const {m,tube,surface}=k;
  const at=(f,t,d=0)=>{
    const z=opening*f;
    return front(z,mix(chin(z),mouth(z),t),d);
  };
  const across=u=>sin(PI*(u-.5));
  const depth=rsr?.119:.099;
  surface(m.black,133,16,(u,t)=>at(across(u),t,-depth));
  for(const f of [0,1]) {
    surface(m.carbon,152,8,(u,t)=>at(across(u),f,-depth*t));
    const rim=rsr?m.carbon:m.accent;
    tube(rim,line(144,u=>at(across(u),f,.003)),rsr?.006:.008);
  }
  if(!rsr) {
    // Widen the two shoulders of the grille towards the floor.
    for(const s of sides) {
      const post=(u,t,d=0)=>at(s*(.766-.119*t+.046*(u-.5)),t,d);
      surface(m.accent,7,25,(u,t)=>post(u,t,.003+.009*sin(PI*u)));
      for(const f of [0,1]) surface(m.trim,5,28,(u,t)=>post(f,t,-.092*u+.003));
    }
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
  for(const y of rsr?[.727]:[.273,.828]) {
    const blade=(u,t)=>at((rsr?.88:.952)*across(u),y-.045*t,-.084+.062*t);
    surface(m.carbon,56,7,blade);
    tube(m.mesh,line(55,u=>blade(u,1)),.007);
  }
  if(rsr) for(const s of sides) {
    for(const edge of [.451,.573,.85]) {
      const post=(u,t)=>at(s*(edge+.023*t+.027*(u-.5)),t,-.017+.005*sin(u*PI));
      surface(m.carbon,7,17,post);
      tube(m.mesh,line(21,t=>post(1,t)),.004);
    }
    const duct=(u,t,d=0)=>at(s*(.708+.128*u),.475+.372*t,-.032+d);
    aperture(k,duct,m.carbon,m.inner,.13,.474);
    aperture(k,(u,t,d)=>duct(.44*u,.403*t,.007+d),m.mesh,m.black,.11,.981);
    if(v===1 || v===2) surface(m.mesh,14,5,(u,t)=>at(s*(.013+.396*u),.281+.042*t,-.021+.024*t));
  }
}

function bonnet(k,{variant:v},{deck,nose,rsr,roof},s) {
  const {m,surface,tube}=k;
  const seam=u=>{
    const z=rsr?.415+.156*u-.03*sin(u*PI):.406+.325*u-.031*sin(PI*u);
    return deck(mix(nose-(rsr?.146:.111),roof[0]+.032,u),s*z,.002);
  };
  tube(m.inner,line(64,seam),.0023);
  tube(m.inner,line(36,u=>deck(nose-(rsr?.146:.111)+.035*(1-u*u),s*u*(rsr?.415:.406),.002)),.0023);
  const lock=(u,t,d=0)=>deck(nose-(rsr?.242:.155)-(rsr?.028:.043)*t,s*((rsr?.345:.48)+.04*u+.009*t),.003+d);
  aperture(k,lock,m.mesh,m.black,.093,.641);
  if(!k.low) {
    tube(m.metal,[lock(-.471,0,.01),lock(.416,0,.01)],.003);
    for(const z of [-.633,.633]) k.rod(m.metal,lock(z,0),lock(z,0,.014),.004);
  }
  // Air is exhausted up the bonnet. A rolled front edge, black throat
  // and ramp finish together at the rear of each panel.
  const outlet=(u,t,d=0)=>{
    const lo=rsr ? .091:.299, hi=rsr?.473:.616;
    const x=rsr?mix(1.682,1.151,t):mix(1.533,.924,t);
    const z=mix(lo,hi,u)*(rsr?.926+.069*t:1-.177*t);
    return deck(x-.073*u*u+.086*(1-t)*(1-u)+.04*(v===3),s*z,.004+d);
  };
  const vent=(u,t,d=0)=>outlet(.5+.482*u,.505+.48*t,d);
  aperture(k,vent,m.carbon,m.black,.041,.267);
  const blade=(u,t)=>outlet(.04+.917*u,.027+t*.405,.012+(rsr?.039:.024)*(1-t)*sin(PI*u)**.37);
  surface(m.paint,34,9,blade);
  join(k,m.carbon,34,u=>outlet(.04+.917*u,.027,.004),u=>blade(u,0));
  const n=[1,4,3,2][v];
  for(let j=0;j<n;j++) surface(m.carbon,34,5,(u,t)=>
    outlet(.069+.857*u,.481+.424*(j+.592*t)/n,.009+.024*t));
  if(!rsr) {
    const port=(u,t,d=0)=>deck(roof[0]+.324+.043*t,s*(.159+u*(.058-.021*t)),.005+d);
    aperture(k,port,m.trim,m.black,.097,.486);
    // The raised outer fender carries five individual slot exits.
    for(let j=0;j<5;j++) {
      const slot=(u,t,d=0)=>deck(1.143+.064*j+.044*t,s*(.869+.058*u),d+.005);
      surface(m.inner,13,6,(u,t)=>slot(2*u-1,t));
      surface(m.carbon,18,6,(u,t)=>slot(2*u-1,t,.029*sin(PI*u)**.51*(1-t)));
      join(k,m.mesh,18,u=>slot(2*u-1,0),u=>slot(2*u-1,0,.029*sin(PI*u)**.51));
    }
  }
}

function splitter(k,{a,variant:v,radius},{nose,rsr,front}) {
  const {m,tube,surface}=k;
  const half=[1.029,1.026,1.067,1.052][v];
  const point=(f,t,d=0)=>{
    const u=abs(f);
    const x=nose+(rsr?.122:.098)+[0,-.017,.035,.066][v]-.114*u*u-.213*u**10;
    return [mix(x,a+radius+.021,t),.032+.014*u**5+.022*u**22+d,f*(half-.016*t)];
  };
  for(const h of [0,.047]) surface(m.carbon,94,16,(u,t)=>point(2*u-1,t,h));
  const lip=(u,t)=>point(2*u-1,0,t*.047);
  surface(m.carbon,96,5,lip);
  tube(rsr?m.mesh:m.accent,line(87,u=>lip(u,.5)),rsr?.004:.006);
  for(const s of sides) {
    join(k,m.carbon,20,t=>point(s,t),t=>point(s,t,.047));
    join(k,m.carbon,28,u=>point(s*u,1),u=>point(s*u,1,.047));
    if(!rsr || v===2) {
      for(const height of [.147,.224]) {
        const plane=(u,t)=>{
          const f=.84+.16*u, root=front(s*f*.923,height+.039*u,.002);
          const tip=point(s*(.854+.143*u),.013+.953*u);
          const end=blend(root,tip,t);
          return [end[0],root[1]-.018*t+.102*u*u*t,end[2]+s*.019*t];
        };
        surface(m.carbon,37,7,plane);
        tube(m.mesh,line(36,u=>plane(u,1)),.003);
      }
    }
  }
}

export function noseDetails(k,spec,skin) {
  const {rsr,nose,deck,front}=skin, {m,surface}=k;
  radiator(k,spec,skin);
  splitter(k,spec,skin);
  for(const s of sides) {
    lamps(k,spec,skin,s);
    bonnet(k,spec,skin,s);
    if(!rsr) {
      const vent=(u,t,d=0)=>front(s*(.843+.057*u*(1+.174*t)-.036*t),.261+.114*t,.006+d);
      aperture(k,vent,m.paint,m.black,.106,.548);
      for(let j=0;j<4;j++) surface(m.inner,11,3,(u,t)=>vent(1.552*u-.776,.565-.364*j-.092*t,.009+.012*t));
    } else {
      const slot=(u,t,d=0)=>front(s*(.874+.016*u+.019*t),.288+.039*t,.004+d);
      aperture(k,slot,m.metal,m.inner,.146,.391);
    }
  }
  if(rsr) {
    const lip=(u,t)=>deck(nose-.122-.048*t-.036*u*u,.406*u,.006+.02*t*(1-u**8));
    surface(m.paint,46,6,(u,t)=>lip(2*u-1,t));
    for(const s of spec.variant===1 || spec.variant===2 ? [-1,1] : [0]) {
      surface(m.accent,8,6,(u,t)=>{
        const [x,y,z]=lip(.081*(s?s*(.647+.269*u):2*u-1)/.406,t);
        return [x,y+.002,z];
      });
    }
    join(k,m.inner,46,u=>lip(2*u-1,1),u=>deck(nose-.177-.036*(2*u-1)**2,.406*(2*u-1),.004));
    const port=(u,t,d=0)=>deck(nose-.342+.065*t,u*(.042-.013*t),.006+d);
    aperture(k,port,m.carbon,m.black,.15,.43);
  }
  const badge=(u,t,d=0)=>deck(nose-(rsr?.179:.049)+.02*t,u*(rsr?.018+.006*t:.07+.019*t),.004+d);
  aperture(k,badge,m.chrome,rsr?m.gold:m.mesh,.17,rsr?.731:.454);
}
