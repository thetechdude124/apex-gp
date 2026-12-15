import { PI, sin, cos, abs, clamp, mix, sides } from './surfaces.js';
import { foil } from './aero.js';
import { tireHalfWidth } from './wheels.js';

export function runningGear(k,spec,mono) {
  const {m,rod,oval}=k;
  const {a,b,radius:r,track}=spec;
  const senior=spec.id==='formA', detailed=senior || spec.id==='formB' && !k.low;
  // The inner face is shared with the wheel builder. Uprights overlap the
  // backing plate, and every arm starts inside the sampled chassis surface.
  for(const front of [true,false]) for(const s of sides) {
    const x=front?a:-b;
    const brake=track-2*tireHalfWidth(spec,front);
    const p=(dx,dy,inset=0)=>[x+dx,r+dy,s*(brake-inset)];
    const upper=p(-.009,.102,.039), lower=p(.017,-.102,.04);
    const link=p(-.063,.006,.036);
    rod(m.inner,p(0,0,.024),p(0,0,-.04),.167,.181,40);
    rod(m.metal,p(0,0,.038),p(0,0,.008),.044,.077,20);
    rod(m.carbon,lower,upper,.033,.028);
    rod(m.carbon,p(0,0,.023),link,.024);
    for(const joint of [upper,lower,link]) oval(m.mesh,joint,[.026,.026,.023]);
    const mount=(dx,theta)=>{
      const [px,y,z]=mono(x+dx,s*theta);
      const socket=[px,y,z-s*.009];
      oval(m.carbon,socket,[.043,.024,.025]);
      return socket;
    };
    // The wishbones, steering link and diagonal all terminate in the
    // same three upright joints, even on the short-wheelbase car.
    for (const [dx,t,joint,radius] of [
      [front ? .184:.316,.951,upper,.017],[-.397,.937,upper,.017],
      [front ? .229:.285,2.379,lower,.019],[-.421,2.32,lower,.018],
      [-.236,1.52,link,.012],[front?-.475:.469,.461,lower,.016]
    ]) {
      const root=mount(dx,t), r0=radius*(senior?1.21:1);
      const at=t=>root.map((v,i)=>mix(v,joint[i],t));
      if(detailed && joint!==link) {
        // A thin trailing edge and a fuller leading edge at the tub.
        k.surface(m.carbon,9,16,(u,v)=>{
          const [x,y,z]=at(u), ang=2*PI*v, w=r0*(1-.18*u);
          return [x+w*(1.8-.52*u*u)*cos(ang),y+w*sin(ang)*(1+.22*cos(ang)),z];
        });
      } else rod(m.carbon,root,joint,r0,r0*.8);
      if(detailed && !k.low) {
        rod(m.mesh,at(.01),at(.106),r0*1.29,r0*1.13,16);
        rod(m.metal,at(.092),at(.113),r0*1.15,r0*1.13,16);
        rod(m.mesh,at(.865),joint,r0*.95,r0*.83,16);
      }
    }
    if(!detailed) continue;
    // Steering arm, bearing caps and the rear half-shaft with CV boots.
    rod(m.mesh,lower,link,.018,.017);
    rod(m.mesh,link,upper,.017,.018);
    if(!k.low) for(const [x,y,z] of [upper,lower,link]) {
      rod(m.metal,[x,y,z],[x,y,z-s*.031],.016,.014,6);
      rod(m.inner,[x,y,z-s*.03],[x,y,z-s*.033],.008,.008,6);
    }
    if(!front) {
      rod(m.mesh,[x,r,0],p(0,0),.025);
      for(const offset of [.205,brake-.087]) {
        rod(m.rubber,[x,r,s*(offset-.05)],[x,r,s*(offset+.045)],.041,.032);
        if(!k.low) for(let i=0;i<4;i++) {
          const z=offset-.046+.021*i;
          rod(m.carbon,[x,r,s*z],[x,r,s*(z+.012)],.046-i*.002);
        }
      }
    }
  }
}

