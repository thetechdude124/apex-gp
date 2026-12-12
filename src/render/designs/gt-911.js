import { abs, clamp, cos, mix, PI, sections, sides, sin } from './surfaces.js';
import { aperture } from './cabin.js';
import { intake } from './gt-duct.js';

const smooth=x=>{ const f=clamp(x); return f*f*(3-2*f); };
const path=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));

// Independent center and fender heights, and half width, in meters. The
// shoulder falls monotonically from the axle to the lamp. Raising the lamp
// with a second bump here used to put a ridge ahead of the front wheel.
export function porscheShell({a,b,variant:v}) {
  const nose=[2.344,2.39,2.37,2.414][v], tail=[-2.075,-2.108,-2.112,-2.158][v];
  const front=[1,1.006,1.016,1.003][v], rear=front+.008;
  const glass=[.858,.147,-.367,-1.51,.797,1.224,.774,.558];
  if(v===3) glass[3]-=.048;
  if(v===2) { glass[5]+=.014; glass[6]+=.014; }
  const section=sections([
    [tail,.788,.757,.934],[-1.99,.804,.794,.967],[-1.76,.823,.826,rear-.019],
    [-1.42,.841,.852,rear],[-b,.855,.86,rear],[-.7,.829,.846,rear-.008],
    [-.37,.792,.805,.979],[.16,.795,.793,.966],[.72,.804,.806,.974],
    [1.056,.789,.817,front-.014],[a,.714,.819,front],[1.718,.663,.782,front-.003],
    [1.903,.607,.737,front-.007],[2.027,.563,.679,.991],[2.166,.513,.585,.975],
    [nose-.075,.458,.48,.944],[nose,.391,.398,.906],
  ]);
  const plan=(x,z)=>{
    const aft=clamp((-x-b-.36)/(-tail-b-.36))**2;
    const fore=smooth((x-a-.288)/(nose-a-.288));
    return x+aft*(.115*z*z+.222*z**8+.047*z**18)-fore*(.168*z*z+.052*z**8);
  };
  const lower=x=>.089+.151*smooth((-x-b-.412)/(-tail-b-.412));
  const top=(x,t,d=0)=>{
    const [y,c,w]=section(x), f=abs(t), z=w*t;
    const fore=smooth((x-.684)/.849);
    const shoulder=smooth((f-.147-.066*fore)/(.608-.061*fore));
    const corner=smooth((-x-b-.216)/.613), r=.257+.081*corner;
    const radius=1-Math.sqrt(clamp(1-clamp((f-1+r)/r)**2));
    const roll=(.066+.023*smooth((x-1.73)/.48)+.074*corner)*radius;
    const hoodEdge=.0045*fore*Math.exp(-(((f-.486)/.062)**2));
    const cabin=smooth((glass[0]+.137*(1-t*t)-x)/.128)*smooth((x-glass[2]+.195)/.139)
      *smooth((glass[6]+.008-abs(z))/.058);
    return [plan(x,z),mix(y,c,shoulder)-roll-hoodEdge-.396*cabin+d,z];
  };
  const hood=(x,z,d=0)=>top(x,z/section(x)[2],d);
  const pinch=(x,t)=>{
    const inset=smooth((Math.min(abs(x-a),abs(x+b))-.377)/.412);
    return (x<-b?.011:.036)*inset*sin(t*PI)**2+.024*(1-t)**3;
  };
  const flank=(x,y,s,d=0)=>{
    const [px,h,w]=top(x,1);
    const t=clamp((y-lower(x))/(h-lower(x)));
    return [px+.069*(1-t)**2*smooth((-x-b-.429)/.56),y,s*(w-pinch(x,t)+d)];
  };
  const face=(front,z,y,d=0)=>{
    const x=front?nose:tail, w=section(x)[2], f=abs(z)/w;
    const h=top(x,z/w)[1], t=clamp((y-lower(x))/(h-lower(x)));
    const round=front ? .039*sin(PI*t)-.023*(1-t)**3 :
      .086*(1-t)**2-.042*Math.exp(-(((t-.57)/.143)**2))+.015*Math.exp(-(((t-.836)/.084)**2));
    const blend=smooth((f-.824)/.176);
    const edge=flank(x,y,1);
    return [plan(x,z)+mix(round,edge[0]-plan(x,w),blend)+(front?d:-d),
      y,z*(1-mix(.015*(1-t)**2,w-edge[2],blend)/w)];
  };
  return {nose,tail,top,hood,flank,face,glass,lower,wing:1.302};
}

