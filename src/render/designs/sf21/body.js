// Scuderia Ferrari SF21, 2021 launch specification. X increases towards
// the front of the car. All stations use the game's 3.60 m axle spacing.
import {PI,cos,sin,mix,clamp,abs,sections,sides,signedPow} from '../surfaces.js';
import * as T from 'three';
import {markings,haloFinish} from './markings.js';
import {noseWing,rearWing} from './wings.js';
import {floor,gear} from './floor.js';

const line=(n,point)=>Array.from({length:n+1},(_,i)=>point(i/n));
const blend=(a,b,f)=>a.map((x,i)=>mix(x,b[i],f));
const ease=t=>clamp(t)**2*(3-2*clamp(t));
const power=signedPow;

function chassis(k,spec,decal) {
  const {m,loft,tube,surface,rod}=k;
  const x=spec.a;
  // The wide upper nose turns under into two arches, leaving the central
  // crash structure and the two front wing pylons visible in front view.
  const profile=sections([
    [-2.18,.198,.387,.089,.48],[-1.6,.121,.448,.154,.57],
    [-.702,.095,.514,.259,.51],[-.182,.088,.642,.325,.42],
    [.252,.077,.655,.322,.39],[.904,.085,.637,.277,.39],
    [1.221,.195,.632,.222,.36],[1.6,.26,.615,.185,.38],
    [1.914,.261,.607,.158,.33],[2.06,.25,.564,.151,.39],
    [2.365,.222,.438,.156,.46],[2.71,.172,.325,.161,.45],
    [2.861,.141,.282,.153,.49],[2.931,.134,.246,.109,.59],
    [3.014,.135,.218,.077,.57],[3.049,.15,.201,.062,.79],
    [3.066,.166,.19,.041,.92],[3.069,.178,.179,.005,.98],
  ]);
  const mono=(x,a)=>{
    const [base,top,w,e]=profile(x);
    const z=w*power(sin(a),e);
    const camber=.5+.5*power(cos(a),e);
    const y=mix(base,top,camber);
    const well=ease((.858-x)/.113)*ease((x-.005)/.136)*ease((.231-abs(z))/.049);
    const arch=ease((x-2.625)/.26)*ease((abs(z)-.059)/.046)*ease((3.023-x)/.098);
    return [x,y-.292*well*ease((y-.366)/.27)+arch*(.094-.078*camber),z];
  };
  for(const [a,b,n] of [[-2.18,1.86,112],[1.86,2.712,38],[2.712,3.069,50]])
    surface(m.paint,n,64,(u,v)=>mono(mix(a,b,u),2*PI*v));
  loft(m.carbon,[[-1.8,.102,.324,.147],[-.77,.082,.31,.306],[.647,.052,.295,.334],[1.184,.108,.218,.203]],1,30,24);
  if(!k.low) {
    for(const a of [1.027,1.735,2.048,2.804]) tube(m.inner,line(30,t=>mono(a,(t-.5)*4.75)),.0016);
    for(const a of [1.27,1.89]) {
      const p=mono(a,0);
      rod(m.inner,p,[a-.01,p[1]+.131,0],.004,.002);
      k.oval(m.carbon,p,[.019,.009,.01]);
      for(const h of [.091,.132]) rod(m.mesh,[a-.01,p[1]+h,0],[a+.044,p[1]+h,0],.0025);
    }
    for(const s of sides) for(let i=0;i<3;i++) {
      const a=x-.036+.036*i, z=s*(.132+.012*i);
      tube(m.paint,[[a,.543,z],[a,.604,z],[a,.626,z+s*.012],[a+.028,.631,z+s*.041]],.007);
    }
  }
  // Orthogonal projection across the crown avoids a pinched wordmark
  // at the centreline of the square-section nose.
  const top=(x,z)=>{
    const [,,w,e]=profile(x);
    const p=mono(x,Math.asin(power(Math.max(-.99,Math.min(.99,z/w)),1/e)));
    p[1]+=.0018;return p;
  };
  for(const [key,a,b,w] of [['flag',2.822,3.042,.032],['nose',2.568,2.793,.193],
    ['shell',2.337,2.561,.237],['number',2.045,2.316,.256],['mark',1.545,1.806,.15],
    ['team',1.076,1.157,.309]]) decal(key,(u,v)=>key==='team'?top(mix(a,b,v),(u-.5)*w):top(mix(b,a,v),(.5-u)*w),24,14);
  for(const s of sides) {
    const side=(a,w,y,h)=>(u,v)=>{
      const x=a+(u-.5)*s*w;
      const [lo,hi,,e]=profile(x);
      const p=mono(x,Math.acos(power(Math.max(-.99,Math.min(.99,2*(y+(v-.5)*h-lo)/(hi-lo)-1)),1/e))*s);
      p[2]+=.0015*s;return p;
    };
    decal('shield',side(.983,.152,.49,.181));
    const badge=side(1.486,.17,.51,.136);
    decal('mark',(u,v)=>badge(s>0?u:1-u,v));
    decal('kasp',(u,v)=>{
      const x=2.592+.397*s*(u-.5);
      const [,,,e]=profile(x);
      const p=mono(x,s*Math.acos(power(-.227+.517*v,1/e)));
      p[2]+=.002*s;return p;
    });
  }
  return mono;
}

