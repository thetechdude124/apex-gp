import { abs, cos, mix, PI, sides, sin } from '../surfaces.js';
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
      const h=rsr?.171+.107*(1-u)**7:.146+.155*(1-u)**4+.076*u**7+.06*scoop;
      const top=flank(x,h,s,.008);
      return [x,mix(y,h,t),s*(mix(outer,abs(top[2]),ease(t))-(rsr?.026:.043)*sin(PI*t)+d)];
    };
    surface(m.carbon,80,16,sill);
    const edge=(u,t,d=0)=>{
      const [x,y,z]=sill(u,0);
      const tip=rsr?.022*(1-u)**8:.142*(1-u)**6+.056*u**9;
      return [x,y-.021+.031*t+tip*t*t,d*s+z+s*(.013+.026*t+.009*sin(PI*t))];
    };
    surface(m.carbon,80,9,edge);
    join(k,m.carbon,80,u=>edge(u,0),u=>[edge(u,0)[0],.048,.705*s]);
    join(k,m.carbon,80,u=>edge(u,1),u=>sill(u,0));
    surface(m.accent,80,5,(u,t)=>edge(u,.293+.404*t,.002));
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
        const [x,y,z]=sill(u,.789-.691*u+.133*sin(PI*u));
        return [x,y+.052*t*(1-u),mix(z,s*(1.037-.048*u),t)];
      };
      surface(m.carbon,64,8,blade);
      tube(m.accent,line(58,u=>blade(u,1)),.004);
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

