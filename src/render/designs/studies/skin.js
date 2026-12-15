import { abs, clamp, cos, mix, PI, sections, sides, sin } from '../surfaces.js';

export function ease(t) { t=clamp(t); return t*t*(3-2*t); }
export const line=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
export const blend=(a,b,t)=>a.map((q,i)=>mix(q,b[i],t));
export function join(k,mat,steps,start,end,rows=2) {
  k.surface(mat,steps,rows,(u,t)=>blend(start(u),end(u),t));
}
const arc=t=>1-Math.sqrt(1-clamp(t)**2);
const bell=t=>Math.exp(-t*t);

// The lenses have their own local plane. Project the fender onto the same
// ellipse so that the rubber gasket seats on the paint at every angle.
function lampSeat(v) {
  const cx=2.088, cz=v===2?.719:.704, cy=[.588,.59,.598,.594][v];
  const width=[.149,.16,.143,.157][v], rise=[.124,.127,.135,.132][v];
  const rake=[.133,.139,.128,.135][v], sweep=.028, toe=.004, cant=.007;
  const det=width*rake-toe*sweep;
  function point(u,t,d=0) {
    // Raise the reflector stack and its clear cover together. The added
    // curvature fades to zero at the gasket, which stays flush with paint.
    if(v===2) d+=.018*Math.max(0,1-u*u-t*t);
    return [cx-sweep*u-rake*t+.71*d,cy+cant*u+rise*t+.702*d,cz+width*u+toe*t+.07*d];
  }
  function fairing(x,y,z) {
    const u=((z-cz)*rake+(x-cx)*toe)/det;
    const t=((cx-x)*width-(z-cz)*sweep)/det;
    const r=Math.max(Math.hypot(u,t),.001), across=u/r, up=t/r;
    // Roll the wheelhouse into the collar. Continue its tangent through
    // the seal, then ease into the long crown without a second circular lip.
    const top=Math.max(0,up), down=Math.max(0,-up);
    const gap=Math.max(0,r-1.034);
    const run=1.17+1.14*top*top-.51*down;
    const weight=(1-ease(gap/run))*ease((z-.425)/.11)*ease((.995-z)/.11)
      *ease((2.302-x)/.064)*ease((x-1.505)/.23);
    const rim=cy+(cant*u+rise*t)*Math.min(1,1.034/r);
    const slope=.057*top-.119*down-.024*across*across;
    const crown=rim+slope*gap/(1+.87*gap);
    return mix(y,crown-.026*ease((1.012-r)/.25),weight);
  }
  return {point,fairing};
}

