import {PI,cos,sin,mix,abs,sides,sections,clamp} from '../surfaces.js';
import {tireHalfWidth} from '../wheels.js';

export function gear(k,spec,mono,decal) {
  const {m,rod,surface,oval,low}=k;
  for(const front of [true,false]) for(const s of sides) {
    const x=front?spec.a:-spec.b, r=spec.radius;
    const z=spec.track-2*tireHalfWidth(spec,front);
    const hub=(dx,dy,d=0)=>[x+dx,r+dy,s*(z+d)];
    const upper=hub(-.022,.106,-.043), lower=hub(.015,-.097,-.039);
    rod(m.inner,hub(0,0,-.032),hub(0,0,.035),.146,.155,32);
    rod(m.carbon,lower,upper,.032,.026);
    for(const p of [upper,lower]) oval(m.mesh,p,[.03,.024,.026]);
    // Paired carbon wishbones, steering link, front pushrod, rear pullrod.
    const arm=(a,b,width,depth)=>{
      const skin=(u,t)=>[mix(a[0],b[0],u)+width*cos(t)*(1-.21*u),
        mix(a[1],b[1],u)+depth*sin(t)*(1+.32*cos(t)),mix(a[2],b[2],u)];
      if(k.distant) rod(m.carbon,a,b,Math.max(.013,depth));
      else {
        surface(m.carbon,7,16,(u,t)=>skin(u,2*PI*t));
        if(!low) for(const end of [0,.93]) surface(m.mesh,2,12,(u,t)=>skin(end+.07*u,2*PI*t).map((x,j)=>x+(j===1?.001*sin(2*PI*t):0)));
      }
      return skin;
    };
    const mount=(dx,t)=>mono(x+dx,s*t);
    for(const [dx,t,joint] of [[.206,1.32,upper],[-.414,1.42,upper],[.161,2.51,lower],[-.452,2.422,lower]]) {
      const a=mount(dx,t);
      oval(m.carbon,a,[.047,.022,.021]);
      const blade=arm(a,joint,.047,.016);
      if(front && dx>0 && joint===upper) decal('weich',(u,v)=>blade(.24+.395*(s>0?1-u:u),.68+v*1.45));
    }
    arm(mount(-.11,1.608),hub(-.065,.008,-.021),.022,.011);
    if(front) arm(mount(-.251,.551),lower,.026,.014);
    else {
      arm(mount(.414,2.651),upper,.025,.014);
      rod(m.mesh,[x,r+.053,0],hub(0,0),.021);
      for(const d of [.198,z-.085]) {
        const y=r+.053*(1-d/z);
        rod(m.rubber,[x,y,s*(d-.052)],[x,y,s*(d+.04)],.037,.028);
        if(!low) for(let i=0;i<4;i++) rod(m.carbon,[x,y,s*(d-.048+.02*i)],[x,y,s*(d-.04+.02*i)],.039-.002*i);
      }
    }
    if(!low) {
      const mouth=hub(.125,.067,-.051);
      oval(m.carbon,mouth,[.068,.069,.041]);
      oval(m.black,[mouth[0]+.044,mouth[1],mouth[2]],[.029,.052,.031]);
      for(const joint of [upper,lower]) rod(m.metal,joint,[joint[0],joint[1],joint[2]-.027*s],.012,.012,6);
    }
  }
}