function cockpit(k,spec,decal) {
  const {m,loft,rod,tube,oval,plate,box}=k;
  box(m.black,[.43,.366,0],[.831,.035,.41]);
  loft(m.inner,[[-.136,.46,.734,.141],[-.012,.416,.762,.197],[.118,.458,.742,.19],[.187,.454,.562,.148]],1,24,24);
  loft(m.inner,[[.751,.36,.62,.158],[.813,.379,.635,.227],[.858,.431,.62,.202]],1,16,20);
  rod(m.carbon,[.71,.63,0],[.83,.567,0],.032,.041);
  const rails=[];
  if(!k.racing && !k.onboard){
    plate(m.carbon,[[.703,.573],[.735,.572],[.752,.695],[.722,.694]],0,.28);
    for(const s of sides) oval(m.rubber,[.725,.634,s*.128],[.027,.073,.023]);
  }
  for(const s of sides) {
    const rim=loft(m.paint,[[-.36,.418,.681,.092,.199,.66],[-.12,.453,.783,.114,.198,.54],
      [.105,.491,.738,.081,.235,.52],[.36,.505,.68,.062,.262,.48],
      [.642,.493,.654,.051,.246,.57],[.781,.521,.659,.057,.192,.68],[.866,.537,.652,.042,.121,.68]],s,49,30);
    decal('mille',(u,v)=>rim(.248+(u-.5)*s*.279,1.403-.693*v));
    decal('ray',(u,v)=>rim(-.052+(u-.5)*s*.172,.924-.65*v));
    loft(m.inner,[[.042,.41,.713,.048,.17],[.243,.368,.678,.031,.204],
      [.61,.382,.651,.023,.213],[.753,.414,.638,.042,.177],[.818,.453,.634,.058,.128]],s,34,20);
    tube(m.inner,[[.041,.718,.169*s],[.194,.681,.207*s],[.45,.656,.216*s],[.633,.639,.214*s],[.8,.63,.122*s]],.017);
    // Halo uprights curve in towards the two rear mounting pads. A
    // separate tapered centre fairing keeps the driver's sight line narrow.
    const hoop=[[.896,.939,0],[.851,.937,.145*s],[.722,.916,.239*s],[.54,.89,.273*s],
      [.279,.84,.268*s],[.14,.819,.251*s],[.095,.789,.246*s]];
    if(k.low || k.clay) tube(m.carbon,hoop,.029,false,38);
    else rails.push(hoop);
    tube(m.paint,[hoop[5],hoop[6],[.074,.757,.246*s],[.042,.693,.247*s]],.034,false,16);
    oval(m.paint,[.06,.709,.246*s],[.101,.042,.051]);
    if(!k.low) {
      tube(m.mesh,hoop.map(([x,y,z])=>[x+.004,y+.026,z]),.003);
      rod(m.metal,[.126,.727,.26*s],[.126,.736,.26*s],.007,.007,6);
    }
    // Twin thin stays tied into both the survival cell and the pod lip.
    // Grow the glass and pod together, keeping the outboard edge and
    // the lower mounting face in place so the stays still meet the shell.
    const scale=1.1, z=.604-.11*(scale-1), y=.712+.052*(scale-1), x=.994;
    spec.mirror=[x-.042,y,z]; spec.curvedMirrors=true; spec.mirrorScale=scale;
    const pod=[[x-.037,-.047,.047,.106,z,.34],[x-.01,-.052,.052,.11,z,.43],
      [x+.039,-.047,.048,.107,z,.55],[x+.062,-.033,.042,.098,z-.008,.62],
      [x+.075,-.004,.019,.065,z-.014,.76]];
    loft(m.paint,pod.map(([at,lo,hi,w,c,e])=>[at,y+lo*scale,y+hi*scale,w*scale,c,e]),s,20,28);
    const edge=line(38,t=>[x-.038,y+.043*scale*power(cos(2*PI*t),.38),s*(z+.1*scale*power(sin(2*PI*t),.38))]);
    tube(m.inner,edge,.003);
    tube(m.paint,[[.853,.595,.241*s],[.902,.666,.29*s],[.946,.669,.38*s],[.994,.67,.577*s]],.009);
    tube(m.paint,[[.718,.61,.665*s],[.812,.644,.674*s],[.98,.664,.67*s],[1.002,.69,.666*s]],.007);
    k.surface(m.paint,19,10,(u,v)=>[.897+.104*u+.035*v,.665+.007*sin(PI*u)+.014*(1-v)**3,
      s*(.267+.323*v)]);
    decal('mission',(u,v)=>[x+.072,y+.006+.046*(v-.5),s*z+.16*(.5-u)]);
  }
  if(rails.length) {
    const pts=[...rails[0].reverse(),...rails[1].slice(1)];
    const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));
    const frames=new Map();
    k.surface(haloFinish(),96,24,(u,v)=>{
      if(!frames.has(u)) {
        const t=path.getTangentAt(u), inward=new T.Vector3(-t.z,0,t.x).normalize();
        frames.set(u,[path.getPointAt(u),inward,inward.clone().cross(t)]);
      }
      const [p,n,up]=frames.get(u), a=2*PI*(v-.25);
      return p.clone().addScaledVector(n,.029*cos(a)).addScaledVector(up,.029*sin(a)).toArray();
    });
  }
  k.surface(m.carbon,27,20,(u,v)=>{
    const swell=u**9, a=2*PI*v;
    return [.933-.036*u+(.027+.018*swell)*cos(a),.65+.292*u,(.009+.021*swell)*sin(a)];
  });
  loft(m.paint,[[.867,.614,.65,.036],[.927,.619,.691,.029],[.985,.619,.658,.021]],1,18,16);
  spec.driverEye=[.306,.812,0]; spec.pod=[-.036,1.158,0];
}

