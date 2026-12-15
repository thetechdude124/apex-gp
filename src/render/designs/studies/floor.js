import { abs, cos, mix, PI, sections, sides, sin } from '../surfaces.js';
import { blend, ease, join, line } from './skin.js';

// From the front of the wheel tub to the rear axle the sides step around
// the tyres. A continuous floor closes the centre of the chassis.
export function floor(k,{a,b,variant:v},{rsr,flank}) {
  const {m,surface,rod,tube}=k, start=-b-.382, end=a+.36;
  const pan=(u,t,h=0)=>{
    const x=mix(start,end,u);
    const arch=Math.min(abs(x+b),abs(x-a));
    const w=.579+.231*ease((arch-.346)/.058);
    return [x,.047+.014*ease((arch-.38)/.075)*t*t+h,t*w];
  };
  for(const y of [0,.06]) surface(m.carbon,116,12,(u,t)=>pan(u,2*t-1,y));
  for(const u of [0,1]) join(k,m.inner,12,t=>pan(u,2*t-1),t=>pan(u,2*t-1,.06));
  for(const s of sides) {
    join(k,m.inner,112,u=>pan(u,s),u=>pan(u,s,.06));
    tube(m.mesh,line(50,u=>[mix(start,end,u),.046,.462*s]),.003);
    for(let i=0;i<10;i++) {
      const x=mix(start+.086,end-.087,i/9);
      rod(m.mesh,[x,.05,.431*s],[x,.041,.431*s],.017);
      rod(m.metal,[x,.042,.431*s],[x,.039,.431*s],.006,.006,6);
    }
    // Raised shoulders and a swept lower fence around each rocker tunnel.
    const sill=(u,t,d=0)=>{
      const x=mix(-b+.359,a-.359,u);
      const roll=(1-u)**6+.6*u**9, scoop=sin(PI*u)**2;
      const outer=1.012+.012*roll-(rsr?.038:.048)*scoop;
      const y=.059+.016*roll;
      const h=rsr?.171+.107*(1-u)**7:.162+.034*(1-u)**4+.078*u**7+.043*scoop;
      const top=flank(x,h,s,.008);
      return [x,mix(y,h,t),s*(mix(outer,abs(top[2]),ease(t))-(rsr?.026:.043)*sin(PI*t)+d)];
    };
    surface(m.carbon,80,16,sill);
    const edge=(u,t,d=0)=>{
      const [x,y,z]=sill(u,0);
      const tip=rsr?.022*(1-u)**8:.031*(1-u)**6+.018*u**9;
      return [x,y-.021+.031*t+tip*t*t,d*s+z+s*(.013+.026*t+.009*sin(PI*t))];
    };
    surface(m.carbon,80,9,edge);
    join(k,m.carbon,80,u=>edge(u,0),u=>[edge(u,0)[0],.048,.705*s]);
    join(k,m.carbon,80,u=>edge(u,1),u=>sill(u,0));
    surface(m.accent,80,5,(u,t)=>edge(u,.293+(rsr?.404:.267)*t,.002));
    for(const u of [0,1]) {
      join(k,m.inner,10,t=>sill(u,t),t=>[sill(u,t)[0],sill(u,t)[1],s*.701]);
      join(k,m.carbon,8,t=>edge(u,t),t=>sill(u,0));
    }
    tube(m.mesh,line(57,u=>sill(u,1)),.0026);
    if(rsr) {
      // A second, rolled blade emerges just ahead of the exhaust shield,
      // sweeps down into the undercut and tucks into the front wheel tub.
      const blade=(u,t,d=0)=>{
        const q=.136+.858*u, flare=[.022,.031,.049,.039][v];
        const [x,y,z]=sill(q,.146+.619*(1-u)**3+.248*u**10);
        const fade=ease(u/.093)*ease((1-u)/.145);
        return [x+.027*t*(1-u)*fade,y+(.009*sin(PI*t)+t*t*(flare*(1-u)**4+.013*u**6))*fade+d,
          z+s*((.081+.044*(1-u))*fade*t-.002)];
      };
      for(const h of [0,-.007]) surface(m.carbon,79,8,(u,t)=>blade(u,t,h));
      join(k,m.mesh,80,u=>blade(u,1),u=>blade(u,1,-.007));
      tube(m.accent,line(80,u=>blade(u,1,-.002)),.0027);
    } else {
      const blade=(u,t)=>{
        const [x,y,z]=sill(u,.29-.165*u+.074*sin(PI*u));
        return [x,y+.029*t*(1-u),mix(z,s*(1.009-.053*u),t)];
      };
      surface(m.carbon,64,8,blade);
      tube(m.mesh,line(58,u=>blade(u,1)),.003);
    }
    if(!k.low) for(let j=0;j<8;j++) {
      const u=.053+.127*j;
      rod(m.metal,sill(u,.939,-.004),sill(u,.939,.006),.004,.004,6);
    }
  }
  // Replaceable skid pad with three countersunk fastener pairs.
  k.box(m.mesh,[(start+end)/2,.045,0],[end-start-.142,.009,.294]);
  for(const u of [.069,.47,.928])for(const s of sides) {
    const x=mix(start,end,u);
    rod(m.inner,[x,.042,.091*s],[x,.037,.091*s],.025);
    rod(m.metal,[x,.038,.091*s],[x,.036,.091*s],.012,.012,6);
  }
}