// A closed floor, with the entry ramps, throats and diffuser defined by the
// very same surface. Longitudinal strakes stay on that surface at both ends.
export function underbody(k,spec,tail) {
  const {variant:v,a,b,id}=spec;
  const {surface,m,tube}=k;
  const start=tail+.111, end=a-.456, exit=[.151,.157,.182,.134][v];
  const arch=(x,c)=>clamp((abs(x-c)-.344)/.237);
  const floor=(u,t,top=0)=>{
    const station=mix(start,end,u), f=abs(t);
    // Sweep the outboard inlet around the tyre. Use the same station
    // for both skins, end caps, flow fences and raised floor edge.
    const blend=clamp((station-end+.774)/.774);
    const sweep=id==='formA' ? .096*f*f+.222*f**6 : 0;
    const x=station-sweep*blend*blend*(3-2*blend);
    const rear=clamp((-b+.409-x)/(-b+.409-start));
    const entry=clamp((station-end+.457)/.457);
    const lane=clamp((f-.174)/.156);
    const pinch=arch(x,-b);
    const width=x < -b
      ? mix(.497, [.537,.556,.591,.512][v],clamp((-x-b-.28)/.49)**2)
      : mix(.497,(id==='formB' ? .791:.867)+[.009,.005,.022,-.021][v],pinch*pinch*(3-2*pinch));
    const lip=(x < -b ? 0 : 1)*(id==='formB' ? .017:.025)*pinch*f**14;
    const ramp=exit*rear**2*(.64+.36*lane)+.09*entry**2*lane;
    return [x,.037+ramp+lip+top*(.019+.007*f**3),t*width];
  };
  for(const bit of [0,1]) {
    surface(m.carbon,126,56,(u,t)=>floor(u,2*t-1,bit),!bit);
    surface(m.carbon,56,2,(u,t)=>floor(bit,u*2-1,t));
  }
  const unit=x=>(x-start)/(end-start);
  for(const s of sides) {
    surface(m.carbon,126,3,(u,t)=>floor(u,s,t));
    const edge=(u,q=0)=>{
      const p=floor(mix(unit(-b+.622),.973,u),s*(.967+q*.027),1);
      return [p[0],p[1]+.003+.008*q,p[2]];
    };
    tube(m.carbon,Array.from({length:40},(_,i)=>edge(i/39,1)),.011);
    surface(m.accent,40,3,(u,t)=>edge(u,t));
    if(id==='formA') {
      const deck=(x,f,d=0)=>{
        const [px,y,z]=floor(unit(x),s*f,1);
        return [px,y+d,z];
      };
      // Swept turning vanes over the entry, flush into the floor at
      // both ends. The long outer vane runs into the rolled edge.
      for(const [i,f] of [.43,.624,.792].entries()) {
        const rim=(u,t)=>{
          const x=mix(end-.576-.064*i,end-.021,u);
          const z=f+.104*u-.021*t;
          return deck(x,z,-.004+t*(.007+(.047+.012*i)*sin(PI*u)**1.4));
        };
        k.surface(m.carbon,34,4,rim);
        tube(m.mesh,Array.from({length:35},(_,j)=>rim(j/34,1)),.004);
      }
      const rail=(u,t)=>deck(mix(-b+.628,end-.37,u),
        .871+.083*t+.041*(2*u-1)**2,.016*sin(PI*u)*(1+t)-.002);
      surface(m.carbon,52,6,rail);
      tube(m.mesh,Array.from({length:53},(_,i)=>rail(i/52,1)),.005);
      if(!k.low) {
        for(let j=0;j<9;j++) {
          const x=mix(-b+.67,end-.454,j/8);
          k.rod(m.carbon,deck(x,.913,-.004),rail((x+b-.628)/(end-.37+b-.628),.5),.009);
          k.rod(m.metal,deck(x,.85,-.001),deck(x,.85,.003),.006,.006,8);
        }
        for(let j=0;j<3;j++) {
          const x=-b+.649+.082*j;
          surface(m.inner,8,3,(u,t)=>deck(x+.084*u+.022*t,.66+.19*u,.003));
        }
      }
    }
    // The top of each tunnel curls into the gearbox and meets the rear
    // impact structure. Its lower edge follows the actual diffuser exit.
    surface(m.carbon,38,20,(u,t)=>{
      const [x,y,z]=floor(unit(mix(start,-b+.253,u)),s*(.129+.742*t),1);
      return [x,y-.005+(.143+.034*sin(PI*u))*(1-t)**2,z];
    });
    // Hollow rear channels. End the fences before the wheel clearance cut.
    for(const f of (v===2?[.23,.49,.746,.986]:[.284,.647,.986])) {
      const vane=(u,t,d)=>{
        const [x,y,z]=floor(unit(mix(start,-b+.181,u)),s*f);
        return [x,mix(y+.009,.044+.017*(1-u)**4,t),z+d*s];
      };
      for(const offset of [-.005,.005]) surface(m.carbon,36,2,(u,t)=>vane(u,t,offset));
      surface(m.carbon,2,2,(u,t)=>vane(0,t,.01*u-.005));
      surface(m.carbon,36,2,(u,t)=>vane(u,1,.01*t-.005));
    }
    k.loft(m.carbon,[[-b+.112,.071,.222,.097,.282],[-.752,.056,.245,.162,.344],
      [.063,.057,.258,.21,.405],[.554,.064,.245,.207,.393],[end-.172,.113,.18,.061,.302]],s,42,22);
    // Fences connect the lower sill of the sidepods to the inlet lip.
    for(const f of [.32,.51,.692,.881]) surface(m.carbon,30,5,(u,t)=>{
      const p=floor(mix(unit(end-.695),1,u),s*(f+.061*u*u));
      return [p[0],mix(p[1]+.016,.049,t),p[2]];
    });
    surface(m.carbon,32,10,(u,t)=>{
      const x=mix(-b+.243,.804,u), z=s*(.252+.235*sin(PI*u));
      const y=.098+.145*sin(u*PI);
      return [x,mix(.052,y,t),z-.095*t*s];
    });
  }
  if(id==='formA') {
    // The skid plank sits in the flat central strip between the tunnels.
    const x0=-b+.43, plank=m.inner.clone();
    plank.color.set(0x79593e); plank.metalness=.08; plank.roughness=.81;
    k.loft(plank,[[x0,.029,.041,.111,0,.35],[x0+.082,.026,.042,.135,0,.29],
      [end-.123,.026,.042,.135,0,.29],[end-.045,.027,.042,.115,0,.34],
      [end-.007,.032,.042,.069,0,.45]],1,64,20);
    if(!k.low) for(const t of [.074,.29,.555,.812,.934]) {
      const x=mix(x0,end,t);
      k.rod(m.metal,[x,.024,0],[x,.035,0],.048,.048,32);
      k.rod(m.inner,[x,.023,0],[x,.028,0],.023,.023,28);
      for(const z of [-.096,.096]) {
        k.rod(m.metal,[x,.025,z],[x,.034,z],.013,.013,12);
        k.rod(m.inner,[x,.024,z],[x,.031,z],.006,.006,6);
      }
    }
  } else k.box(m.inner,[(end-b+.43)/2,.043,0],[end+b-.43,.023,.274]);
  k.loft(m.inner,[[end-.48,.056,.23,.214],[end-.041,.108,.232,.16],
    [end+.173,.18,.251,.082]],1,32,22);
  k.loft(m.carbon,[[start-.015,.134,.355,.116],[start+.232,.09,.382,.147],
    [-b,.058,.383,.184],[-b+.369,.048,.32,.237]],1,36,32);
}