// A shallow recess across the bumper with one continuous light guide.
// Separate the thin stop strip from the wider smoked corner reflectors.
function tailLamp(k,back) {
  const {m,surface,tube}=k;
  const lamp=(u,t,d=0)=>{
    const f=abs(u);
    return back(.86*u,.693-.025*f*f+.046*t*(.822+.207*f**5),.011+d);
  };
  aperture(k,lamp,m.inner,m.lens,.038,.291);
  const line=(u,t,d)=>lamp(.83*u,t+.125*u*u,d);
  surface(m.garnet,108,6,(u,t)=>line(2*u-1,-.385+1.053*t,.016+.007*sin(PI*t)));
  tube(m.red,path(97,t=>line(t*2-1,.389,.031)),.0076);
  tube(m.garnet,path(97,t=>line(t*2-1,.066,.026)),.005);
  tube(m.red,path(97,t=>line(t*1.944-.972,.082,.03)),.002);
  for(const s of sides) {
    const lens=(u,t,d=0)=>lamp(s*(.611+.249*u+.043*t),-.555+.249*t-.086*u,.022+d);
    aperture(k,lens,m.garnet,m.lens,.089,.425);
    tube(m.metal,path(21,u=>lens(1.741*u-.871,.245,.009)),.0025);
    if(!k.low) for(let i=0;i<18;i++) {
      surface(m.garnet,3,2,(u,t)=>lens(-.838+(i+.662*u+.189*t)*.091,(t-.5)*.93,.012));
    }
    const slot=(u,t,d=0)=>lamp(s*(.904+.041*u-.014*t),.033+.648*t,.012+d);
    aperture(k,slot,m.carbon,m.black,.137,.513);
    const marker=(u,t,d=0)=>back(s*(.869+.009*u+.021*t),.677-.033*t,.015+d);
    aperture(k,marker,m.metal,m.lens,.19,.431);
    for(let i=0;i<6;i++) surface(m.chrome,2,2,(u,t)=>marker(.752*u-.376,-.804+.273*i+.176*t,.008));
  }
}