// Developed outline of the splitter, from the centre to the front wheel.
// Station, length, half beam and lower surface in the axle frame.
const bladeEdge=sections([
  [0,2.508,0,.041],[.14,2.497,.197,.041],[.295,2.451,.424,.048],
  [.367,2.439,.533,.052],[.48,2.448,.697,.039],[.602,2.404,.858,.035],
  [.72,2.304,.981,.043],[.822,2.168,1.047,.052],
  [.924,1.982,1.069,.069],[1,1.831,1.063,.078],
]);

function splitter911(k,{a},{front,nose,width}) {
  const {m,surface,tube,rod}=k;
  // Arch the blade under the brake inlets. Keep the cut edge narrow,
  // with a small round on the nose and a bevel on the pressure side.
  for(const s of sides) {
    const deck=(u,t,h=0)=>{
      const [x,z,y]=bladeEdge(u);
      const b=ease((u-.69)/.31);
      return [mix(x,a+.363,t),mix(y,.044+.034*b,t)+h*(.017+.006*t),
        s*z*(1-.028*t)];
    };
    for(const h of [0,1]) surface(h?m.carbon:m.pan,68,13,(u,t)=>deck(u,t,h));
    join(k,m.inner,64,u=>deck(u,1),u=>deck(u,1,1));
    join(k,m.carbon,7,t=>deck(1,t),t=>deck(1,t,1));
    const noseRadius=(u,t)=>{
      const [x,y,z]=deck(u,0), r=.0085*sin(PI*t), sweep=PI*.5*ease((u-.38)/.55);
      return [x+r*cos(sweep),y+.0085*(1-cos(PI*t)),z+s*r*sin(sweep)];
    };
    surface(m.carbon,84,9,noseRadius);
    // The second element rolls into the air dam. Its shadow line is
    // deeper beneath each brake duct and fades out beside the wheel.
    const step=(u,t)=>{
      const q=.84*u, [x,y,z]=deck(q,0,1);
      const [bx,by,bz]=front(s*width(nose)*sin(PI*.5*u),.088,.002);
      const ledge=.19+.215*sin(PI*u)**2+.11*u;
      const r=mix(ledge,1,t);
      return [mix(x,bx,r),mix(y+.013,by,r*r)+.004*sin(PI*t),mix(z,bz,r)];
    };
    surface(m.pan,86,9,step);
    join(k,m.inner,84,u=>step(u,0),u=>{
      const [x,y,z]=step(u,0);return [x-.012,y-.019,z];
    });
    tube(m.edge,line(84,u=>step(u,0)),.0028);
    if(!k.low) {
      const anchor=front(s*.41,.249,.009), foot=step(.293,.084);
      tie(k,anchor,foot);
      rod(m.mesh,foot,[foot[0],foot[1]+.006,foot[2]],.017,.012);
      rod(m.chrome,anchor,blend(anchor,foot,.046),.011,.008,8);
      for(const f of [.068,.179,.388,.562,.746,.855]) {
        const [x,y,z]=step(f,.16);
        rod(m.mesh,[x,y-.002,z],[x,y+.003,z],.008);
        rod(m.metal,[x,y,z],[x,y+.004,z],.004,.004,6);
      }
    }
    // Outboard end fence, swept from the top of the knife edge into
    // a raised carbon return just ahead of the tyre.
    const fence=(u,t,d=0)=>{
      const [x,y,z]=deck(.644+.356*u,0,1);
      const lift=(.005+.076*ease(u))*(1-.14*u**9);
      return [x-.073*t*sin(PI*u),y+t*lift,z+s*(d-.011*t*t+.01*sin(t*PI))];
    };
    for(const d of [0,-.008]) surface(m.carbon,38,6,(u,t)=>fence(u,t,d));
    join(k,m.mesh,38,u=>fence(u,1),u=>fence(u,1,-.008));
    join(k,m.carbon,8,t=>fence(1,t),t=>fence(1,t,-.008));
    // A tapered flash follows the leading corners only.
    if(!k.clay) surface(m.accent,44,4,(u,t)=>{
      const [x,y,z]=noseRadius(.375+.574*u,.486+(t-.5)*.384*sin(PI*u));
      return [x+.0015,y,z+.0015*s];
    });
    for(const j of [0,1]) {
      // Each dive plane starts on the bumper and twists up as the
      // airflow turns around the front wheel. Curl the tip, then
      // carry the second skin all the way back to its mounting.
      const plane=(u,t,d=0)=>{
        const v=sin(PI*u/2);
        const f=1-(.227-.027*j)*(1-v);
        const h=.127+.058*j+.017*u+.066*u*u;
        const [x,y,z]=front(s*width(nose)*f,h,.001);
        const chord=(1-.21*j)*(.018+.083*ease(u*4))*(1-.3*u**6);
        return [x+t*(chord*cos(u*1.7)-(.112-.02*j)*u**3),
          y+.014*sin(PI*t)+t*(.043*u**3-.015)+.011*t**5+d,
          z+s*chord*t*(.275+.72*sin(u*1.82))];
      };
      surface(m.carbon,43,9,plane);
      if(k.distant) continue;
      surface(m.pan,43,7,(u,t)=>plane(u,t,-.006));
      join(k,m.edge,43,u=>plane(u,1),u=>plane(u,1,-.006));
      for(const end of [0,1]) join(k,m.carbon,8,t=>plane(end,t),t=>plane(end,t,-.006));
      tube(m.inner,line(40,u=>plane(u,0)),.005);
    }
  }
}

