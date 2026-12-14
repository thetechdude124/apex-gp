import { RingGeometry } from 'three';
import { PI, mix, sin, cos, clamp, abs, sides, sections } from './surfaces.js';
import { mirrors, rearWing, diffuser, exhaust, foil } from './aero.js';
import { cabin, scoop, aperture, racePlate } from './cabin.js';

import { prototypeLamp } from './optics.js';

function fairing(k,spec,s,front) {
  const {m,surface,label,tube,rod,plate}=k;
  const {a,b,nose,tail,radius:r,p2,index:i}=spec;
  const x=front?a:-b;
  const high=i===2, arch=r+.028;
  const pass=front && !p2 ? spec.variant : 0;
  const start=front?a-.741 : tail, end=front?nose-.044+[0,.004,-.011,.052][pass]:-b+.921;
  const peak=p2 ? (front ? .772 : .807) : .797;
  const inner=(p2 ? .586 : .554)+[0,.042,-.043,.013][i]+[0,0,.024,-.021][pass];
  const outer=high ? (front ? .969 : .982) : .969;
  const sample=sections(front ? [
    [start,.484,.48,.86],[x-.412,p2 ? .632:.689,.545,.956],[x-.112,peak-.007,inner,outer],
    [x+.185,peak-(p2?.017:[0,.022,.037,.017][pass]),inner,outer],
    [x+.429,peak-(p2?.115:[.055,.132,.174,.149][pass]),inner+.026,outer-.013],
    [end-.163,(p2 ? .455 : .564)+[0,-.073,.047,-.038][i]-[0,.097,.129,.103][pass],inner+.014,.94],
    [end,pass ? [0,.226,.204,.219][pass] : high ? .251 : i===3 ? .283 : .24,inner+.043,.907],
  ] : [
    [start,.518,.272,.918],[x-.542,.705,.396,.943],[x-.282,peak-.021,.44,outer-.015],
    [x+.109,peak,.416,outer],[x+.44,.698,.384,.961],[end,.476,.452,.853],
  ]);
  const crown=(q,t,d=0)=>{
    const [h,w,z]=sample(q);
    const roll=(p2 ? .087 : .095)*abs(t)**(p2?2.65 : i===3?6 : 4.5);
    const lip=t>0 ? .56 : .88;
    return [q,h-roll*lip+d,mix(w,z,(t+1)/2)];
  };
  const top=(q,t,d=0)=>{
    const [px,y,z]=crown(q,t,d);
    return [px,y,s*z];
  };
  const bottom=front ? .09 : .127;
  surface(m.paint,92,34,(u,v)=>top(mix(start,end,u),v*2-1));
  const edge=(q,y,o,d=0)=>{
    const [,,z]=top(q,o);
    const side=o>0?1 : -1;
    return [q,y,z+s*side*(.006*sin(y*PI)+d)];
  };
  for(const t of sides) {
    const wall=(q,y0,v)=>{
      const [,y1]=top(q,t);
      return edge(q,mix(y0,y1,v),t);
    };
    if(t<0 && front) {
      // Roll the crown down into the channel. A recessed brake-air pickup
      // and its louvres follow the same curvature as the inner wheel fairing.
      const innerWall=(q,v,d=0)=>{
        const [px,y,z]=wall(q,bottom,v);
        const f=sin(PI*(q-start)/(end-start));
        return [px,y,z-s*(d+(p2?.079:.088+.017*i)*f*sin(PI*v)*(.33+v))];
      };
      const cut=q=>.65+.18*clamp((q-x)/.71)**2;
      surface(m.carbon,56,18,(u,v)=>{
        const q=mix(start,end,u);
        return innerWall(q,v*cut(q));
      });
      surface(m.paint,56,12,(u,v)=>{
        const q=mix(start,end,u);
        return innerWall(q,mix(cut(q),1,v));
      });
      tube(m.accent,Array.from({length:35},(_,j)=>{
        const q=mix(start,end,j/34);
        return innerWall(q,cut(q),.002);
      }),.005);
      const pickup=(u,v,d)=>innerWall(x+.296+u*.228-v*.059,.389+v*.151,d+.004);
      aperture(k,pickup,m.carbon,m.black,.141,.482);
      if (!k.low) for(const u of [-.62,-.272,.076,.426]) {
        rod(m.mesh,pickup(u,-.75,.011),pickup(u,.75,.011),.006);
      }
    }
    else if(t<0) surface(m.trim,46,10,(u,v)=>wall(mix(start,end,u),bottom,v));
    else {
      for(const [l,h] of [[start,x-arch],[x+arch,end]]) {
        surface(m.paint,30,10,(u,v)=>wall(mix(l,h,u),bottom,v));
      }
      surface(m.paint,64,6,(u,v)=>wall(x-arch*cos(PI*u),r+arch*sin(PI*u),v));
      const over=(u,d,v)=>{
        const t=clamp((u-.153)/.694);
        const q=x-(arch+d)*cos(PI*t);
        const y=r+(arch+d)*sin(PI*t)-(r-bottom)*clamp((abs(u-.5)-.347)/.153);
        return edge(q,y,1,v);
      };
      surface(m.black,68,2,(u,v)=>over(u,.001,-.351*v));
      surface(m.carbon,68,3,(u,v)=>over(u,.012*v,.003));
    }
  }
  // Close the pod ends, including the inboard face seen through the front tunnel.
  for (const q of [start,end]) {
    surface(m.trim,28,6,(u,v)=>{
      const [px,y,z]=top(q,u*2-1);
      return [px,mix(bottom,y,v),z];
    });
  }
  surface(m.accent,68,4,(u,v)=>top(mix(start,end,u),-.81+v*(i===1 ? .278 : .131),.006));
  surface(m.trim,68,5,(u,v)=>top(mix(start,end,u),-.996+v*.146,.005));
  const ventStart=front?x-.339 : x-.237;
  const count=i===1?4 : high?7 : 6;
  for(let j=0;j<count;j++) {
    surface(m.carbon,6,12,(u,v)=>top(ventStart+(j+u*.769)*.061,.017+.69*v,.007+.022*u));
  }
  if(!front) {
    label('APEX',(u,v)=>edge(tail+.245+(u-.5)*.337*s,.394+(v-.5)*.111,1,.008),k.contrast,3);
    return;
  }
  prototypeLamp(k,spec,top,end);
  label('NOVA',(u,v)=>top(x+.378-.143*v,(.5-u)*s*1.105,.007),k.contrast,3);
  for(let j=0;j<[1,0,3,2][i];j++) {
    surface(m.carbon,16,3,(u,v)=>[end-.395*u,.156+.083*j+.107*u*u,s*(.887+.066*v+.061*u)]);
  }
  if(!k.low) {
    const port=(u,v,d)=>{
      const [,,z]=top(end,u*.779);
      return [end+.003+d,.144+v*(high ? .051 : .034),z];
    };
    aperture(k,port,m.carbon,m.black,.132,.46);
    for(let j=0;j<5;j++) rod(m.mesh,port(j*.323-.635,-.766,.009),port(j*.323-.635,.766,.009),.004);
    const edgeX=x-.437;
    for(const y of [.28,.345,.41]) tube(m.carbon,[[edgeX-.168,y,s*.936],[edgeX,y+.093,s*.962]],.009);
  }
}

