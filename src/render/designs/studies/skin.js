import {abs,clamp,cos,mix,PI,sections,sides,sin} from '../surfaces.js';

export function ease(t) { t=clamp(t); return t*t*(3-2*t); }
export const line=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
export const blend=(a,b,t)=>a.map((q,i)=>mix(q,b[i],t));
export function join(k,mat,steps,start,end,rows=3) {
  k.surface(mat,steps,rows,(u,t)=>blend(start(u),end(u),t));
}

// Each transverse section controls the center, hood edge, shoulder, arch
// crown, half width and edge roll. Coordinates are in the game's axle frame.
// The bumper plan is swept back from its center independently at each end.
export function skin({id,a,b,variant:i}) {
  const rsr=id==='porsche', wide=i===2, long=i===3;
  const nose=(rsr?2.382:2.238)+[0,-.018,.008,.024][i];
  const tail=(rsr?-2.211:-2.216)-[0,.016,.022,.094][i];
  const f=(rsr?1.021:1.007)+(wide?.023:0), r=(rsr?1.025:1.013)+(wide?.024:0);
  const section=sections(rsr?[
    [tail,.772,.771,.748,.729,.932,.055],[-2.113,.807,.811,.778,.753,.96,.072],
    [-1.893,.836,.843,.837,.813,.99,.088],[-1.54,.864,.86,.858,.849,r-.009,.068],
    [-b,.866,.867,.869,.863,r,.062],[-.62,.846,.847,.84,.832,.984,.073],
    [-.29,.803,.799,.791,.777,.961,.066],[.04,.784,.782,.774,.754,.96,.068],
    [.65,.785,.786,.787,.778,.971,.081],[1,.772,.767,.784,.801,f-.016,.076],
    [a,.672,.687,.777,.797,f,.054],[1.775,.597,.632,.758,.768,f-.009,.07],
    [1.908,.551,.594,.717,.731,.998,.093],[2.053,.511,.547,.66,.661,.986,.112],
    [2.215,.466,.492,.539,.551,.968,.116],[nose-.052,.423,.44,.451,.45,.945,.113],
    [nose,.375,.384,.389,.371,.912,.092],
  ]:[
    [tail,.762,.753,.725,.707,.913,.077],[-2.138,.787,.775,.75,.73,.967,.073],
    [-1.902,.841,.823,.792,.792,.991,.074],[-1.66,.864,.856,.822,.817,r-.006,.055],
    [-b,.874,.873,.852,.824,r,.055],[-.935,.866,.855,.849,.811,r-.013,.086],
    [-.495,.84,.835,.823,.798,.98,.099],[.049,.834,.826,.819,.781,.962,.094],
    [.548,.812,.811,.803,.775,.964,.088],[.911,.804,.787,.777,.77,f-.027,.063],
    [a,.754,.743,.733,.766,f,.039],[1.66,.712,.703,.715,.747,f-.004,.058],
    [1.808,.678,.672,.699,.712,f-.009,.071],[1.947,.623,.618,.649,.662,.99,.108],
    [2.098,.588,.567,.557,.584,.973,.126],[nose-.046,.561,.526,.48,.525,.959,.134],
    [nose,.529,.499,.438,.452,.939,.119],
  ]);
  const roof=rsr ? [.911,.229,-.34,-1.635,.793,1.235,.748,.559]
    : [.635,-.014,-.672,-1.62,.801,1.181,.754,.549];
  if(wide) {roof[5]+=.012;roof[6]+=.012;}
  if(long) roof[3]-=.062;

  const plan=(x,t)=>{
    const front=ease((x-a-.236)/(nose-a-.236)), back=ease((-x-b-.265)/(-tail-b-.265));
    const corner=1-Math.sqrt(Math.max(0,1-clamp((abs(t)-.704)/.296)**2));
    return x+back*((rsr?.165:.098)*t*t+(rsr?.214:.143)*corner)
      -front*((rsr?.111:.093)*t*t+(rsr?.114:.126)*corner);
  };
  function deck(x,z,d=0) {
    const [c,h,q,y,w,round]=section(x);
    const f=abs(z)/w, u=clamp(f);
    const arc=1-Math.sqrt(Math.max(0,1-clamp((u-.8)/.2)**2));
    const brow=rsr?.448:.367+.182*ease((nose-x)/1.16);
    const middle=ease((u-brow)/(.699-brow));
    let level=mix(c,h,ease(u/brow));
    level=mix(level,q,middle);
    level=mix(level,y,ease((u-.699)/.175));
    // The channels are broad at the cowl and pinch as they meet the lamps.
    const hood=ease((x-roof[0]-.08)/.402)*ease((nose-x)/.35);
    const dist=(u-brow)/(rsr?.063:.054);
    level-=hood*((rsr?.008:.014)*Math.exp(-dist*dist)+(rsr?0:.013)*middle*(1-middle)*4);
    if(!rsr) level+=hood*(i===1?.032:.015)*(1-ease((u-.116)/.172));
    // Cut below the dashboard. All four edges are inside the greenhouse.
    const cabin=ease((roof[0]+.167*(1-u*u)-x)/.139)*ease((x-roof[2]+.169)/.15)
      *ease((roof[6]+.007-abs(z))/.061);
    return [plan(x,u),level-round*arc-.634*cabin+d,z];
  }
  const width=x=>section(x)[4];
  const edge=x=>deck(x,width(x))[1];
  const bottom=x=>.079+(rsr?.131:.197)*ease((-x-b-.381)/(-tail-b-.381));
  const flank=(x,y,s,d=0)=>{
    const t=clamp((y-bottom(x))/(edge(x)-bottom(x)));
    const door=ease((a-x-.312)/.219)*ease((x+b-.335)/.354);
    const rear=ease((-x-b-.418)/.434), front=ease((x-a-.39)/.329);
    const crease=rsr?.013*sin(PI*t)**2:
      .033*Math.exp(-(((t-.576-.068*x)/.164)**2))+.028*Math.exp(-(((t-.221)/.22)**2));
    const tuck=.021*(1-t)**2+door*(crease+.061*(1-t)**3)+rear*(rsr?.064:.016)*(1-t)**2;
    const curve=rear*(rsr?.086:.035)*(1-t)**2-.026*front*sin(t*PI);
    return [plan(x,1)+curve,y,s*(width(x)-tuck+d)];
  };
  const end=(front,z,y,d=0)=>{
    const x=front?nose:tail,w=width(x),u=abs(z)/w;
    const t=clamp((y-bottom(x))/(deck(x,z)[1]-bottom(x)));
    const rear=rsr ? .058*(1-t)**3-.042*Math.exp(-(((t-.486)/.208)**2))+.015*Math.exp(-(((t-.871)/.093)**2))
      : .095*(1-t)**2-.031*Math.exp(-(((t-.626)/.142)**2))+.042*Math.exp(-(((t-.861)/.094)**2));
    const bulge=front?.034*sin(PI*t)-.019*(1-t)**3:rear*ease((1-t)/.079);
    const side=flank(x,y,1), corner=ease((u-.811)/.189);
    return [plan(x,u)+mix(bulge,side[0]-plan(x,1),corner)+(front?d:-d),
      y,z*(1-mix(.012*(1-t)**2,w-side[2],corner)/w)];
  };
  const front=(z,y,d)=>end(true,z,y,d), back=(z,y,d)=>end(false,z,y,d);
  const opening=rsr ? [.716,.739,.76,.69][i] : [.709,.674,.732,.704][i];
  // These are the real cut lines. The lower centers of both bumpers
  // are left open so the radiator and diffuser can sit inside the body.
  const arc=u=>Math.sqrt(Math.max(0,1-clamp(u)**2));
  const chin=z=>{
    if(rsr) return .079;
    const u=clamp(abs(z)/opening);
    return .11+.046*u*u+.031*(1-arc((u-.924)/.076));
  };
  const mouth=z=>{
    const u=abs(z)/opening;
    if(rsr) return .079+(.247+(wide?.023:0)+.007*u*u)*(1-ease((u-.826)/.174));
    const top=.492+.009*(i===1)-.018*u*u-.069*ease((u-.373)/.254)
      -.082*ease((u-.546)/.443);
    return .187+(top-.187)*arc((u-.827)/.173);
  };
  const exit=z=>{
    const f=abs(z);
    return rsr ? bottom(tail)+(.221+(i===1?.037:0))*(1-ease((f-.508-(wide?.028:0))/.196))
      : bottom(tail)+.028+.107*ease((f-.352)/.507)-.135*ease((f-.832)/.081);
  };
  return {rsr,nose,tail,roof,deck,flank,front,back,width,edge,bottom,opening,mouth,chin,exit};
}

