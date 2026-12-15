import { sides, sin, PI, mix, abs, clamp } from '../surfaces.js';
import { line, between } from './curves.js';

// The upper lamp runs back over the crown. The lower half folds back
// under the lip of the clamshell, sharing its leading edge exactly.
function headlights(k, {front,deck,side}, s, cheek) {
  const {m, surface,tube,rod}=k;
  const glass=(u,v,d=0)=>{
    const x=front-.287*v;
    const outer=.977-.056*v, width=.101-.061*v;
    const p=deck(x,s*(outer-width*(1-u)),.004+d);
    p[0]+=d*.66;
    return p;
  };
  const lower=(u,v,d=0)=>cheek(.729+.239*u,v,.005+d);
  for(const pane of [glass,lower]) {
    surface(m.lens,18,24,pane);
    if(!k.distant) {
      surface(m.cover,18,24,(u,v)=>pane(u,v,.017));
      tube(m.metal,line(18,v=>pane(.832,v,.006)),.006);
    }
  }
  const led=(u,d)=>u<=.43?lower(.918,u/.43,d):glass(.911,(u-.43)/.57,d);
  tube(m.chrome,line(31,u=>led(u,.012)),.011);
  tube(m.light,line(31,u=>led(u,.019)),.0075);
  if(!k.low) {
    // Individual optics are seated in the lens recess, including the
    // lower endurance array just inboard of the vertical DRL.
    for(const [pane,count] of [[lower,6],[glass,7]]) for(let i=0;i<count;i++){
      const v=(i+.5)/count;
      const optic=(u,t,d)=>pane(.51+(u-.5)*.551,v+(t-.5)*.756/count,d);
      surface(m.mesh,10,4,(u,t)=>optic(.5+(u-.5)*(1-.29*(2*t-1)**6),t,.008));
      surface(m.chrome,9,4,(u,t)=>optic(.5+(u-.5)*.829,.09+.82*t,.009));
      surface(m.light,9,6,(u,t)=>optic(.53+(u-.5)*.589*(1-.23*(2*t-1)**4),.159+.682*t,.013));
    }
    const aux=(u,v,d=0)=>cheek(.161+.263*u,.106+.795*v,.004+d);
    surface(m.inner,8,6,aux);
    for(let i=0;i<3;i++) for(let j=0;j<3;j++) {
      const a=aux(.163+i*.335,.16+.336*j,.003);
      const b=aux(.163+i*.335,.16+.336*j,.008);
      rod(m.metal,a,b,.011,.009,8);
      rod(m.chrome,b,[b[0]+.004,b[1],b[2]],.008,.007,9);
    }
  }
  // Dark slanted brake ducts and their exposed lower walls.
  const slot=(u,v,d=0)=>deck(front-.024-.073*v+.017*u,s*(.574+.237*u+.018*v),.004+d);
  surface(m.inner,20,7,slot);
  tube(m.carbon,line(24,u=>slot(u,1,.004)),.006);
  if(!k.low) {
    surface(m.black,19,5,(u,v)=>slot(.04+.92*u,.155+.736*v,.003));
    for(let i=0;i<3;i++) tube(m.mesh,line(15,u=>slot(.045+.91*u,.19+.26*i,.005)),.002);
  }
}