export function splitter(k,spec,shell) {
  if(shell.rsr) return splitter911(k,spec,shell);
  const {a}=spec, {front,nose,width}=shell;
  const {m,tube,surface,rod}=k;
  const half=1.05;
  const aft=a+.357, overhang=.095;
  // The leading edge rolls over like an airfoil. Varying its chord
  // across the front makes the returns curl up beside the wheel.
  const rim=(f,u)=>{
    const q=abs(f), a=u*PI, over=overhang+.041*q**4;
    const x=nose+over-.148*q*q-.209*q**6-.156*(1-Math.sqrt(1-q**14));
    const y=.051+.007*q*q+.009*q**8+.007*q**19;
    return [x+.014*sin(a)*(1-q**7),y-.017*cos(a),f*(half+.014*sin(a)*q**7)];
  };
  const sweep=u=>sin((u-.5)*PI);
  surface(m.carbon,114,10,(u,t)=>rim(sweep(u),t));
  const skin=(f,t,upper)=>{
    const [x,y,z]=rim(f,upper);
    return [mix(x,aft,t),mix(y,.041+upper*.041,t)+upper*.008*sin(PI*t),
      z*(1-.026*t*t)];
  };
  for(const h of [0,1]) surface(m.pan,104,16,(u,t)=>skin(sweep(u),t,h));
  join(k,m.inner,60,u=>skin(2*u-1,1,0),u=>skin(2*u-1,1,1));
  tube(m.accent,line(96,u=>rim(sweep(u),.472)),.0048);
  // An inset rubber skirt ties the bumper to the splitter around the nose.
  join(k,m.carbon,100,u=>front(width(nose)*sweep(u),.087),
    u=>front(width(nose)*sweep(u),.058,.018));
  for(const s of sides) {
    join(k,m.carbon,29,u=>skin(s,u,0),u=>skin(s,u,1));
    const tip=(u,t)=>{
      const [x,y,z]=skin(s,u,1);
      return [x-.003*t,y+t*(.007+.026*sin(PI*u)+.029*u**5),
        z-s*t*(.007+.009*sin(PI*u))];
    };
    surface(m.carbon,29,6,tip);
    tube(m.mesh,line(26,u=>tip(u,1)),.003);
    // Sweep the vortex generators from the fascia into the raised tip.
    for(let i=0;i<2;i++) {
      const plane=(u,t,d=0)=>{
        const f=.924+.076*sin(.5*PI*u);
        const root=front(s*f*width(nose),.119+.121*i+.098*u*u,.002);
        const span=.009+.053*sin(PI*.88*u);
        return [root[0]+t*(.018-.084*u),root[1]+.008*sin(PI*t)-.022*t*(1-u)+d,
          root[2]+s*span*t];
      };
      for(const d of [0,-.006]) surface(m.carbon,37,6,(u,t)=>plane(u,t,d));
      join(k,m.mesh,37,u=>plane(u,1),u=>plane(u,1,-.006));
      join(k,m.carbon,6,t=>plane(1,t),t=>plane(1,t,-.006));
    }
    if(!k.low) for(let i=0;i<6;i++) {
      const [x,y,z]=skin(s*(.118+.139*i),.102,1);
      rod(m.metal,[x,y-.004,z],[x,y+.003,z],.004,.004,6);
    }
  }
}