function flanks(k,spec,s) {
  const {m,surface,loft,label,tube,rod}=k;
  const {a,b,index:i,p2}=spec;
  const width=(p2 ? .922 : .901)+[0,-.035,.031,-.012][i];
  const shoulder=(p2 ? .57 : .533)+[0,-.035,.046,-.012][i];
  const flank=loft(m.paint,[
    [-b+.294,.103,.60,.208,.697,.51],[-b+.562,.097,.61,.256,.677,.44],
    [-.44,.089,shoulder,.305,width-.305,.422],[.414,.089,shoulder-.036,.281,width-.303,.455],
    [.775,.14,shoulder-.031,.298,.614,.49],[a-.338,.159,.386,.277,.595,.59],
  ],s,72,44);
  loft(m.carbon,[[-b+.228,.058,.226,.133,.734],[-.695,.052,.195,.264,.652],
    [.517,.053,.193,.273,.62],[a-.274,.072,.268,.173,.694]],s,40,22);
  surface(m.trim,48,7,(u,v)=>flank(mix(-b+.405,1.067,u),1.992+.518*v-.323*u));
  surface(m.accent,48,3,(u,v)=>flank(mix(-b+.413,1.057,u),1.932+.052*v-.315*u));
  racePlate(k,(u,v)=>flank(.147+s*(u-.5)*.328,1.826-.781*v),spec.tab);
  const port=(u,v,d)=>{
    const [x,y,z]=flank(-.484+u*[.207,.129,.244,.206][i]-v*(i===3 ? .146 : .044),1.537-v*.509);
    return [x,y,z+s*(.012+d)];
  };
  aperture(k,port,m.carbon,m.black,.153,.52);
  for(const u of [-.45,0,.45]) rod(m.mesh,port(u,-.689,.008),port(u,.708,.008),.005);
  label('VELOCITY',(u,v)=>flank(.671+s*(u-.5)*.432,1.674-.29*v),k.contrast,4.3);
  const platform=(x,v)=>[x,.051+.017*v**5,s*v*(.983-.036*clamp((x-1.89)*1.8))];
  surface(m.carbon,42,7,(u,v)=>platform(mix(-b+.376,a-.381,u),v));
  tube(m.accent,[platform(-b+.372,1),platform(.158,1),platform(a-.372,1)],.006);
}

