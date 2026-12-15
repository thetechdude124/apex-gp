import {PI,cos,sin,abs,mix,sides,clamp} from '../surfaces.js';
import {foil} from '../aero.js';

const bell=x=>Math.exp(-x*x);

// Central neutral section and four independent slotted flaps on each side.
// The inner tips turn down sharply at Y250. The outer sections wash out
// towards the footplate, leaving a clear path around the front tyres.
export function noseWing(k,spec,decal) {
  const {m,plate,rod,surface,tube,low,loft}=k;
  const lead=spec.a+1.219;
  for (const s of sides) {
    const blades=[];
    for(let j=0;j<5;j++) {
      const point=(v,u,face=1)=>{
        const z=mix(j?.254:0,.935,v), t=clamp((z-.25)/.685);
        const inner=bell((z-.322)/.075), corner=1-bell((z-.25)/.061);
        const sweep=.189*z*z+.022*bell((z-.35)/.15);
        const camber=.012*inner-.01*bell((z-.49)/.24)+.036*t*t;
        const x0=lead-sweep-(j?.211+(j-1)*.077:0);
        const y0=.061+camber+(j?.036+(j-1)*(.015+.042*corner-.039*t**1.6):0);
        const chord=j?.084+.004*t:.221;
        const rise=j?(.011+.034*corner-.032*t**1.5):.024;
        const depth=(j?.008:.017)*Math.sqrt(u)*(1-u)*2.52;
        return [x0-chord*u,y0+rise*(.42*u+.58*u*u)+depth*face,s*z];
      };
      blades.push(point);
      for(const face of sides) surface(face===1?m.paint:m.carbon,56,12,(v,u)=>point(v,u,face));
      if (j) surface(m.carbon,12,2,(u,f)=>point(0,u,2*f-1));
      if(low) continue;
      tube(m.carbon,Array.from({length:31},(_,i)=>point(i/30,.992)),.0028);
      if(!j) {
        tube(m.carbon,Array.from({length:41},(_,i)=>point(i/40,.004)),.0055);
        continue;
      }
      for(const v of [.126,.56,.914]) {
        rod(m.metal,blades[j-1](j===1?.272+.728*v:v,.8),point(v,.36),.004);
        rod(m.chrome,point(v,.21),point(v,.51),.003);
      }
      if(j>=2) decal(['fuel','lower','upper'][j-2],(u,v)=>point(.454+s*(.5-u)*.54,.08+.83*v),32,6);
    }
    const x=lead-.164;
    plate(m.paint,[[x,.087],[x-.02,.247],[x-.075,.253],[x-.26,.24],[x-.54,.272],
      [x-.532,.095],[x-.507,.075],[x-.08,.07]],.94*s,.012,.003);
    const foot=(u,v)=>[x-.544*u,.071+.015*sin(v*PI)-.018*v**4+.014*u*u,
      s*(.916+.081*v-.008*sin(PI*u))];
    surface(m.carbon,20,12,foot);
    tube(m.carbon,Array.from({length:17},(_,i)=>foot(i/16,1)),.003);
    for(const z of [.697,.78,.85]) {
      const station=lead-.19*z*z;
      plate(m.carbon,[[station-.1,.063],[station-.285,.1],[station-.42,.078],[station-.39,.035],[station-.18,.036]],z*s,.005,.001);
    }
    decal('mission',(u,v)=>[x-.276+.426*s*(u-.5),.139+.057*v,.95*s]);
    // Nose pylons curve over the slots beside the protruding central thumb.
    const arch=(u,v)=>[lead-.177-.267*u-.073*v+.032*Math.sin(PI*v),
      .088+.168*v+.081*u*v,s*(.123+.029*v+.013*u)];
    for(const face of sides) surface(face===1?m.paint:m.carbon,12,15,(u,v)=>{
      const [x,y,z]=arch(u,v);return [x,y,z+face*s*.008];
    });
    tube(m.paint,Array.from({length:16},(_,i)=>arch(0,i/15)),.009);
    // The upper lips bridge the wing pylons and the nose tip. Recess the
    // inside of each passage to keep both openings dark head-on.
    loft(m.paint,[[2.757,.214,.289,.051,.099,.74],[2.881,.209,.255,.047,.111,.64],
      [2.943,.214,.24,.044,.115,.69],[2.966,.214,.222,.04,.116,.9]],s,18,14);
    surface(m.inner,14,10,(u,v)=>[2.907-.115*v,.108+.123*v-.012*u*u,s*(.061+.089*u)]);
    // Double cape with a rolled outer edge, tucked under the nose.
    for(let layer=0;layer<2;layer++) {
      const cape=(u,v)=>[lead-.295-.91*u-.05*v,.133+.071*layer+.11*u+.012*v*v,
        s*(.065+(.076+.086*Math.sin(PI*u)+.036*u)*v)];
      surface(m.carbon,36,9,cape);
      tube(m.inner,Array.from({length:21},(_,i)=>cape(i/20,1)),.005);
    }
    if(!low) {
      const pin=blades[4](.61,.6);
      rod(m.inner,pin,[pin[0],pin[1]+.037,pin[2]],.005);
      rod(m.gold,[pin[0],pin[1]+.034,pin[2]],[pin[0],pin[1]+.043,pin[2]],.009,.008,6);
    }
  }
}

