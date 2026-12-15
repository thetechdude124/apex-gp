// Dallara F2 2024. The leading edges, the endplate returns and the slot
// gaps share section curves. +X points forwards, Y is height above the road.
import { PI, sin, cos, abs, clamp, mix, sections, sides } from './surfaces.js';
import { foil } from './aero.js';

// Three planes with a low centre and an upturned outer foot. The painted
// mainplane rolls continuously into the tall, thin endplates.
export function noseWing(k) {
  const {m, surface, rod, plate, label} = k;
  const base = t => {
    const f = abs(t);
    return [3.132-.158*f**1.55, .065+.052*(1-Math.exp(-((f/.244)**2)))-.017*f*f];
  };
  const main = foil(k,m.paint,.868,t=>{
    const [x,y]=base(t);
    return [x,y,.357-.046*t*t,.045+.024*t*t,.036];
  },72);
  const planes = [main];
  for (let i=0;i<2;i++) {
    const flap=foil(k,m.carbon,.855,t=>{
      const f=abs(t), [x,y]=base(t);
      const bow=.073*Math.exp(-(((f-.53)/.224)**2));
      return [x-.298-i*.129+.034*f*f,y+.06+i*.053+(i+1)*.41*bow+.014*f**6,
        .149-.013*f*f,.048+.31*bow-.028*f**4,.02];
    },72);
    planes.push(flap);
  }
  for (const s of sides) {
    const turn=(u,v,d=0)=>{
      const [x,y,z]=main(s,u);
      const a=v*PI*.5, r=.077-d;
      return [x-.032*v-.293*v**2*u,y+.077-r*cos(a)-.092*v**2*u,z+s*r*sin(a)];
    };
    const wall=(u,v,d=0)=>{
      const [x,y,z]=turn(u,1,d);
      return [mix(x,2.613-.282*u,v)+.039*(1-u)*sin(PI*v),mix(y,.331+.104*u,v)+.017*sin(PI*u)*v,
        z-s*.008*v];
    };
    for(const face of [turn,wall]) {
      for(const d of [-.005,.005]) surface(m.paint,18,13,(u,v)=>face(u,v,d));
      for(const end of [0,1]) surface(m.trim,2,15,(u,v)=>face(end,v,.01*u-.005));
    }
    surface(m.trim,16,2,(u,v)=>wall(u,1,.01*v-.005));
    // Thin carbon fences carry the flap pivots and close the outer slots.
    for(const f of [.345,.968]) {
      const [x,y]=base(f);
      const h=f<.5?.318:.262;
      plate(m.carbon,[[x-.208,y+.025],[x-.327,y+.128],[x-.502,h+.026],
        [x-.58,h],[x-.552,y+.099],[x-.294,y+.016]],s*f*.855,.01,.001);
      if(!k.low) for(const plane of planes.slice(1)) {
        const [a,b,z]=plane(s*f,.74);
        rod(m.metal,[a,b,z-.012],[a,b,z+.012],.007,.007,8);
      }
    }
    // Close the outboard ends and pick up the return of the mainplane.
    for(const plane of planes.slice(1)) {
      surface(m.carbon,16,2,(u,v)=>plane(s,u,2*v-1));
      if(!k.low) rod(m.mesh,plane(s,.69),wall(.59,.277),.007);
    }
    // Nose feet extend to the centre of the mainplane.
    plate(m.carbon,[[3.113,.143],[2.844,.254],[2.867,.094],[3.084,.065]],s*.081,.026,.004);
    if(!k.clay) label('PIRELLI',(u,v)=>[2.516+.192*s*(u-.5),.226+.064*(v-.5),s*(.95-.002*v)],
      '#d50918',3,.89,'#ffce12');
  }
}