export function splitter(k,{a},{rsr,front,nose,width}) {
  const {m,tube,surface,rod}=k;
  const half=rsr?1.044:1.05;
  const aft=a+.357, overhang=rsr?.122:.131;
  // The leading edge rolls over like an airfoil. Varying its chord
  // across the front makes the returns curl up beside the wheel.
  const rim=(f,u)=>{
    const q=abs(f), a=u*PI, over=overhang+.041*q**4;
    const x=nose+over-.148*q*q-.209*q**6-.156*(1-Math.sqrt(1-q**14));
    const y=.051+.007*q*q+.009*q**8+.027*q**19;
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
      return [x-.003*t,y+t*(.007+.026*sin(PI*u)+(rsr?.026:.078)*u**5),
        z-s*t*(.007+.009*sin(PI*u))];
    };
    surface(m.carbon,29,6,tip);
    tube(m.mesh,line(26,u=>tip(u,1)),.003);
    // Sweep the vortex generators from the fascia into the raised tip.
    const count=rsr?1:2;
    for(let i=0;i<count;i++) {
      const plane=(u,t)=>{
        const f=.784+.214*sin(PI*.5*u);
        const root=front(s*f*width(nose),.154+.071*i+.057*u*u,.001);
        const lip=skin(s*(.797+.2*sin(PI*.5*u)),.095+.905*u*u,1);
        const p=blend(root,lip,t);
        return [p[0]+.031*t*(1-u),root[1]+t*(.055*u**2-.014)+.009*sin(t*PI),p[2]+s*.021*t];
      };
      surface(m.carbon,42,7,plane);
      tube(i===1?m.accent:m.mesh,line(40,u=>plane(u,1)),.0038);
    }
    if(!k.low) {
      for(let i=0;i<8;i++) {
        const [x,y,z]=skin(s*(.103+.117*i),.099,1);
        rod(m.metal,[x,y-.004,z],[x,y+.003,z],.0046,.0046,6);
      }
      if(!rsr) {
        const attach=front(s*.632,.156);
        const foot=skin(s*.621,.063,1);
        rod(m.metal,attach,foot,.004);
        rod(m.inner,foot,blend(foot,attach,.171),.008);
      }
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

export function diffuserPlan(rsr,v) {
  return {
    reach:[.121,.093,.118,.113][v],
    half:(rsr?.583:.725)+[0,-.015,.024,0][v],
    height:(rsr?.262:.196)+[-.016,0,.013,0][v],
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
    return [mix(start,end,u)+.034*f*f*spread,
      .047+(h-.047)*ease((u-.288)/.876)+.011*f*f*spread+d,
      f*mix(.56,half,spread)];
  }
  for(const d of [0,.015]) surface(m.pan,32,50,(u,t)=>ramp(u*2-1,t,d));
  for(let j=0;j<fins;j++) {
    const f=2*j/(fins-1)-1;
    const fin=(u,t,d=0)=>{
      const [x,y,z]=ramp(f,u);
      const curl=ease((u-.749)/.251), turn=(rsr?.079:.061)+.023*abs(f);
      // Round the leading nick of each vane, then sweep the foot forward
      // and outwards so it finishes inside the rolled trailing edge.
      return [x+(turn*t**3-.009*sin(PI*t))*curl,
        mix(y+.003,.045+(.011+.012*abs(f))*curl,t),z+d+f*.021*t*t*curl];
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
    // Bonded rib on the upper surface of the tunnel, aligned with the
    // fence beneath it. Inboard fasteners sit on a raised metallic pad.
    const cap=(u,t)=>ramp(f*(1-.026*abs(f))+.019*t,.798+.196*u,
      .014+(.006+.011*sin(PI*u))*(1-t*t));
    surface(m.carbon,19,8,(u,t)=>cap(u,t*2-1));
    if(!k.low) {
      const [a,b,c]=cap(.861,0);
      rod(m.mesh,[a,b-.014,c],[a,b+.001,c],.013);
      rod(m.metal,[a,b,c],[a,b+.005,c],.007,.007,6);
      for(const s of sides) {
        tube(m.mesh,line(18,t=>fin(.988,.09+.801*t,s*.005)),.002);
        for(const t of [.18,.68]) rod(m.metal,fin(.988,t,s*.004),fin(.988,t,s*.008),.004,.004,6);
      }
    }
  }
  const rim=(f,t)=>{
    const [x,y,z]=ramp(f,1,.0075*(1-cos(PI*t)));
    return [x-.0075*sin(PI*t),y,z];
  };
  surface(m.carbon,60,10,(u,t)=>rim(2*u-1,t));
  tube(m.accent,line(60,u=>rim(2*u-1,.63)),.0033);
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
    // Index both faces of the step from the very same outer ramp edge.
    // The step starts just behind the tyre and closes against its tub.
    const atTub=(start+b+.36)/(start-end);
    const edge=t=>ramp(s,mix(1,atTub,t));
    const shoulder=(u,t,d=0)=>{
      const [x,,z]=edge(t);
      return [x+(.154*u**3+.016*sin(PI*u))*(1-t),
        (rsr?.123:.084)+.049*u**3-.014*t-.012*sin(PI*u)*(1-t)+d,
        mix(z,s*(.814+.065*t),u)];
    };
    for(const d of [0,.013]) surface(m.pan,25,28,(u,t)=>shoulder(u,t,d));
    join(k,m.mesh,26,u=>shoulder(u,0),u=>shoulder(u,0,.013));
    join(k,m.carbon,28,edge,t=>shoulder(0,t));
    tube(m.accent,line(26,u=>shoulder(u,0,.009)),.003);
    if(rsr) {
      // Small curved returns guide the outside channels back under
      // the rear quarters. The feet stop ahead of the main vanes.
      const returnFin=(u,t)=>{
        const [x,y,z]=shoulder(.584-.29*u,.554*u);
        return [x+.029*t*t,y-(.061+.012*t)*t*(1-u*u),z+s*.024*t*t*(1-u*u)];
      };
      surface(m.carbon,19,9,returnFin);
      tube(m.mesh,line(23,u=>returnFin(u,1)),.0047);
      tube(m.accent,line(13,t=>returnFin(0,t)),.003);
    }
    // Close the rear wheelhouse and return it into the lower diffuser step.
    const corner=u=>{
      const x=mix(-b-.36,tail,u); return flank(x,bottom(x),s);
    };
    join(k,m.pan,32,corner,u=>shoulder(1,1-u));
    join(k,m.pan,29,u=>cut(s*(.7+.3*u)),u=>shoulder(u,0,.013));

    join(k,m.black,24,u=>corner(0),u=>shoulder(u,1));
    join(k,m.inner,24,u=>shoulder(0,u),u=>cut(s*.703,-.079));
    join(k,m.inner,12,u=>cut(s*.703,-.079*u),u=>shoulder(0,0));
    const tip=ramp(s,.976,.011);
    const mount=cut(s*(rsr?.541:.625),-.009);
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
    if(!rsr) {
      // The lime accent wraps the outside of the actual carbon cheek.
      const outer=u=>blend(shoulder(1,0,.013),cut(s),u);
      tube(m.accent,[shoulder(1,0),outer(0),outer(.51),cut(s),
        ...line(15,u=>back(s*mix(width(tail),.875,1-(1-u)**2),mix(.235,.336,u),.006)).slice(1)],.005);
    }
  }
}