export function prototype(k,spec) {
  const {m,loft,plate,surface,tube,rod,label}=k;
  const {a,b,id,index:i}=spec;
  const p2=id==='proto2', high=i===2, long=i===1;
  const nose=a+(p2 ? .815 : .895)+[0,-.073,.012,.047][i], tail=-b-(p2 ? .872 : .939)-(long ? .139 : 0);
  Object.assign(spec,{nose,tail,p2});
  const tip=nose-(p2 ? .112 : .021)-[0,.072,.011,.034][i];
  const breadth=(p2 ? .322 : .242)+[0,-.072,.061,.086][i];
  const ridge=(p2 ? .427 : .393)+[.023,.066,-.01,.05][i];
  const tipH=(p2 ? .254 : .193)+[0,.069,-.031,.041][i];
  const keel=loft(m.paint,[
    [tail,.205,.537,.669,0,.42],[-b-.363,.10,.626,.623,0,.432],[-b,.086,.668,.561,0,.63],
    [-.517,.07,.563,.571,0,.612],[.233,.063,.565,.603,0,.582],[.876,.076,.525,.537,0,.591],
    [a-.221,.144,ridge+.106,breadth+.104,0,.663],[a+.328,.131,ridge,breadth,0,.61],
    [tip-.103,.105,tipH+.087,breadth*.909,0,.636],[tip-.024,.107,tipH+.021,breadth*.768,0,.71],
    [tip-.006,.113,tipH,breadth*.685,0,.76],[tip,.128,tipH-.029,breadth*.549,0,.795],
  ],1,128,64,(x,y,z)=>{
    // Recess the cockpit floor beneath the seat and dashboard. The
    // central body used to cut through the driver's hands and instruments.
    const well=clamp((.919-x)/.192)*clamp((x+.361)/.212)*clamp((.431-abs(z))/.097);
    return y-well*clamp((y-.143)/.316)*.292;
  });
  k.box(m.inner,[.272,.277,0],[.963,.032,.733]);
  loft(m.carbon,[[a-.31,.055,.227,breadth*.68],[a+.273,.054,.157,breadth*.84],
    [tip-.122,.064,.14,breadth*.817],[tip,.061,.121,breadth*.734]],1,32,24);
  const strip=(u,v)=>keel(mix(.85,tip-.018,u),(.5-v)*(i===3 ? .845 : .423));
  surface(m.trim,60,8,strip);
  for(const s of sides) {
    surface(m.accent,56,2,(u,v)=>keel(mix(1.01,tip-.066,u),s*(.398+.17*v)));
    fairing(k,spec,s,true);
    fairing(k,spec,s,false);
    flanks(k,spec,s);
    // Inboard turning vanes guide the air over the suspended front splitter.
    for(const f of [0,1]) {
      const z=(.415+f*.104)*s;
      plate(m.carbon,[[a-.517,.131],[a+.507,.091],[a+.271,.245],[a-.398,.399]],z,.012);
    }
    tube(m.carbon,[[a-.246,.292,.28*s],[a+.075,.283,.622*s]],.019);
    tube(m.carbon,[[a-.108,.186,.29*s],[a+.203,.163,.63*s]],.017);
    // A swept upper surface bridges the nose to each fender. Leave a slot
    // under the leading edge and taper the span into the wheel fairing.
    const bridge=(u,v,d=0)=>{
      const chord=[.415,.183,.284,.334][i]+(p2 ? .14 : 0);
      const sweep=[.168,-.075,.043,.111][i];
      const x=a+[.459,.245,.478,.517][i]-chord*u-sweep*v*v;
      const y=ridge-.098+.132*u*u+.083*v*v+.024*sin(PI*v)+(p2 ? .024 : 0);
      return [x,y+d,s*mix(breadth*.63,.641,v)];
    };
    surface(long?m.carbon:m.paint,26,22,(u,v)=>bridge(u,v,.013*sin(PI*u)));
    surface(m.carbon,16,10,(u,v)=>bridge(u,v,-.018*sin(PI*u)));
    tube(m.accent,Array.from({length:19},(_,j)=>bridge(.037,j/18,.003)),.006);
    if (high || i===3) {
      surface(m.carbon,24,16,(u,v)=>bridge(.51*u+.13,v,.064+.024*u*u));
      for(const v of [.264,.682]) rod(m.metal,bridge(.411,v),bridge(.411,v,.085),.007);
    }
    if (long) {
      plate(m.trim,[[a-.216,.42],[a-.355,.255],[tip-.056,.098],[tip-.016,.187]],s*.212,.015);
    }
    if(i===3) plate(m.trim,[[tip-.116,.153],[tip-.479,.266],[tip-.237,.378]],.195*s,.012);
  }
  if (i===3) {
    // Twin recessed NACA-style channels flank the center ridge of the split nose.
    for (const s of sides) {
      aperture(k,(u,v,d)=>{
        const [x,y,z]=keel(a+.451+v*.129,s*(.749+u*(.212+.126*v)));
        return [x,y+d+.004,z];
      },m.carbon,m.black,.12,.69);
    }
  }
  racePlate(k,(u,v)=>keel(a+.306-.356*v,(.5-u)*1.026),spec.tab);
  label(k.partner,(u,v)=>keel(tip-.194-v*.137,(.5-u)*1.408),'white',3.25);
  foil(k,m.carbon,.981,t=>[nose+.083-.111*t*t,.057,.901-.448*clamp((abs(t)-.492)*5),.042,.032],64);
  surface(m.carbon,48,3,(u,v)=>[nose+.083-.111*(2*u-1)**2,.057+.028*v,(2*u-1)*.981]);
  tube(m.accent,Array.from({length:29},(_,j)=>[nose+.083-.111*(j/14-1)**2,.058,.978*(j/14-1)]),.007);
  if (i===3) plate(m.trim,[[tip-.049,.115],[a+.14,.242],[a+.14,.344],[tip-.163,.26]],0,.021);
  const h=(p2?1.062 : 1.012)+[0,-.036,.023,.004][i];
  const roof=p2?[.842,.269,-.247,-.98,.538,h,.499,.348]:[.935,.312,-.196,-.996,.522,h,.452,.315];
  if(long) {roof[6]-=.051; roof[7]-=.046;}
  cabin(k,spec,roof);
  const finTop=h+(high ? .092 : .036);
  const extension=p2?0:spec.variant;
  spec.chordScale=[1,1.186,1.411,1.118][extension];
  const wing=rearWing(k,spec,tail-.157,finTop-(long ? .149 : [ .064,.041,.014,.056][extension]),
    p2 ? .909 : [.93,.992,1.031,1.007][extension],[tail+.262,.477],i===3 ? .609 : .418);
  // Follow the actual center chord. Keep the base seated on the deck, but
  // sweep the fin and its piping clear before reaching the underside of the foil.
  const [leading,level]=wing(0,0);
  const end=leading+(p2?.032:.056), peak=finTop-(long ? .228 : .079);
  plate(i===3?m.paint:m.trim,[[tail+.086,.517],[end-.014,level-.082],[end,peak],
    [-b+.033,finTop-.034],[-.293,h+.014],[-.195,.771],[-.899,.476]],0,.025,.005);
  for(const s of sides) {
    tube(m.accent,[[end+.003,peak,s*.016],[-b+.033,finTop-.034,s*.016],[-.299,h+.014,s*.016]],.008);
    label(String(k.number),(u,v)=>[-1.377+(u-.5)*s*.461,.811+(v-.5)*.209,s*.021],'#fff',1.76,1.03);
    if(!p2) {
      const groove=(u,t,d=0)=>{
        const [x,y,z]=keel(tail+.443+.177*t+.03*u,s*(.332+.118*u));
        return [x,y+.004+d,z];
      };
      aperture(k,groove,m.carbon,m.inner,.098,.437);
      for(let j=0;j<6;j++) surface(m.mesh,18,4,(u,t)=>
        groove((u-.5)*1.64,-.802+j*.271+.163*t,.009+.011*t));
    }
    rearPod(k,spec,s);
  }
  if (p2 || high) scoop(k,.079,h,.93,p2 ? .143 : .108);
  if(i===3) {
    for(const s of sides) {
      k.loft(m.trim,[[-1.154,.517,.666,.054,.231],[-.799,.625,.743,.078,.243],
        [-.51,.746,.82,.087,.267]],s,18,22);
    }
  }
  if(p2) mirrors(k,spec,[1.17,.572,.672],[1.318,.905,.723]);
  else mirrors(k,spec,[1.148,.627,.647],[1.282,.894,.732]);
  diffuser(k,tail-.089,.878,.224,8);
  // Central impact structure and a recessed wet-weather lamp.
  k.box(m.carbon,[tail-.011,.347,0],[.16,.212,.165]);
  k.box(m.inner,[tail-.096,.346,0],[.022,.176,.108]);
  if(k.distant) k.box(m.red,[tail-.109,.346,0],[.008,.13,.068]);
  else for(let j=0;j<6;j++) for(let n=-1;n<=1;n++) {
    k.box(m.red,[tail-.109,.284+.025*j,n*.029],[.008,.017,.021]);
  }
  return { tip, tipH, breadth, roof, finTop, end, peak, wing };
}