export function nose(k,spec,shell) {
  const {surface,m,rod,tube,plate}=k, {front,deck,side}=shell;
  spec.lampAt=[2.445,.436,.868];
  // The splitter is a curved blade with a thin rolled leading edge. The
  // underside rises in the centre, and the outer tips curl up at the tyre.
  const blade=(t,u,d=0)=>{
    const z=abs(t), lead=spec.nose-(k.distant?0:.006)-.115*z*z-.075*z**10;
    return [mix(lead,2.048+.016*z,u),.043+.021*z**8+.015*u+.029*(1-z*z)**2
      +.026*sin(u*PI)*(1-z**6)+d,.996*t];
  };
  for (const d of [0,.019]) surface(m.carbon,60,12,(u,v)=>blade(2*u-1,v,d));
  surface(m.edge,72,4,(u,v)=>blade(2*u-1,0,.019*v));
  tube(m.carbon,line(60,u=>blade(u*2-1,0,.016)),.006);
  surface(m.black,42,6,(u,v)=>[2.09+.043*(2*u-1)**2,.095+.338*v,(2*u-1)*.764]);
  if(!k.low) {
    const tow=deck(1.327,0,.008);
    tube(m.enamel,line(22,u=>[tow[0]-.018*sin(u*PI),tow[1]+.078*sin(u*PI),.055*Math.cos(u*PI)]),.005);
    for(const s of sides) rod(m.metal,[tow[0],tow[1]-.01,.055*s],[tow[0],tow[1]+.008,.055*s],.009);
  }
  for(const s of sides) {
    surface(m.carbon,24,2,(u,v)=>blade(s,u,.019*v));
    // Return the whole leading edge inward. The underside is visible
    // through the open central mouth.
    const lip=(t,d=0)=>{
      const [x,y,z]=deck(front,t*s);
      return [x-.008*d,y-(.062-.02*t*t)*d,z];
    };
    surface(m.paint,46,6,(u,v)=>lip(u,v));
    surface(m.carbon,40,9,(u,v)=>between(lip(u,1),deck(2.08,u*s,-.101),v));
    const cheek=(u,v,d=0)=>{
      const a=lip(.689+.311*u);
      const foot=side(front,.195,s);
      const b=[foot[0]+.086*(1-u),foot[1]-.034*(1-u),s*(.703+.213*u)];
      const p=between(b,a,v);
      return [p[0]+d+.008*sin(PI*v),p[1],p[2]+s*d*.25];
    };
    surface(m.paint,28,16,cheek);
    surface(m.inner,18,9,(u,v)=>between(cheek(0,u),[2.089,.122+.26*u,s*.554],v));
    surface(m.carbon,22,9,(u,v)=>between(cheek(u,0),blade(s*(.735+.174*u),.219,.019),v));
    surface(m.paint,14,5,(u,v)=>between(cheek(1,u),side(front,mix(.195,deck(front,1)[1],u),s),v));
    headlights(k,shell,s,cheek);
    const flap=(u,v,d=0)=>{
      const w=mix(.71,.996,v);
      return [2.581-.302*u-.035*v*v,.132+.051*u*u+.011*v+.012*sin(PI*u)+d,s*w];
    };
    for(const d of [-.01,0]) surface(m.carbon,30,12,(u,v)=>flap(u,v,d));
    for(const t of [0,1]) surface(m.edge,30,3,(u,v)=>flap(u,t,-.01*v));
    surface(m.edge,14,2,(u,v)=>flap(0,u,-.01*v));
    rod(m.metal,blade(.939*s,.11,.018),flap(.29,.8),.005);
    plate(m.carbon,[[2.185,.133],[2.466,.118],[2.475,.124],[2.35,.343],[2.116,.403]],s*.238,.013,.002);
    rod(m.edge,[2.515,.103,s*.484],[2.477,.313,s*.574],.009,.007);
    if(!k.low) {
      // Shallow horizontal endurance lights under the bonnet.
      surface(m.inner,14,4,(u,v)=>lip(.376+.246*u,.1+.799*v).map((x,i)=>i?x:x+.003));
      for(let j=0;j<7;j++) {
        const p=lip(.399+.034*j,.51);
        rod(m.mesh,[p[0]+.003,p[1],p[2]],[p[0]+.008,p[1],p[2]],.012,.01,9);
      }
      for(const z of [.257,.458]) {
        const p=deck(1.945,s*z,.002);
        rod(m.inner,p,[p[0],p[1]+.005,p[2]],.013,.012);
      }
    }
  }
}