export function noseWing(k,spec,tip,noseHeight) {
  const {m,tube,plate,label,rod}=k;
  const {id}=spec;
  // FB candidate 2 keeps its monocoque and uses the complete fourth
  // wing package, including the pylons and the swept endplates.
  const v=id==='formB' && spec.variant===1 ? 3 : spec.variant;
  const junior=id==='formB', span=junior ? .908:.978;
  const count=junior?3:4, x=tip+(junior ? .117:.081);
  // Leave room for the swept tyre, including the bevel on the endplate.
  // Pack the elements into the available chord on the shorter FB nose.
  const sweep=[.111,.127,.092,.165][v]*(junior?.395:.89);
  const length=Math.min(junior?.429:.611,x-sweep-spec.a-.426);
  const main=junior ? .427*length:.223, step=(length-main-.014)/(count-1);
  const sweepHeight=[.032,.048,.077,.031][v];
  const blades=[];
  for(let j=0;j<count;j++) {
    const blade=foil(k,(j===count-1 || (v===3 && j===0))?m.paint:m.carbon,span,t=>{
      const f=abs(t),offset=j===0?0:main+(j-1)*step;
      const rise=.04+.013*j;
      const crown=.024*f*f+sweepHeight*Math.exp(-(((f-.736)/.24)**2));
      return [x-sweep*f*f-offset,.081+crown+j*(junior ? .062:.049),
        (j?step+.009:main+.01)*(1-.062*f*f),rise*(1+.39*f**4),.021];
    });
    blades.push(blade);
    for(const s of sides) {
      if(j===0 || j===count-1) label(j?'KERBSTONE':'V O L T A',
        (u,t)=>blade(s*.555+(.5-u)*.491,.151+t*.708),j||v===3?k.contrast:'#fafafa',4.84);
      if(j===count-1) tube(m.accent,Array.from({length:26},(_,l)=>blade(s*(.14+.034*l),.986)),.004);
      if(j) for(const f of [.28,.597,.822]) {
        rod(m.metal,blades[j-1](s*f,.89),blade(s*f,.096),.005);
      }
    }
  }
  for (const s of sides) {
    const z=s*span, tipX=x-sweep;
    const up=[.317,.348,.398,.324][v];
    const profile=[
      [.014,.071],[.016,.12],[-.025,.169],[-.158,v===3 ? .19:.226],
      [-.51*length,up-.058],[-.831*length,up],[-length,up-.006],
      [-length-.018,.234],[-length+.004,.109],[-length+.058,.075],[-.216,.061],
    ].map(([px,y])=>[tipX+px,y]);
    plate(v===3?m.trim:m.paint,profile,z,.017,.008);
    tube(m.accent,profile.slice(2,7).map(([a,b])=>[a,b,z]),.006);
    tube(m.carbon,[[tipX+.006,.064,z],[tipX-.238,.058,z],[tipX-length+.019,.071,z]],.014);
    label('KERB',(u,t)=>[tipX-.587*length+(u-.5)*s*length*.476,.183+.069*(t-.5)-.054*(u-.5)*s,z+s*.018],
      v===3?'#fff':k.contrast,3.37);
    // Tie the nose down into the main plane at the actual chord height.
    const support=junior && v===1 ? .031:v===2 ? .086:.061;
    const [a,ya]=blades[0](support/span,junior ? .598:.353);
    const [b,yb]=blades[0](support/span,.938);
    plate(m.carbon,[[a,ya-.004],[b,yb-.004],[b-.029,noseHeight+.008],
      [tip-.021,noseHeight-.023],[a-.029,noseHeight-.06]],s*support,
      junior && v===1 ? .066:.028,.004);
  }
  if(junior) {
    k.loft(m.paint,[[tip-.189,.157,noseHeight+.019,.088],[tip-.109,.109,noseHeight+.009,.102],
      [tip-.04,.094,noseHeight-.031,.082],[tip-.011,.092,noseHeight-.051,.056]],1,25,30);
  }
}