// The outside edge of the venturi inlet climbs in front of the sidepod.
// From the throat back the ceiling rises, but the skirts stay near the road.
export function floor(k) {
  const {m,surface,tube,plate,loft,rod}=k;
  const shape=sections([ // x, semi-span, tunnel height, outer lip
    [-2.064,.534,.215,.184],[-1.86,.539,.197,.106],[-1.49,.547,.091,.063],
    [-1.04,.568,.048,.046],[-.858,.785,.041,.047],[-.62,.8,.042,.044],
    [-.054,.803,.061,.049],[.384,.806,.139,.098],[.733,.803,.196,.213],
    [.948,.765,.229,.279],[1.068,.456,.189,.188]
  ]);
  for(const s of sides) {
    const point=(x,v,d=0)=>{
      const [w,h,edge]=shape(x), f=clamp((x+.15)*1.23);
      const tunnel=Math.max(0,h-.035)*(1-(2*v-1)**4)**.74*(1-.71*v**3);
      return [x-.119*v**3*f,.034+d+tunnel+(edge-.034)*v**5,s*mix(.13,w,v)];
    };
    for(const d of [0,.022]) surface(m.carbon,78,27,(u,v)=>point(mix(-2.064,1.068,u),v,d));
    for(const v of [0,1]) surface(m.carbon,78,3,(u,t)=>point(mix(-2.064,1.068,u),v,.022*t));
    for(const x of [-2.064,1.068]) surface(m.carbon,30,3,(v,t)=>point(x,v,.022*t));
    for(const v of [.25,.74,1]) {
      const fence=(u,t)=>{
        const [x,y,z]=point(mix(.32,1.068,u),v,.009);
        return [x-.093*t*u,mix(y,.041+.023*u,t),z-.045*s*t*u];
      };
      surface(m.carbon,18,8,fence);
      tube(m.mesh,Array.from({length:12},(_,i)=>fence(i/11,1)),.004);
    }
    for(const v of [.17,.62,.985]) {
      surface(m.carbon,20,5,(u,t)=>{
        const [x,y,z]=point(-2.064+.93*u,v,.012);
        return [x+.031*t,mix(y,.039+.044*(1-u)**3,t),z+s*.023*t*(1-u)];
      });
    }
    // Radiator floor, carbon edge and stay forward of the rear tyre.
    loft(m.carbon,[[-1.23,.096,.194,.112,.322],[-.81,.056,.233,.232,.469],
      [-.22,.071,.27,.232,.519],[.31,.104,.309,.189,.457],[.696,.156,.275,.119,.352]],s,36,20);
    tube(m.carbon,[[.705,.179,s*.804],[.452,.102,s*.809],[.09,.06,s*.809],[-.79,.056,s*.8]],.009);
    rod(m.metal,[-.91,.397,s*.383],[-.793,.06,s*.79],.003);
    plate(m.inner,[[-2.08,.207],[-1.79,.133],[-1.126,.06],[-2.081,.051]],s*.122,.016,.002);
  }
  loft(m.inner,[[-2.103,.056,.19,.12],[-1.27,.027,.13,.157],[.75,.026,.171,.164],
    [1.203,.035,.092,.135]],1,24,16);
}

function tail(k) {
  const {m,loft,rod,surface,box}=k;
  loft(m.carbon,[[-2.116,.236,.374,.085,0,.32],[-1.846,.201,.41,.107,0,.45],
    [-1.24,.145,.498,.182,0,.61]],1,25,22);
  box(m.inner,[-2.113,.304,0],[.02,.144,.105]);
  if(k.low) box(m.red,[-2.127,.304,0],[.01,.109,.078]);
  else {
    box(m.garnet,[-2.125,.304,0],[.009,.124,.092]);
    for(let j=-2;j<=2;j++) for(let i=-1;i<=1;i++)
      rod(m.red,[-2.132,.304+j*.023,i*.025],[-2.127,.304+j*.023,i*.025],.009,.01,9);
  }
  // Rolled lip with a recessed bore and heat-stained collar.
  const pipe=(mat,x0,x1,r0,r1)=>surface(mat,5,36,(u,v)=>{
    const x=mix(x0,x1,u), r=mix(r0,r1,u);
    return [x,.489-.072*(x+1.87)+r*cos(2*PI*v),r*sin(2*PI*v)];
  });
  pipe(m.metal,-1.94,-1.112,.069,.084);
  pipe(m.gold,-1.817,-1.792,.074,.074);
  pipe(m.black,-1.938,-1.674,.061,.062);
  pipe(m.chrome,-1.94,-1.938,.069,.061);
  pipe(m.black,-1.674,-1.67,.062,0);
}