// Longitudinal stations: centre height, height beside the bonnet seam,
// crown of the wheel house, end of the shoulder roll, half beam, and
// lateral location of the crown. All dimensions in the game's axle frame.
export function skin({id,a,b,variant:v}) {
  const rsr=id==='falke';
  // Bring the entire 911 tail assembly forward by 20 mm. The taper stops
  // before the wheel arch, leaving the wheelbase and rear screen alone.
  const trim=rsr && v===2?.02:0;
  const nose=rsr?2.363:2.225, tail=rsr?-2.227+trim:-2.229;
  const fw=rsr?1.026:1.016, rw=rsr?1.031:1.022;
  const lamp=rsr?lampSeat(v):null;
  const roof=rsr?[.911,.229,-.372,-1.639,.791,1.235,.751,.58]:
    [.635,-.014,-.672,-1.62,.801,1.181,.754,.549];
  const sample=sections(rsr?[
    [tail,.743,.744,.748,.702,rw-.026,.814],
    [-2.079+.79*trim,.799,.79,.783,.715,rw-.021,.806],
    [-1.85+.36*trim,.836,.835,.82,.733,rw-.016,.808],
    [-1.52,.863,.867,.856,.754,rw-.008,.822],
    [-1.18,.875,.878,.875,.767,rw,.847],
    [-.94,.864,.866,.876,.755,rw-.002,.845],
    [-.695,.829,.832,.856,.741,rw-.013,.833],
    [-.465,.789,.791,.806,.698,.981,.793],
    [-.158,.775,.776,.765,.662,.946,.742],
    [.433,.77,.77,.764,.661,.94,.765],
    [.82,.761,.76,.786,.677,.96,.774],
    [1.144,.716,.714,.807,.708,fw-.015,.779],
    [a,.645,.65,.819,.724,fw,.787],
    [1.722,.574,.579,.797,.689,fw-.003,.789],
    [1.917,.525,.526,.736,.603,fw-.012,.766],
    [2.087,.479,.477,.629,.481,fw-.018,.73],
    [2.21,.447,.443,.51,.394,fw-.021,.719],
    [nose-.072,.422,.42,.453,.362,fw-.024,.711],
    [nose-.021,.402,.401,.401,.324,fw-.026,.733],
    [nose,.364,.367,.362,.297,fw-.027,.741],
  ]:[
    [tail,.792,.769,.721,.683,rw-.02,.801],
    [-2.09,.823,.799,.77,.701,rw-.015,.811],
    [-1.865,.849,.836,.823,.725,rw-.01,.836],
    [-1.582,.863,.861,.846,.741,rw-.004,.862],
    [-b,.862,.867,.853,.751,rw,.853],
    [-1.042,.849,.861,.847,.742,rw-.005,.844],
    [-.802,.828,.84,.812,.712,rw-.023,.812],
    [-.427,.821,.821,.788,.692,.957,.81],
    [.192,.815,.812,.768,.677,.947,.789],
    [.598,.805,.797,.769,.676,.961,.807],
    [.926,.796,.779,.789,.698,fw-.021,.821],
    [a,.748,.738,.798,.722,fw,.817],
    [1.663,.701,.693,.766,.672,fw-.003,.816],
    [1.885,.649,.627,.702,.576,fw-.012,.775],
    [2.041,.604,.586,.648,.472,fw-.017,.783],
    [nose-.056,.562,.546,.575,.419,fw-.02,.761],
    [nose-.014,.55,.526,.542,.389,fw-.021,.747],
    [nose,.522,.499,.505,.371,fw-.022,.742],
  ]);
  const width=x=>sample(x)[4], edge=x=>deck(x,width(x))[1];
  const bridge=u=>.777-.078*ease((u-.323)/.308)-.008*u*u;
  const bottom=x=>.085+((rsr?.201:.235)-.085)*ease((-x-b-.368)/(-tail-b-.368));
  // Carry the ends of the deck round to the flanks. The outermost section
  // runs fore/aft at the join, so the lamps can wrap past the rear face.
  const sweep=(x,u)=>{
    const aft=x<0;
    const q=clamp(aft?(-x-b-.35)/(-tail-b-.35):(x-a-.35)/(nose-a-.35));
    const corner=aft ? (rsr?.155:.108)*u*u+(rsr?.298:.241)*arc(u*u)
      : (rsr?.105:.085)*u*u+(rsr?.214:.221)*arc(u*u);
    return x+(aft?1:-1)*q*q*(2-q)*corner;
  };
  function deck(x,z,d=0) {
    const [center,inner,crown,shoulder,w,peak]=sample(x), u=clamp(abs(z)/w);
    const seam=rsr?.384+.052*ease((2.31-x)/1.241):.337+.257*ease((2.19-x)/1.368);
    // Elliptic rollover with a vertical tangent at the outside edge.
    const valley=rsr?.007:.022;
    const bonnet=ease((x-roof[0]-.073)/.4)*ease((nose-x)/.311);
    let y=u<seam?mix(center,inner,ease(u/seam)):mix(inner,crown,ease((u-seam)/(peak-seam)));
    y-=valley*bonnet*bell((u-seam)/.063);
    y-=arc((u-peak)/(1-peak))*(crown-shoulder);
    if(!rsr) y+=bonnet*.019*bell(u/.249);
    // Form the rear light bridge in the surface of the deck itself. The
    // extension in rear.js begins on this ring, with no overlapping cap.
    if(!rsr && x<tail+.39) {
      const q=clamp((tail+.39-x)/.39);
      y=mix(y,bridge(u)+.044-.027*arc((u-.934)/.066),ease(q));
    }
    // Leave a well below the unchanged dashboard, door cards and screen.
    const well=ease((roof[0]+.167*(1-u*u)-x)/.139)*ease((x-roof[2]+.169)/.15)
      *ease((roof[6]+.007-abs(z))/.061);
    const px=sweep(x,u);
    if(lamp) {
      if(x>1.505 && abs(z)>.425) y=lamp.fairing(px,y,abs(z));
      // Sink the extractor floor into the bonnet, leaving a painted ramp
      // at its leading edge. nose.js follows these same curved boundaries.
      if(x>1 && x<1.87 && abs(z)<.54) {
        const u=(abs(z)-.148)/.349;
        const t=(1.834-.102*u*u-x)/.66;
        y-=.082*ease((u-.014)/.154)*ease((.986-u)/.154)*ease(t/.56)*ease((1-t)/.153);
      }
    }
    return [px,y-.634*well+d,z];
  }

  // Return the side of the bumper under the wheel house. Tuck beneath
  // the light, roll out to a rub strip, then tuck in to the floor again.
  const belt=sections(rsr?[
    [.19,.119,.071],[.317,.061,.042],[.452,.005,.012],[.548,-.012,-.004],
    [.599,.008,.001],[.641,.041,.009],[.703,.068,.014],[.746,.024,.002],
  ]:[
    [.224,.167,.048],[.346,.122,.035],[.488,.034,.014],[.571,.006,.003],
    [.618,.044,.007],[.696,.097,.019],[.76,.067,.013],[.798,.035,.002],
  ]);
  const flank=(x,y,s,d=0)=>{
    const down=clamp((edge(x)-y)/(edge(x)-bottom(x)));
    const end=ease((-x-b-.37)/(-tail-b-.37)), fore=ease((x-a-.369)/(nose-a-.369));
    const door=ease((a-x-.321)/.328)*ease((x+b-.337)/.342);
    const duct=rsr?.013*bell((y-.39)/.145):.053*bell((y-.425-.091*x)/.137);
    const indent=door*(duct*ease(down/.125)+.076*down**2.7);
    const [offset,tuck]=belt(y);
    // A rear quarter inlet cuts into the door return, while the metal
    // behind it stays at the full width of the rear wheel arch.
    const inlet=rsr?.044*ease((x+.666)/.163)*ease((-.249-x)/.162)
      *ease((y-.332)/.192)*ease((.767-y)/.123):0;
    return [sweep(x,1)+offset*.22*end*ease(down/.178)-fore*.028*down**2,y,
      s*(width(x)+d-.017*down**2-indent-inlet-tuck*end*ease(down/.23)*.58-.026*fore*down**2)];
  };
  function face(isFront,z,y,d=0) {
    const x=isFront?nose:tail, u=clamp(abs(z)/width(x)), dir=isFront?1:-1;
    const h=deck(x,z)[1], down=clamp((h-y)/(h-bottom(x)));
    const p=flank(x,y,1), corner=ease((u-.814)/.186);
    const profile=isFront ? .009*sin(down*PI)-.049*down**2 : belt(y)[0]*ease((h-y)/.062);
    // Offset along a rotating normal to hold detail off the surface even
    // at the very outer end of a light or a continuation of a panel line.
    return [sweep(x,u)+mix(profile,p[0]-sweep(x,1),corner)+dir*d*(1-.83*corner),
      y,z*(1-mix(.011*down*down,width(x)-p[2],corner)/width(x))+Math.sign(z)*d*corner];
  }
  const front=(z,y,d)=>face(true,z,y,d), back=(z,y,d)=>face(false,z,y,d);
  const opening=rsr?.771:.716;
  const chin=z=>{
    if(rsr) return bottom(nose);
    const t=clamp(abs(z)/opening);
    return .106+.051*t*t+.042*arc((t-.913)/.087);
  };
  const mouth=z=>{
    const u=abs(z)/opening;
    if(rsr) return bottom(nose)+(.224+.009*u*u)*(1-ease((u-.858)/.142));
    const top=.43-.04*u*u; // a plain, low opening with a flat top edge
    return .199+(top-.199)*(1-arc((u-.819)/.181));
  };
  const exit=z=>{
    const f=abs(z);
    return rsr ? .201+.26*(1-ease((f-.51)/.211))
      : .235+.095*ease((f-.316)/.378)-.095*ease((f-.761)/.193);
  };
  return {rsr,nose,tail,roof,bridge,lamp,deck,flank,front,back,width,edge,bottom,opening,mouth,chin,exit};
}