// The painted bumper ends above a single open valance. Its lower rim steps
// around the exhausts, exposing the heat shield and the diffuser throat.
export function porscheTail(k,{variant:v,b},{back,tail,hood,flank,lower},outlet) {
  const {m,surface,tube,rod}=k;
  tailLamp(k,back);
  const lip=(u,t)=>{
    const z=.756*u, lift=(v===3?.093:.078)*(1-u**4)*t*t;
    const [x,y]=hood(tail+.177*(1-t)+.009,z);
    return [x-.078*t*t*(1-u**4),y+lift-.005,z];
  };
  surface(m.paint,84,12,(u,t)=>lip(2*u-1,t));
  surface(m.paint,84,7,(u,t)=>{
    const a=lip(2*u-1,1), b=back(a[2],.751-.026*(2*u-1)**4,-.007);
    return a.map((n,i)=>mix(n,b[i],t));
  });
  tube(m.carbon,path(80,t=>lip(t*2-1,1)),.004);
  const opening=(u,t,d=0)=>back(u*(.898-.021*t),.368+.132*t+.02*(1-u**6),.012+d);
  intake(k,opening,.284,m.carbon,6.8,.043);
  const throat=(u,t,d=0)=>{
    const f=abs(u);
    const rise=.052*(1-smooth((f-.108)/.151))+.111*(1-smooth((f-.546)/.094));
    return back(.885*u,.249+rise*t-.017*f**6,.044+d);
  };
  surface(m.inner,96,10,(u,t)=>throat(2*u-1,t));
  const rim=(u,t,d=0)=>{
    const [x,y,z]=throat(u,1,.011);
    return [x-.018*t-d,y+.012*t,z];
  };
  surface(m.carbon,144,4,(u,t)=>rim(2*u-1,t));
  tube(m.accent,path(140,u=>rim(u*2-1,1,.002)),.0075);
  tube(m.mesh,path(73,u=>throat(u*1.297-.648,0,.011)),.006);
  for(const s of sides) {
    const duct=(u,t,d=0)=>back(s*(.733+.129*u-.018*t),.38+.096*t-.006*u,.032+d);
    aperture(k,duct,m.carbon,m.black,.094,.363);
    surface(m.carbon,24,6,(u,t)=>duct(1.9*u-.95,-.117+.136*u,.013+.051*t));
    tube(m.mesh,path(25,u=>duct(1.9*u-.95,-.117+.136*u,.064)),.004);
    const shield=(u,t)=>throat(s*(.063+.487*u),.103+.806*t,.007);
    surface(m.mesh,32,7,shield);
    if(!k.low) for(let j=0;j<17;j++) {
      const f=.049+.053*j;
      rod(m.inner,shield(f,.108),shield(f,.895),.004);
    }
    outlet(k,back,s*.054,.327,.043);
    const seam=(u,d=0)=>hood(tail+.041+.43*u,s*(.619-.074*u),d);
    tube(m.inner,path(29,u=>seam(u,.002)),.0026);
    for(const f of [.313,.807]) rod(m.metal,seam(f),seam(f,.009),.007,.007,8);
    // Open center tunnel with just two deep longitudinal walls and
    // narrower outer channels. Its rear edge meets the exhaust surround.
    const ramp=(u,f)=>{
      const [x,y,z]=throat(s*.991*f,0,.006);
      return [x+(.869-.503*smooth((f-.62)/.198))*u,.051+(y-.051)*(1-u)**2,z];
    };
    surface(m.carbon,32,39,ramp);
    for(const f of [.366,.695,.948]) {
      const wall=(u,t,h=0)=>{
        const [x,y,z]=ramp(u*.84,f);
        return [x+.013*t,mix(y+.003,.044+.012*(1-u)**5,t),z+s*h];
      };
      for(const d of sides) surface(m.carbon,29,2,(u,t)=>wall(u,t,.006*d));
      surface(m.mesh,2,2,(u,t)=>wall(0,t,(u-.5)*.012));
      surface(m.carbon,29,2,(u,t)=>wall(u,1,(t-.5)*.012));
      tube(m.carbon,path(29,t=>wall(t,1)),.006);
    }
    // Close the exit against the cut-away behind the wheel, clear of
    // the tire. The outer strake follows this panel up into the fender.
    const join=(u,t)=>{
      const x=mix(tail,-b-.378,u);
      const a=ramp(u,1), q=flank(x,lower(x)+.018,s);
      return a.map((n,i)=>mix(n,q[i],t));
    };
    surface(m.carbon,32,6,join);
    surface(m.carbon,32,4,(u,t)=>{
      const [x,y,z]=join(u,1);
      return [x,mix(y,.091,t),z-.037*s*t];
    });
  }
  const strap=(u,t)=>back(.433+.024*u,.416-.062*t,.053+.048*t);
  surface(m.red,9,9,(u,t)=>strap(2*u-1,t));
  const stop=(u,t,d=0)=>back(.047*u,.471+.028*t,.049+d);
  aperture(k,stop,m.mesh,m.inner,.141,.377);
  for(let j=0;j<5;j++) for(const s of sides) {
    surface(m.red,3,2,(u,t)=>stop(-.784+j*.343+.202*u,.352*s+.337*(t-.5),.008));
  }
}