function rearPod(k,{tail,p2},s) {
  const {m,surface,tube,rod}=k;
  // A flared trailing lip tied into the rear fender and the central deck.
  const brow=(u,t)=>{
    const f=.09+.82*u;
    return [tail+.16-.203*t,.515+.075*(1-t)**2-.053*u**6+.015*t,s*f];
  };
  surface(m.trim,36,8,brow);
  surface(m.carbon,36,3,(u,t)=>{
    const [x,y,z]=brow(u,1);
    return [x+.05*t,y-.068*t,z];
  });
  tube(m.accent,Array.from({length:37},(_,j)=>brow(j/36,1)),.004);
  const socket=(u,v,d=0)=>[tail-.018-d,.363+.102*v+.014*u,s*(.689+.192*u+.019*v)];
  aperture(k,socket,m.carbon,m.black,.092,.414);
  for(let j=0;j<5;j++) {
    surface(m.mesh,15,3,(u,v)=>socket((u-.5)*1.681,-.684+.321*j+.085*v,.009+.019*v));
  }
  const lamp=(u,v,d=0)=>[tail-.045-d+.02*u**4,.471-.025*u**3+.03*v,s*(.503+.397*u)];
  surface(m.inner,40,5,(u,v)=>lamp(u,2*v-1));
  surface(m.garnet,40,5,(u,v)=>lamp(u,1.61*v-.805,.006));
  tube(m.red,Array.from({length:34},(_,i)=>lamp(i/33,.31,.011)),.006);
  if(!k.low) for(let j=0;j<18;j++) {
    surface(m.red,3,2,(u,v)=>lamp((j+.119+.661*u+.184*v)/18,-.609+.527*v,.013));
  }
  // A second vertical marker wraps the outboard trailing edge.
  const outer=lamp(.983,0,.008);
  const tip=[outer[0],p2?.326:.304,s*.899];
  rod(m.garnet,outer,tip,.018,.013);
  rod(m.red,[outer[0]-.013,outer[1],outer[2]],[tip[0]-.013,tip[1],tip[2]],.006);
  const bay=(u,v,d=0)=>[tail-.011-d,.392+.121*v,s*(.284+u*.187)];
  aperture(k,bay,m.mesh,m.inner,.068,.429);
  const z=s*(p2?.319:.349),y=.415;
  exhaust(k,tail-.093,y,z,.062);
  if(k.distant) {
    // The silver rims stand out against the dark rear grille.
    k.add(m.metal,new RingGeometry(.052,.064,8).rotateY(-PI/2).translate(tail-.098,y,z));
    return;
  }
  rod(m.metal,[tail-.076,y,z],[tail-.012,y,z],.065,.082,32);
  tube(m.chrome,Array.from({length:32},(_,j)=>[tail-.097,
    y+.059*cos(j*PI/16),z+.059*sin(j*PI/16)]),.003,true);
  if(!k.low) {
    for(let j=0;j<4;j++) rod(m.mesh,bay(-.748+j*.202,-.706,.012),bay(-.748+j*.202,.721,.012),.004);
    rod(m.metal,[tail-.05,.258,s*.729],[tail-.022,.416,s*.899],.006);
    for(const f of [.13,.81]) rod(m.metal,brow(f,.783),brow(f,.783).map((x,i)=>x+(i===1?.005:0)),.006,.006,6);
  }
}