// All ties terminate at the bumper or the tunnel, including the collars.
function tie(k,a,b) {
  const {m,rod}=k;
  rod(m.metal,a,b,.004);
  for(const [from,to] of [[a,b],[b,a]]) {
    rod(m.mesh,from,blend(from,to,.19),.009,.008,8);
    rod(m.chrome,blend(from,to,.19),blend(from,to,.255),.006,.006,6);
  }
}

function transaxle(k,{b},{tail,rsr},height) {
  const {m,box,rod,tube}=k;
  const x=tail+(rsr?.218:.339), y=height+.065;
  box(m.inner,[x+.158,.413,0],[.246,.419,1.27]);
  if(k.low) return;
  // Heat shield, finned transmission housing, crash beam and half shafts
  // remain visible through the gap between bumper and diffuser.
  box(m.mesh,[x+.036,y+.062,0],[.099,.048,1.086]);
  rod(m.mesh,[x-.024,y,0],[-b,y,0],.071,.133,12);
  box(m.inner,[x-.039,y+.011,0],[.042,.108,.183]);
  box(m.mesh,[x-.064,y+.011,0],[.013,.093,.167]);
  for(const q of sides) {
    box(m.metal,[x-.07,y+.011,q*.083],[.013,.105,.007]);
    for(const end of sides) rod(m.chrome,[x-.072,y+.011+end*.04,q*.083],
      [x-.082,y+.011+end*.04,q*.083],.005,.005,6);
    tube(m.gold,[[x-.032,y-.029,q*.106],[x-.059,y-.012,q*.118],
      [x-.073,y+.031,q*.126],[x-.072,y+.079,q*.209],[x+.042,y+.116,q*.247]],.006);
  }
  for(let j=-4;j<=4;j++) box(m.inner,[x-.071,y+.011+j*.009,0],[.009,.005,.142]);
  for(const s of sides) {
    const joint=[x-.024,y,.16*s];
    const bearing=[x+.063,.345,.567*s], hub=[x+.061,y,.053*s];
    rod(m.metal,joint,bearing,.028);
    rod(m.mesh,joint,hub,.036);
    rod(m.inner,joint,[x-.019,y,.224*s],.051,.043,14);
    for(let i=0;i<4;i++) rod(m.mesh,[x-.022,y,(.165+i*.014)*s],[x-.022,y,(.172+i*.014)*s],.052);
    tube(m.metal,[[x+.142,y,.393*s],[x-.031,y+.011,.399*s],[x-.061,y+.029,.267*s],
      [x+.056,y+.104,.277*s]],.012);
    const piv=[x-.053,y+.064,.46*s], shaft=blend(joint,bearing,.275);
    rod(m.mesh,hub,bearing,.015);
    rod(m.mesh,piv,shaft,.011);
    rod(m.metal,blend(piv,shaft,.18),blend(piv,shaft,.438),.013);
    rod(m.inner,piv,[x+.121,y+.086,.46*s],.016);
  }
}