export function rearWing(k,spec,decal) {
  const {m,plate,rod,tube,surface,loft,low}=k;
  const tail=-spec.b-.805, span=.519;
  const main=foil(k,m.trim,span,t=>[tail+.427,.778+.048*t**4,.298,.081,.043],64);
  const chord=.185;
  const flap=m.trim.clone();
  const blade=(t,u,face=1)=>{
    const nick=.027*bell(t/.046);
    return [tail+(1-u)*chord,.883+.111*u+.017*t*t-nick*u*u+.009*sin(PI*u)*face,t*span];
  };
  for(const s of sides) surface(flap,64,12,(v,u)=>blade(2*v-1,u,s));
  spec.flap=flap;
  spec.flapAt=[tail,.998,0];
  if(!low && !k.clay) {
    // Both the trailing lip and the lettering turn about the real DRS hinge.
    const ink=decal('flap',(u,v)=>blade((u-.5)*1.91,.13+.78*v,-1),64,10,true);
    decal('upper',(u,v)=>blade((.5-u)*1.68,.062+.87*v),64,10,ink);
    spec.flapMarks=[ink];
    decal('lower',(u,v)=>main((.5-u)*1.68,.16+.77*v),64,12);
    const base=main(.01,.69);
    rod(m.metal,base,[tail+.059,1.003,0],.011);
  }
  for (const s of sides) {
    // The 2021 rear endplates have a distinct step inboard below the wing.
    const outline=[[0,1.02],[.347,1.02],[.409,1.006],[.446,.833],[.446,.719],
      [.405,.688],[.242,.671],[.18,.631],[.028,.624],[0,.665]];
    plate(m.trim,outline.map(([x,y])=>[tail+x,y]),s*span,.012,.003);
    surface(m.carbon,16,12,(u,v)=>[tail+.026+.318*u+.04*v,.65-.116*v+.026*u,s*(span-.107*(v*v*(3-2*v)))]);
    plate(m.carbon,[[.066,.549],[.385,.574],[.413,.418],[.353,.289],[.204,.21],[.085,.205]].map(([x,y])=>[tail+x,y]),s*.412,.014);
    decal('fuel',(u,v)=>[tail+.205+.362*s*(u-.5),.866+.105*v,s*(span+.01)]);
    decal('mission',(u,v)=>[tail+.202+.36*s*(u-.5),.739+.066*v,s*(span+.01)]);
    if(!k.distant) {
      decal('mark',(u,v)=>[tail+.223+.179*s*(u-.5),.279+.201*v,s*.421]);
      for(let i=0;i<4;i++) {
        const x=tail+.055+.076*i;
        plate(m.carbon,[[x,.672],[x+.028,.669],[x+.046,.576],[x+.035,.53],[x+.014,.619]],s*.51,.006,.001);
      }
      for(let i=0;i<2;i++) {
        const y=.696+.124*i;
        tube(m.carbon,[[tail+.02,y,s*.532],[tail+.18,y+.01,s*.535],[tail+.39,y+.026,s*.53]],.006);
      }
      for(const f of [.29,.84]) rod(m.mesh,main(s*f,.87),blade(s*f,.1),.005);
    }
    // Uprights pass either side of the exhaust, then curl over the main plane.
    plate(m.carbon,[[.51,.371],[.476,.548],[.387,.831],[.303,.84],[.263,.816],[.344,.765],
      [.405,.546],[.387,.383]].map(([x,y])=>[tail+x,y]),s*.092,.018,.004);
    tube(m.carbon,[[tail+.375,.766,s*.091],[tail+.37,.822,s*.091],[tail+.318,.837,s*.091],[tail+.261,.816,s*.091]],.012);
    rod(m.inner,[tail+.276,.38,.412*s],[tail+.371,.346,.085*s],.013);
    // Thin vertical rain lamps at both wing tips.
    k.box(m.inner,[tail-.003,.825,span*s],[.014,.207,.022]);
    if(low) k.box(m.red,[tail-.011,.825,span*s],[.006,.156,.014]);
    else for(let j=0;j<12;j++) k.box(m.red,[tail-.011,.75+j*.014,s*span],[.005,.01,.012]);
  }
  loft(m.carbon,[[tail+.082,.982,.994,.007],[tail+.165,.978,1.023,.019],
    [tail+.28,.871,.992,.024],[tail+.325,.805,.871,.024]],1,22,16);
  rod(m.chrome,[tail+.193,1.004,0],[tail+.029,.985,0],.005);
  // The pair of T-wing blades is independent of DRS.
  plate(m.carbon,[[tail+.6,.675],[tail+.649,.674],[tail+.642,.763],[tail+.608,.763]],0,.012);
  for (const y of [.708,.756]) {
    foil(k,m.carbon,.351,t=>[tail+.653+.057*t*t,y+.014*t**4,.058,.007,.009],28);
    if(y===.708) for(const s of sides) rod(m.carbon,[tail+.674,.721,s*.346],[tail+.674,.776,s*.346],.004);
  }
}