function engineCover(k,spec,decal) {
  const {m,loft,plate,rod,tube,surface}=k;
  // Tall narrow spine growing from a broad lower cowling, with scalloped
  // shoulders around the two cooling exits beside the exhaust.
  const profile=sections([
    [-1.89,.305,.535,.196,.066],[-1.56,.247,.584,.206,.049],[-1.15,.175,.702,.261,.048],
    [-.753,.174,.829,.315,.081],[-.42,.198,.933,.316,.098],[-.152,.276,1.003,.289,.109],
    [-.04,.481,1.009,.212,.108],[.043,.641,.976,.131,.092],[.064,.66,.758,.088,.042]]);
  for(const s of sides) {
    const skin=(x,t)=>{
      const [lo,hi,w,spine]=profile(x);
      const y=mix(lo,hi,t);
      const z=(spine+(w-spine)/(1+Math.exp((y-.646-.065*x)*16)))*Math.sqrt(clamp((1-t)*8));
      return [x,y,s*z];
    };
    surface(m.paint,84,42,(u,v)=>skin(mix(-1.89,.064,u),v));
    surface(m.inner,24,7,(u,v)=>blend(skin(-1.89,u),[-1.795,.424,0],v));
    decal('green',(u,v)=>{
      const x=-.518+.532*(u-.5)+.023*(1-v), y=.605+.353*v;
      const [lo,hi]=profile(x);
      const p=skin(x,clamp((y-lo)/(hi-lo)));
      return [x,y,s*Math.max(.012,abs(p[2])+.002)];
    },28,52);
    decal('shell',(u,v)=>skin(-.137+.077*s*(u-.5),.728+.114*v));
    decal('number',(u,v)=>[-1.353+.295*s*(u-.5),.656+.183*v,s*.012]);
    if(!k.low) {
      rod(m.black,[-.148,.948,.052*s],[-.148,.948,.177*s],.024,.02);
      rod(m.mesh,[-.148,.948,.171*s],[-.148,.948,.18*s],.015);
      tube(m.inner,line(24,t=>skin(-1.77+t*.81,.851)),.002);
    }
  }
  plate(m.paint,[[-1.852,.513],[-1.864,.682],[-1.117,.99],[-.45,.99],
    [-.294,.906],[-.461,.734],[-1.05,.559],[-1.551,.51]],0,.015,.003);

  // Rounded triangular induction opening, black inner throat, camera pod.
  const inlet=(a,d)=>[.099-.038*d,.921+.098*power(cos(a),.78)*(1-d*.23),
    (.102-.03*cos(a))*power(sin(a),.82)*(1-d*.28)];
  surface(m.black,48,12,(v,u)=>inlet(2*PI*v,u));
  surface(m.black,48,5,(v,u)=>blend(inlet(2*PI*v,.47),[.077,.92,0],u));
  tube(m.paint,line(48,t=>inlet(t*2*PI,0)),.012);
  tube(m.carbon,line(48,t=>inlet(t*2*PI,.09)),.006);
  rod(m.mesh,[.092,.911,-.092],[.092,.911,.092],.004);
  rod(m.carbon,[-.092,.994,0],[-.092,1.096,0],.021,.014);
  loft(m.carbon,[[-.174,1.085,1.101,.103],[-.125,1.074,1.115,.128],
    [-.048,1.077,1.113,.12],[-.034,1.087,1.106,.086]],1,15,18);
  for(const z of [-.06,.06]) rod(m.inner,[-.107,1.1,z],[-.119,1.133,z],.006,.003);
}