// The trailing edge of each strake sweeps back, then cuts sharply
// forward into a rolled shoe. The flare is greater on the outer pair.
function rsrStrake(k,ramp,f) {
  const {m,surface,tube,rod}=k;
  const r=abs(f), s=Math.sign(f);
  const point=(u,t,d=0)=>{
    const [x,y,z]=ramp(f,.282+.718*u);
    const kick=ease((u-.47)/.53), curl=ease((t-.64)/.36);
    const heel=.049+.008*r*kick;
    const toe=(.017+.033*r)*t-.007*sin(PI*t);
    return [x+kick*(.006+.057*curl-.012*sin(PI*t)+.014*r*t),
      mix(y+.004,heel,t),z+s*kick*toe+d];
  };
  if(k.distant) {
    surface(m.carbon,42,11,point);
    return;
  }
  for(const sign of sides) {
    surface(m.carbon,42,16,(u,t)=>point(u,t,sign*.0065));
    // Strengthening pad at the replaceable end of the blade.
    surface(m.pan,11,12,(u,t)=>point(.878+.122*u,.062+.889*t,sign*.0076));
  }
  join(k,m.mesh,40,u=>point(u,1,-.0065),u=>point(u,1,.0065));
  const radius=(t,q)=>{
    const [x,y,z]=point(1,t,.0078*cos(PI*q));
    return [x-.008*sin(PI*q),y,z];
  };
  surface(m.edge,22,7,radius);
  const sole=(u,t)=>{
    const [x,y,z]=point(.523+.477*u,1);
    const w=.016*ease(u*4);
    return [x+.019*t*t,y-.003+.005*t*t,z+w*t];
  };
  surface(m.mesh,24,6,(u,t)=>sole(u,t*2-1));
  tube(m.carbon,line(28,u=>sole(u,s)),.0035);
  if(!k.low) {
    // Metal ferrules on the two faces of the carbon laminate.
    for(const t of [.14,.75]) for(const sign of sides)
      rod(m.metal,point(.974,t,.007*sign),point(.974,t,.01*sign),.004,.004,6);
    tube(m.metal,line(24,t=>radius(.04+.906*t,.34)),.0016);
  }
  if(r>.98 && !k.clay) surface(m.accent,26,4,(u,t)=>{
    const [x,y,z]=radius(.04+.91*u,.51+.207*(t-.5)*sin(PI*u));
    return [x-.0008,y,z];
  });
}