export function tailWing(k,spec,tail) {
  const {m,tube,plate,rod}=k;
  const {variant:v,id}=spec;
  const jr=id==='formB', span=jr ? .558:.616, drop=[.042,.017,.032,.006][v];
  const h=(jr ? .916:.944)+[.014,0,.037,-.017][v], chord=[.334,.347,.379,.315][v];
  const rise=[.116,.077,.094,.058][v], x=tail+chord;
  const arc=t=>drop*(t*t-1);
  const main=foil(k,m.paint,span,t=>[x+.018*t*t,h-rise+arc(t),chord,rise,.041]);
  const flap=m.trim.clone();
  const trailing=tail-.057;
  const wing=foil(k,flap,span-.009,t=>[trailing+.184,h-.032+arc(t),.184,rise+.004,.025]);
  spec.flap=flap;
  spec.flapAt=[trailing,h+rise-.028-drop,0];
  const lower=foil(k,m.carbon,span-.011,t=>[tail+.305,.323+.072*t*t,.242,.081,.033]);
  for (const s of sides) {
    const end=[[trailing-.008,h+rise-.018],[x+.026,h+.01],[x+.033,h-.157],
      [tail+.256,h-.238],[tail+.233,.515],[tail+.189,.389],[tail+.061,.391],
      [tail+.064,h-.28],[trailing-.009,h-.133]];
    plate(jr?m.paint:m.carbon,end,s*span,.019,.006);
    tube(m.accent,end.slice(0,3).map(([x,y])=>[x,y,span*s]),.005);
    k.label('KERB',(u,t)=>[tail+.139+(u-.5)*s*.283,h-.077+.088*(t-.5),s*(span+.017)],
      jr?k.contrast:'#fff',3);
    const mount=jr ? .115:.074;
    const top=main(s*mount/span,.529);
    // Both supports terminate inside the upper plane, through the beam wing.
    plate(m.carbon,[[tail+.292,.27],[tail+.442,.286],[top[0]+.064,top[1]+.002],
      [top[0]-.051,top[1]+.019],[tail+.21,.536]],s*mount,jr ? .025:.029,.006);
    rod(m.carbon,lower(s*.969,.499),[tail+.132,.465,s*span],.011);
  }
  const actuator=main(0,.364);
  k.oval(m.carbon,actuator,[.102,.032,.034],-.227);
  rod(m.metal,actuator,wing(0,.486),.012);
  k.rod(m.inner,[tail+.078,.439,0],[tail+.598,.399,0],.079,.097,28);
  k.rod(m.metal,[tail+.063,.439,0],[tail+.163,.439,0],.068,.063,32);
  k.rod(m.black,[tail+.061,.439,0],[tail+.105,.439,0],.057,.057,32);
  k.box(m.inner,[tail+.105,.262,0],[.216,.152,.139]);
  k.box(m.red,[tail-.009,.262,0],[.017,.098,.078]);
}