export function rearWing(k,spec) {
  const {m,plate,rod,loft,surface,label}=k;
  tail(k);
  const span=.553;
  const bow=f=>.083*f*f+.018*f**8;
  const main=foil(k,m.paint,span,t=>[-1.589-.048*t*t,.838-bow(t),.345-.012*t*t,.086,.041],68);
  const beam=foil(k,m.carbon,.445,t=>[-1.74,.262+.09*t*t,.25,.083,.034]);
  // The centre of the DRS blade is tall, with a radiused shoulder that
  // falls away to a much smaller chord at the two hinge bearings.
  const flap=spec.flap=m.trim.clone();
  const blade=foil(k,flap,span-.008,t=>{
    const edge=clamp((abs(t)-.47)/.52);
    const fall=edge*edge*(3-2*edge);
    return [-1.865-.025*t*t,.917-bow(t),.16-.038*fall,.122-.093*fall,.024];
  },80);
  // Hinge on the two outboard bearings. The centre of the arched
  // trailing edge swings aft as the leading edge clears the mainplane.
  const [hingeX,hingeY]=blade(1,.91);
  spec.flapAt=[hingeX,hingeY,0];
  for(const s of sides) {
    // Fold the tips under the plane, then narrow them into the beam wing.
    const folded=(u,t,d)=>{
      const [x,y,z]=main(s,u), a=PI*t*.645, r=.057+d;
      return [x+.019*t,y-.057+r*cos(a),z+s*r*sin(a)];
    };
    const side=(u,v,d)=>{
      const [x,y,z]=folded(u,1,d);
      return [x+.01*v-.066*sin(PI*v)-.032*u*v,
        mix(y,.314+.066*u,v),mix(z,s*(.421+d),v**1.47)];
    };
    for(const panel of [folded,side]) {
      for(const d of [-.007,.007]) surface(m.paint,20,18,(u,v)=>panel(u,v,d));
      for(const e of [0,1]) surface(m.carbon,2,16,(u,v)=>panel(e,v,.014*u-.007));
    }
    if(!k.clay && !k.racing) label(String(k.number),(u,v)=>side(.55-(u-.5)*s*.69,.404-.335*(v-.5),.011),'#fff',1.7,1.16);
    plate(m.carbon,[[-1.957,.785],[-2.015,.858],[-2.004,.869],[-1.965,.854],[-1.879,.78]],s*.554,.014,.003);
    rod(m.metal,[hingeX,hingeY,.538*s],[hingeX,hingeY,.573*s],.011);
    // Swan-neck pylons straddle the single central exhaust.
    plate(m.carbon,[[-1.679,.348],[-1.541,.358],[-1.568,.781],[-1.591,.889],[-1.617,.914],
      [-1.738,.931],[-1.815,.901],[-1.773,.867],[-1.658,.875],[-1.64,.833]],
      s*.099,.022,.005);
    rod(m.carbon,beam(.167*s,.475),[-1.82,.319,s*.076],.026);
  }
  if(!k.low && !k.clay) {
    spec.flapMarks=[label('WWW.FIAFORMULA2.COM',(u,v)=>
      blade((u-.5)*1.024,.313+.538*v,-1),'#fff',11,.96)];
  }
  loft(m.carbon,[[-1.916,.928,.958,.019],[-1.782,.917,.951,.036],[-1.558,.9,.949,.03],
    [-1.501,.911,.935,.014]],1,23,16);
  rod(m.mesh,[-1.719,.94,0],main(0,.49),.023);
  rod(m.metal,[-1.862,.951,0],blade(0,.63),.008);
}