// The rear corner is a second, shallower channel wrapping the wheel
// housing. Fold up its outer lip to meet the lower bumper return.
function rsrCorner(k,{b},shell,ramp,cut,s,start,end) {
  const {m,surface,tube,rod}=k, {tail,flank,bottom}=shell;
  const tub=(start+b+.36)/(start-end);
  const edge=t=>ramp(s,mix(1,tub,t));
  const shoulder=(u,t,d=0)=>{
    const [x,,z]=edge(t);
    const exit=.127+.035*u**3-.022*sin(PI*u);
    return [x+(.273*u**2+.071*sin(PI*u))*(1-t),
      mix(exit,.077+.084*u,t)+.009*sin(PI*t)+d,
      mix(z,s*(.937+.017*t),u)];
  };
  for(const d of [0,.013]) surface(m.carbon,29,27,(u,t)=>shoulder(u,t,d));
  join(k,m.mesh,32,u=>shoulder(u,0),u=>shoulder(u,0,.013));
  join(k,m.pan,27,edge,t=>shoulder(0,t,.013));
  const tubEdge=u=>{
    const x=mix(-b-.36,tail,u);
    return flank(x,bottom(x),s);
  };
  join(k,m.pan,32,tubEdge,u=>shoulder(1,1-u,.013));
  join(k,m.inner,32,u=>cut(s*(.68+.32*u)),u=>shoulder(u,0,.013));
  join(k,m.black,22,u=>tubEdge(0),u=>shoulder(u,1));
  join(k,m.inner,28,u=>shoulder(0,u),u=>cut(s*.679,-.092));
  join(k,m.inner,14,u=>cut(s*.679,-.092*u),u=>shoulder(0,0));
  // Roll the outer step down into a single outboard vane.
  const blade=(u,t,d=0)=>{
    const [x,y,z]=shoulder(1-.226*u,u*.783);
    const fade=1-u*u;
    return [x+(.066*t**3-.009*t)*fade,y-.109*t*fade,
      z+s*(.021*t*t*fade+d)];
  };
  surface(m.carbon,26,8,blade);
  if(!k.distant) {
    surface(m.pan,26,8,(u,t)=>blade(u,t,-.008));
    join(k,m.edge,18,t=>blade(0,t),t=>blade(0,t,-.008));
    join(k,m.mesh,26,u=>blade(u,1),u=>blade(u,1,-.008));
  }
  if(!k.clay) tube(m.accent,line(30,u=>shoulder(u,0,.007)),.0036);
  if(k.low) return;
  const shoe=shoulder(.356,.142,.012);
  tie(k,shoe,cut(s*.62,-.022));
  for(const f of [.173,.51,.813]) {
    const [x,y,z]=shoulder(f,.066,.014);
    rod(m.metal,[x,y-.004,z],[x,y+.002,z],.005,.005,7);
  }
}

export function diffuserPlan(rsr,v) {
  if(!rsr) return {reach:.113,half:.654,height:.201,fins:8};
  return {
    reach:[.121,.093,.118,.113][v],
    half:(rsr?.661:.725)+[0,-.015,.024,0][v],
    height:(rsr?.305:.196)+[-.016,0,.013,0][v],
    fins:rsr?[4,6,6,4][v]:[6,5,8,6][v],
  };
}