// The 2021 cutaway reduces floor width ahead of each rear tyre. The floor
// kicks up only aft of the axle, feeding a bank of short diffuser fences.
export function floor(k,spec,decal) {
  const {m,box,rod,plate,tube,loft,surface,low,distant}=k;
  const end=-spec.b-.717, front=1.277;
  const profile=sections([[end,.524,.237],[-2.112,.53,.172],[-1.623,.521,.091],
    [-1.27,.553,.073],[-1.165,.71,.071],[-.856,.736,.066],
    [.469,.816,.048],[.843,.798,.046],[1.072,.657,.054],[front,.372,.105]]);
  const deck=(x,t,h=0)=>{
    const [w,y]=profile(x), f=abs(t);
    return [x,y+.047*f*f*clamp((-x-1.72)/.63)+h,t*w];
  };
  for(const h of [0,.017]) surface(m.carbon,95,22,(u,v)=>deck(mix(end,front,u),v*2-1,h));
  for(const x of [end,front]) surface(m.carbon,30,2,(u,v)=>deck(x,u*2-1,v*.017));
  box(m.rubber,[-.239,.051,0],[2.67,.024,.298],-.013);
  if(!low) {
    // Wear blocks and recessed titanium skids along the centre plank.
    for(const x of [-1.381,-.566,.366,.974]) {
      const y=.039-.013*x;
      rod(m.black,[x,y+.002,0],[x,y-.002,0],.046,.046,24);
      for(const s of sides) {
        rod(m.metal,[x,y+.002,s*.111],[x,y-.002,s*.111],.022,.02,12);
        rod(m.inner,[x,y-.001,s*.111],[x,y-.003,s*.111],.007,.007,6);
      }
    }
  }
  for(const s of sides) {
    surface(m.carbon,95,3,(u,v)=>deck(mix(end,front,u),s,v*.017));
    surface(m.carbon,24,4,(u,v)=>{
      const p=deck(mix(end,-1.661,u),s);
      return [p[0],mix(.081,p[1]+.016,v),p[2]];
    });
    for(const lane of [.17,.46,.78,.991]) {
      const rib=(u,v)=>{const x=mix(end,-1.661,u),p=deck(x,s*lane*(1-.103*u));
        p[1]=mix(.078+.023*(1-u),p[1]+.004,v);return p;};
      surface(m.carbon,24,4,rib);
      if(!distant) tube(m.inner,[rib(0,0),rib(.5,0),rib(1,0),rib(1,1)],.005);
    }
    for(const h of [.025,.057]) {
      const edge=(u,v)=>{
        const [x,y,z]=deck(end+.185*u,s*(.126+.871*v));
        return [x,y+h*(1-u)+.017,z];};
      surface(m.carbon,8,20,edge);
      if(!low) tube(m.mesh,Array.from({length:16},(_,i)=>edge(0,i/15)),.002);
    }
    // Broad side deflector and cascade of turning vanes ahead of the scoop.
    const blade=(u,v)=>[.694+.141*u+.045*v-.034*v*v,.156+.477*v-.019*u,
      s*(.785-.024*u+.022*sin(PI*v))];
    surface(m.carbon,8,23,blade);
    decal('riva',(u,v)=>blade(.5+.94*s*(u-.5),.278+.497*v));
    surface(m.paint,18,10,(u,v)=>[.482+.34*u-.038*v,.623+.016*sin(PI*u)+.011*v,s*(.633+.153*v)]);
    rod(m.carbon,[.804,.487,.207*s],[.738,.473,.779*s],.014);
    for(let i=0;i<(distant?2:5);i++) {
      const z=.328+i*.074;
      const guide=(u,v)=>[1.369-.476*u-.122*v-.043*i,.076+v*(.268-.032*i-.057*u),
        s*(z+.123*u*u+.019*v)];
      surface(m.carbon,19,9,guide);
      if(!distant) tube(m.carbon,Array.from({length:16},(_,j)=>guide(j/15,1)),.005);
    }
    if(distant) continue;
    for(let j=0;j<4;j++) {
      const ledge=(u,v)=>[.764+.358*u,.128+.043*j+.045*u*u+.008*v,s*(.678+.1*v-.126*u*u)];
      surface(m.carbon,16,5,ledge);
    }
    for(let j=0;j<6;j++){
      const x=-1.173+.048*j;
      surface(m.carbon,8,5,(u,v)=>{
        const p=deck(x-.088*u,s*(.818+.171*u),.016);p[1]+=.051*v*(1-u*u);return p;
      });
    }
    plate(m.carbon,[[.668,.11],[.657,.633],[.674,.638],[.701,.425],[.707,.112]],s*.739,.009);
    tube(m.carbon,[[-1.12,.092,s*.713],[-.427,.09,s*.773],[.637,.07,s*.801],[.924,.091,s*.772]],.009);
  }
  loft(m.carbon,[[end-.025,.179,.331,.067],[end+.046,.162,.337,.074],
    [-2.04,.19,.397,.123],[-1.56,.148,.41,.163]],1,26,24);
  // Twin concentric rolled rims and dark bores. The smaller wastegate
  // sits directly above the turbine outlet on this power unit.
  for(const [r,y,x] of [[.065,.477,-2.236],[.029,.576,-2.191]]) {
    const bore=(t,d,w)=>[x+d,y+.044*d+w*cos(2*PI*t),w*sin(2*PI*t)];
    for(const face of [0,1]) surface(face?m.metal:m.inner,36,8,(u,v)=>bore(u,.437*v,r-(face?0:.005)));
    surface(m.chrome,36,2,(u,v)=>bore(u,0,r-.005*v));
    rod(m.black,[x+.171,y,0],[x+.19,y,0],r-.003);
    if(!low) for(const d of [.035,.136]) surface(m.gold,32,3,(u,v)=>bore(u,d+.007*v,r+.001));
  }
  box(m.inner,[end-.03,.261,0],[.025,.156,.108]);
  if(low) box(m.red,[end-.047,.261,0],[.01,.119,.083]);
  else {
    box(m.garnet,[end-.044,.261,0],[.007,.132,.089]);
    for(let i=-1;i<=1;i++) for(let j=-2;j<=2;j++)
      rod(m.red,[end-.049,.261+j*.025,.026*i],[end-.053,.261+j*.025,.026*i],.009,.008,8);
  }
}