export function panels(k,{a,b,radius},{nose,tail,deck,width,edge,bottom,front,back,flank,mouth,chin,exit,rsr}) {
  const {m,surface,tube}=k;
  surface(m.paint,224,120,(u,v)=>{
    const x=mix(tail,nose,.5-.5*cos(PI*u));
    return deck(x,width(x)*sin(PI*(v-.5)));
  });
  const arch=radius+.021;
  for(const s of sides) {
    const archPoint=(axle,t,r=arch,d=0)=>{
      const q=PI*clamp((t-.144)/.712), x=axle-r*cos(q);
      const drop=clamp((abs(t-.5)-.356)/.144);
      return flank(x,radius+r*sin(q)-(radius-bottom(x))*drop,s,d);
    };
    for(const axle of [-b,a]) {
      surface(m.paint,72,17,(u,t)=>{
        const x=axle-arch*cos(PI*u);
        return flank(x,mix(radius+arch*sin(PI*u),edge(x),t),s);
      });
      surface(m.black,82,5,(u,t)=>archPoint(axle,u,arch,-t*.397));
      surface(m.paint,82,6,(u,t)=>archPoint(axle,u,arch+.018*t,.001+.005*sin(PI*t)));
      tube(m.rubber,line(78,u=>archPoint(axle,u,arch,.001)),.003);
      k.rod(m.black,[axle,radius,.541*s],[axle,radius,.616*s],radius+.016,radius+.019,42);
    }
    for(const [start,finish] of [[tail,-b-arch],[-b+arch,a-arch],[a+arch,nose]]) {
      surface(m.paint,57,32,(u,t)=>{
        const x=mix(start,finish,u);
        return flank(x,mix(bottom(x),edge(x),t),s);
      });
    }
  }
  for(const [x,face,cut] of [[nose,front,mouth],[tail,back,exit]]) {
    surface(m.paint,192,35,(u,v)=>{
      const z=width(x)*sin(PI*(u-.5));
      return face(z,mix(cut(z),deck(x,z)[1],v));
    });
  }
  if(!rsr) surface(m.paint,192,9,(u,t)=>{
    const z=width(nose)*sin(PI*(u-.5));
    return front(z,mix(bottom(nose),chin(z),t));
  });
  // The footwell sits below the door cards and hides the shell from the seat.
  k.box(m.inner,[.015,.318,0],[1.468,.058,1.338]);
  k.box(m.black,[.637,.474,0],[.083,.308,1.34]);
  k.box(m.carbon,[(a-b)/2,.069,0],[a+b+.766,.042,1.572]);
}