export function diffuser(k,spec,shell) {
  const {m,surface,rod,tube}=k, {b,variant:v}=spec;
  const {rsr,tail,back,flank,bottom,width,exit}=shell;
  const {half,reach,height:h,fins}=diffuserPlan(rsr,v);
  const start=-b+.319, end=tail-reach;
  // The ramp rises gently under the axle then kicks up past the bumper.
  // Its throat narrows under the rear wheels. Vertical fences follow
  // the same function all the way to the replaceable trailing shoes.
  function ramp(f,u,d=0) {
    const spread=ease((u-.578)/.422);
    // The centre channel clears the transaxle. The two pairs either
    // side have individually vaulted roofs and flare past the rear tyres.
    const vault=rsr
      ? .009*sin(.5*(f+1)*(fins-1)*PI)**2-.089*f**6-.029*cos(PI*.82*f)**2
      : .011*f*f;
    const sweep=rsr ? .028*f*f+.048*f**6+.007*sin(PI*f*2.5)**2 : .034*f*f;
    return [mix(start,end,u)+sweep*spread,
      .047+(h-.047)*ease((u-.288)/.876)+vault*spread+d+(rsr?.0015*(1-spread):0),
      f*mix(.56,half,spread)];
  }
  for(const d of [0,.015]) surface(m.pan,rsr?100:32,50,(u,t)=>ramp(u*2-1,t,d));
  for(let j=0;j<fins;j++) {
    const f=2*j/(fins-1)-1;
    if(rsr) rsrStrake(k,ramp,f);
    else {
      const fin=(u,t,d=0)=>{
        const [x,y,z]=ramp(f,u);
        const curl=ease((u-.749)/.251), turn=.061+.023*abs(f);
        // Round the leading nick of each vane, then sweep the foot forward
        // and outwards so it finishes inside the rolled trailing edge.
        return [x+(turn*t**3-.009*sin(PI*t))*curl,
          mix(y+.003,.045+(.011+.012*abs(f))*curl,t),
          z+d+f*.021*t*t*curl];
      };
      if(k.distant) {
        // A double-sided sheet takes the place of both skins and their fasteners.
        surface(m.carbon,39,8,(u,t)=>fin(.266+.734*u,t));
        continue;
      }
      for(const d of [-.005,.005]) surface(m.carbon,39,16,(u,t)=>fin(.266+.734*u,t,d));
      join(k,m.mesh,24,t=>fin(1,t,-.005),t=>fin(1,t,.005));
      join(k,m.carbon,39,u=>fin(.266+.734*u,1,-.005),u=>fin(.266+.734*u,1,.005));
      tube(m.mesh,line(22,u=>fin(.53+.47*u,1)),.0055);
      tube(abs(f)===1?m.accent:m.mesh,line(22,t=>fin(1,t)),.0052);
      if(!k.low) for(const s of sides) {
        tube(m.mesh,line(18,t=>fin(.988,.09+.801*t,s*.005)),.002);
        for(const t of [.18,.68]) rod(m.metal,fin(.988,t,s*.004),fin(.988,t,s*.008),.004,.004,6);
      }
    }
    if(k.distant) continue;
    // Bonded rib on the upper surface of the tunnel, aligned with the
    // fence beneath it. Inboard fasteners sit on a raised metallic pad.
    const cap=(u,t)=>ramp(f*(1-.026*abs(f))+.019*t,.798+.196*u,
      .014+(.006+.011*sin(PI*u))*(1-t*t));
    surface(m.carbon,19,8,(u,t)=>cap(u,t*2-1));
    if(!k.low) {
      const [a,b,c]=cap(.861,0);
      rod(m.mesh,[a,b-.014,c],[a,b+.001,c],.013);
      rod(m.metal,[a,b,c],[a,b+.005,c],.007,.007,6);
    }
  }
  const rim=(f,t)=>{
    const [x,y,z]=ramp(f,1,.0075*(1-cos(PI*t)));
    return [x-.0075*sin(PI*t),y,z];
  };
  surface(m.carbon,rsr?100:60,10,(u,t)=>rim(2*u-1,t));
  if(!rsr) {
    surface(m.accent,65,5,(u,t)=>{
      const [x,y,z]=rim(2*u-1,.15+.79*t);
      return [x-.002,y+.007*t,z];
    });
  }
  if(rsr) {
    // A small gurney and stiffening rib follow the five tunnel exits.
    const lip=(f,t)=>{
      const [x,y,z]=rim(f,.91);
      return [x-.004*t,y+(.011+.021*f**4)*t,z];
    };
    surface(m.carbon,90,3,(u,t)=>lip(2*u-1,t));
    tube(m.edge,line(90,u=>lip(2*u-1,1)),.0038);
    if(!k.clay) surface(m.accent,98,4,(u,t)=>{
      const f=2*u-1, [x,y,z]=rim(f,.538+.237*(t-.5));
      return [x-.0014,y,z];
    });
    surface(m.carbon,72,4,(u,t)=>ramp(2*u-1,.954+.022*t,.015+.006*sin(PI*t)));
  }
  transaxle(k,spec,shell,h);
  // Close the stepped joint to the wheel tub. Keep the visible carbon
  // shelf apart from the rising tunnel so there are no coincident faces.
  for(const s of sides) {
    join(k,m.black,16,u=>ramp(s*u,.666,.007),u=>[mix(-b-.36,-b-.377,u),.29,s*.69*u]);
    join(k,m.carbon,22,u=>ramp(s*u,.667),u=>[-b-.36,.048,.59*s*u]);
  }
  const cut=(f,d=0)=>back(f*width(tail),exit(f*width(tail)),d);
  join(k,m.inner,128,u=>cut(sin(PI*(u-.5))),u=>cut(sin(PI*(u-.5)),-.181));
  tube(m.carbon,line(100,u=>cut(.789*(2*u-1))),rsr?.006:.003);
  for(const s of sides) {
    if(rsr) {
      rsrCorner(k,spec,shell,ramp,cut,s,start,end);
      const tip=ramp(s*.765,.962,.015);
      tie(k,tip,cut(s*.443,-.013));
      if(!k.low) {
        const [x,y,z]=tip;
        rod(m.mesh,[x,y-.005,z],[x,y+.006,z],.026,.016,10);
        rod(m.metal,[x,y+.004,z],[x,y+.009,z],.008,.008,6);
      }
      continue;
    }
    // Index both faces of the step from the very same outer ramp edge.
    // The step starts just behind the tyre and closes against its tub.
    const atTub=(start+b+.36)/(start-end);
    const edge=t=>ramp(s,mix(1,atTub,t));
    const shoulder=(u,t,d=0)=>{
      const [x,,z]=edge(t);
      return [x+(.154*u**3+.016*sin(PI*u))*(1-t),
        .084+.049*u**3-.014*t-.012*sin(PI*u)*(1-t)+d,
        mix(z,s*(.814+.065*t),u)];
    };
    for(const d of [0,.013]) surface(m.pan,25,28,(u,t)=>shoulder(u,t,d));
    join(k,m.mesh,26,u=>shoulder(u,0),u=>shoulder(u,0,.013));
    join(k,m.carbon,28,edge,t=>shoulder(0,t));
    tube(m.mesh,line(26,u=>shoulder(u,0,.009)),.003);
    // Close the rear wheelhouse and return it into the lower diffuser step.
    const corner=u=>{
      const x=mix(-b-.36,tail,u); return flank(x,bottom(x),s);
    };
    join(k,m.pan,32,corner,u=>shoulder(1,1-u));

    join(k,m.black,24,u=>corner(0),u=>shoulder(u,1));
    join(k,m.inner,24,u=>shoulder(0,u),u=>cut(s*.703,-.079));
    join(k,m.inner,12,u=>cut(s*.703,-.079*u),u=>shoulder(0,0));
    const tip=ramp(s,.976,.011);
    const mount=cut(s*.625,-.009);
    tie(k,tip,mount);
    const support=shoulder(.288,.166,.012);
    tie(k,support,cut(s*.664,-.034));
    if(!k.low) {
      const [x,y,z]=tip;
      rod(m.mesh,[x,y+.007,z-.023],[x,y+.007,z+.023],.012,.012,8);
      rod(m.metal,[x,y+.007,z-.027],[x,y+.007,z+.027],.006,.006,6);
      for(const f of [.14,.54,.81]) {
        const [a,b,c]=shoulder(f,.091,.013);
        rod(m.metal,[a,b-.003,c],[a,b+.004,c],.005);
      }
    }
    // The lime accent wraps the outside of the actual carbon cheek.
    // Both panels terminate on the same rolled edge as the vent.
    // A flat diagonal between the bumper and step would cover that edge.
    const root=shoulder(1,0,.013), lip=back(.85782*s,.3078,.034);
    const outer=u=>{
      const t=ease(u);
      return [mix(root[0],lip[0],t)-.027*sin(PI*u),mix(root[1],lip[1],u),mix(root[2],lip[2],t)];
    };
    const upper=u=>blend(cut(s*(.7+.167*u)),lip,u**6);
    surface(m.pan,30,24,(u,t)=>{
      const p=blend(shoulder(u,0,.013),upper(u),t);
      const q=blend(root,lip,t), r=outer(t);
      return p.map((x,i)=>x+u**3*(r[i]-q[i]));
    });
    join(k,m.carbon,24,outer,u=>blend(shoulder(1,0),cut(s),u),6);
    join(k,m.inner,24,upper,u=>cut(s*(.7+.3*u)),6);
    const [x,y,z]=root;
    tube(m.accent,[[x,.065,z],[x,y-.023,z],...line(24,outer)],.007);
  }
}