function pods(k,spec,decal) {
  const {m,surface,tube}=k;
  // Section rows define centre, half width, sill and shoulder. The scoop
  // tapers into a high rectangular mouth above the deep front undercut.
  const section=sections([
    [-1.736,.174,.057,.326,.45],[-1.4,.201,.119,.242,.477],
    [-1.02,.276,.185,.194,.507],[-.601,.357,.254,.129,.564],
    [-.216,.433,.314,.123,.603],[.139,.479,.318,.13,.633],
    [.393,.495,.289,.221,.644],[.548,.494,.269,.348,.652],
    [.663,.514,.239,.409,.648],[.743,.493,.202,.427,.643]]);
  for(const s of sides) {
    const hull=(x,t,bias=0)=>{
      const [c,w,lo,hi]=section(x);
      const scoop=ease((x-.43)/.313);
      const a=power(sin(t),.689-.249*scoop), b=power(cos(t),.68-.268*scoop);
      const notch=(.125-.08*scoop)*ease((x+.88)/1.26)*(1-b)**2*.25;
      return [x+(.054*b-.061*a)*ease((x-.32)/.423),
        mix(lo,hi,.5+.5*b)-.024*a*a+.012*a*b+bias*b,
        s*(c+a*w-notch+a*bias)];
    };
    surface(m.inner,32,7,(u,v)=>blend(hull(-1.736,u*2*PI),[-1.68,.386,s*.173],v));
    surface(m.paint,86,52,(u,v)=>hull(mix(-1.736,.743,u),2*PI*v));
    const lip=(t,f)=>blend(hull(.743,2*PI*t),[.492,.516,.472*s],f);
    surface(m.carbon,56,8,(v,u)=>lip(v,u*.18));
    surface(m.black,56,8,(v,u)=>lip(v,.18+.82*u));
    tube(m.paint,line(52,t=>lip(t,0)),.006);
    tube(m.carbon,line(20,t=>lip(.317+.366*t,0)),.009);
    if(!k.low) for(let i=0;i<5;i++) {
      const z=s*(.364+.058*i);
      k.rod(m.inner,[.628,.452,z],[.628,.596,z],.0025);
    }
    surface(m.carbon,48,8,(u,v)=>hull(mix(-1.301,.395,u),2.06+.695*v,.002));
    const patch=(key,x,w,top,base)=>decal(key,(u,v)=>{
      const h=mix(base,top,v);
      return hull(x+(u-.5)*w*s,Math.acos(power(h,1/.68)),.003);
    },28,16);
    patch('shell',.108,.327,.772,-.56);
    patch('ups',-.215,.196,.35,-.501);
    patch('ray',-.691,.524,.88,-.267);
    patch('partners',-.265,1.108,-.63,-.91);
    // Place the wordmark on the shallow outer shoulder, clear of the
    // squared-off crown where angular coordinates stretch the letters.
    decal('mission',(u,v)=>hull(.306+.382*s*(u-.5),.427+(.5-v)*.217,.004));
  }
}

export function sf21(k,spec) {
  const {m}=k;
  if(!k.clay) {
    m.paint.roughness=.389; m.paint.metalness=.145;
    if(!k.low) m.paint.clearcoat=.175;
    m.trim.color.set(0x460f19); m.trim.roughness=.417;
  }
  m.carbon.roughness=.36;
  const decal=markings(k);
  const mono=chassis(k,spec,decal);
  cockpit(k,spec,decal);
  engineCover(k,spec,decal);
  pods(k,spec,decal);
  gear(k,spec,mono,decal);
  floor(k,spec,decal);
  noseWing(k,spec,decal);
  rearWing(k,spec,decal);
  spec.lampAt=[3.063,.173,.065];
}