export function coachwork(k,{a,b,radius:frontRadius,rearRadius=frontRadius},{nose,tail,deck,width,edge,bottom,flank,evo=false},split=null) {
  const {m,surface,tube}=k;
  // Cluster the samples at the heavily rolled edges of the panels.
  const across=u=>sin(PI*(u-.5));
  const fore=split===null?m.paint:m.trim;
  const panel=(mat,n,l,r)=>surface(mat,n,160,(u,v)=>{
    const x=mix(l,r,.5-.5*cos(PI*u));
    return deck(x,width(x)*across(v));
  },evo);
  const top=panel(m.paint,split===null?216:78,tail,split ?? nose);
  if(split!==null) panel(fore,156,split,nose);
  for(const s of sides) {
    for(const [axle,radius] of [[-b,rearRadius],[a,frontRadius]]) {
      const arch=radius+.019;
      const at=(u,r=arch,d=0)=>{
        const q=PI*clamp((u-.125)/.75), x=axle-r*cos(q);
        const y=radius+r*sin(q)-clamp((abs(u-.5)-.375)*8)*(radius-bottom(x));
        return flank(x,y,s,d);
      };
      const paint=axle===a?fore:m.paint;
      surface(paint,72,14,(u,v)=>{
        const q=PI*u, x=axle-arch*cos(q);
        return flank(x,mix(radius+arch*sin(q),edge(x),v),s);
      },evo && s<0);
      // A turned-in return, a painted bead and a dark wheel tub.
      surface(paint,96,6,(u,v)=>at(u,arch+.016*v,.001+.003*sin(PI*v)));
      surface(m.inner,96,7,(u,v)=>{
        const p=at(u,arch,-v*.417);
        if(evo && axle===a) p[1]-=.14*ease((v-.62)/.38)*ease((p[1]-radius)/.22);
        return p;
      });
      tube(m.rubber,line(96,u=>at(u,arch,-.002)),.003);
      // The 720S bonnet drops steeply inboard of the arch. Keep the
      // backing disc below that valley, behind the wheel rim.
      if(evo && axle===a) k.rod(m.black,[axle,radius,.635*s],[axle,radius,.702*s],radius-.11,radius-.082,48);
      else k.rod(m.black,[axle,radius,.552*s],[axle,radius,.619*s],radius-.019,radius-.013,48);
    }
    const front=frontRadius+.019, rear=rearRadius+.019;
    const doors=split===null?[[-b+rear,a-front]]:[[-b+rear,split],[split,a-front]];
    for(const [l,r] of [[tail,-b-rear],...doors,[a+front,nose]]) {
      surface(split!==null && l>=split?fore:m.paint,68,39,(u,v)=>{
        const x=mix(l,r,u);
        return flank(x,mix(bottom(x),edge(x),v),s);
      },evo && s<0);
    }
  }
  return {top,across};
}

export function panels(k,spec,shell) {
  const {m,surface}=k;
  const {nose,tail,deck,width,bottom,front,back,mouth,chin,exit,rsr}=shell;
  const {top,across}=coachwork(k,spec,shell);
  for(const [x,face,cut] of [[nose,front,mouth],[tail,back,exit]]) {
    const bumper=surface(m.paint,160,48,(u,v)=>{
      const z=width(x)*across(u);
      return face(z,mix(cut(z),deck(x,z)[1],v));
    });
    // The bonnet and nose are two parameterisations of one moulding.
    // Their shared front ring needs identical normals in both meshes.
    if(x===nose) {
      const n=k.count(160)+1, stride=k.count(216)+1;
      const a=top.attributes.normal, b=bumper.attributes.normal;
      for(let i=0;i<n;i++) {
        const l=(i+1)*stride-1,r=k.count(48)*n+i;
        const x=a.getX(l)+b.getX(r), y=a.getY(l)+b.getY(r), z=a.getZ(l)+b.getZ(r);
        const d=Math.hypot(x,y,z)||1;
        a.setXYZ(l,x/d,y/d,z/d);
        b.setXYZ(r,x/d,y/d,z/d);
      }
    }
  }
  if(!rsr) surface(m.paint,184,6,(u,t)=>{
    const z=width(nose)*across(u);
    return front(z,mix(bottom(nose),chin(z),t));
  });
  k.box(m.inner,[.015,.318,0],[1.468,.058,1.338]);
  k.box(m.black,[.637,.474,0],[.083,.308,1.34]);
}
