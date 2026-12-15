// 2023 720S GT3 EVO. Dimensions in metres, +X forward. The visual axles
// straddle the original simulation centres by 2 mm. Keep the handling tune.
import {abs,clamp,cos,mix,PI,sections,sides,sin} from '../surfaces.js';
import {aperture,cabin} from '../cabin.js';
import {coachwork,ease,join,line} from './skin.js';
import {evoFront,socketDepth} from './mclaren-front.js';
import {evoRear} from './mclaren-rear.js';

const arc=t=>1-Math.sqrt(1-clamp(t)**2);
const bell=t=>Math.exp(-t*t);

export function evoShell(a,b) {
  const splitter=a+1.155, nose=splitter-.079, tail=-b-.813;
  const roof=[1.003,.194,-.423,-1.338,.736,1.181,.756,.514];
  // Centreline, bonnet valley, fender crown, shoulder, beam/2, crown Z.
  // The narrow section above the sill is hollowed below, independently
  // of the continuous shoulder running from the headlamp to the rear hub.
  const shape=sections([
    [tail,.798,.798,.818,.718,1.004,.756],
    [-1.94,.813,.816,.826,.731,1.009,.752],
    [-1.83,.824,.828,.831,.733,1.015,.745],
    [-1.54,.839,.842,.852,.753,1.019,.795],
    [-b,.853,.86,.866,.762,1.020,.829],
    [-.91,.847,.852,.852,.742,1.013,.825],
    [-.61,.813,.817,.829,.713,.983,.818],
    [-.29,.777,.784,.793,.676,.94,.798],
    [.28,.753,.751,.734,.609,.927,.766],
    [.73,.74,.737,.713,.583,.937,.757],
    [1.01,.728,.713,.747,.634,.975,.777],
    [1.28,.697,.671,.776,.699,1.009,.812],
    [a,.66,.628,.783,.72,1.020,.82],
    [1.74,.621,.587,.765,.689,1.018,.825],
    [1.96,.574,.553,.712,.603,1.013,.834],
    [2.16,.527,.513,.644,.501,1.009,.849],
    [2.34,.472,.459,.548,.419,1.005,.834],
    [2.49,.413,.406,.424,.344,1.001,.811],
    [2.567,.379,.37,.353,.312,.998,.777],
    [nose,.355,.348,.328,.289,.997,.767],
  ]);
  const width=x=>shape(x)[4], edge=x=>shape(x)[3];
  const bottom=x=>.08+.17*ease((-b-.36-x)/.452);
  const sweep=(x,u)=>{
    const t=x>0?clamp((x-a-.36)/(nose-a-.36)):clamp((-x-b-.36)/.453);
    return x+t*t*(2-t)*(x>0?-.118*u*u-.266*arc(u*u):.063*u*u+.115*arc(u*u));
  };
  // The radiator exits through a single wide, radiused duct. Define the
  // painted ramp in the mould so the outlet lip and the grille follow it.
  const vent=(x,z)=>{
    const v=(x-1.246-.068*z*z)/.486;
    const u=abs(z)/(.423-.059*clamp(v));
    return ease((1-u)/.103)*ease(v/.143)*ease((1-v)/.66);
  };
  function deck(x,z,d=0) {
    const [centre,inner,crown,y0,w,peak]=shape(x), u=clamp(abs(z)/w);
    const seam=.32+.215*ease((nose-x)/1.47);
    let y=u<seam?mix(centre,inner,ease(u/seam)):mix(inner,crown,ease((u-seam)/(peak-seam)));
    y-=(crown-y0)*arc((u-peak)/(1-peak));
    y-=.012*bell((u-seam)/.062)*ease((x-1.16)/.36)*ease((nose-x)/.22);
    if(x>1.24 && x<1.79) y-=.109*vent(x,z);
    const well=ease((roof[0]+.171*(1-u*u)-x)/.146)*ease((x+.62)/.192)
      *ease((roof[6]+.001-abs(z))/.065);
    return [sweep(x,u),y-.569*well-(x>1.94?socketDepth(x,z):0)+d,z];
  }
  function flank(x,y,s,d=0) {
    const t=clamp((edge(x)-y)/(edge(x)-bottom(x)));
    const door=ease((x+b-.363)/.455)*ease((a-.36-x)/.329);
    const channel=bell((y-.39+.055*x)/.168);
    const fold=ease((.094+.706*(.343-y)-x)/.144);
    const depth=door*(.067*t+.128*channel+.055*bell((y-.208)/.077)
      -.085*fold*channel)*ease(t/.182);
    const noseRoll=ease((x-1.89)/.675);
    return [sweep(x,1)-noseRoll*.032*t,y,s*(width(x)+d-depth-(.009+.031*noseRoll)*t*t)];
  }
  const mouth=z=>.319-.032*abs(z)**2, chin=()=>.08;
  const exit=z=>.496-.204*ease((abs(z)-.584)/.318);
  return {evo:true,deck,width,edge,bottom,sweep,flank,roof,nose,tail,splitter,mouth,chin,exit,opening:.822};
}

// Tapered racing mirrors. The glass in index.js shares the housing's
// widest section and faces the driver across a thin rubber return.
function mirrors(k,spec,{deck}) {
  const {m,surface,tube,loft}=k;
  const x=.853,y=.844,z=1.044;
  spec.mirror=[x-.069,y,z];
  spec.curvedMirrors=true;
  for(const s of sides) {
    const root=deck(x+.078,.819*s);
    surface(m.carbon,24,14,(u,v)=>{
      const a=2*PI*v;
      return [mix(root[0],x+.012,u)+(.032-.012*u)*cos(a),
        mix(root[1]-.006,y-.03,u)+.024*sin(PI*u)+.009*sin(a),
        s*mix(.812,z-.016,u)];
    });
    const housing=loft(m.inner,[
      [x-.065,y-.048,y+.048,.109,z,.48],[x-.034,y-.055,y+.056,.119,z,.56],
      [x+.038,y-.05,y+.052,.115,z-.006,.697],[x+.112,y-.024,y+.017,.055,z-.039,.86],
      [x+.125,y-.013,y-.005,.019,z-.047,.937],
    ],s,34,32);
    surface(m.accent,33,18,(u,v)=>{
      const [a,b,c]=housing(x-.063+.186*u,(v-.5)*3.57);
      return [a,b+.002,c+.003*s*(2*v-1)];
    });
    tube(m.carbon,line(38,t=>housing(x-.065,t*PI*2)),.004);
  }
}

function sidesAndSills(k,spec,h) {
  const {m,surface,tube,rod}=k, {a,b,livery}=spec;
  for(const s of sides) {
    const side=(x,y,d=.004)=>h.flank(x,y,s,d);
    // Cutback behind each front arch. The top blade returns into the door
    // and the outboard vane fairs the bottom of the tyre into the floor.
    const slot=(u,v,d=.005)=>{
      const y=.101+.477*v, lip=.759+.329*ease(v);
      return side(mix(lip-.054,1.155,u),y,d);
    };
    surface(m.black,25,22,slot);
    surface(m.carbon,23,6,(u,v)=>slot(u,.725+.083*v,.009+.03*v));
    const fin=(u,v,d=0)=>{
      const [x,y,z]=slot(.15+.85*u,.972*v);
      return [x,y,s*mix(abs(z)+.008,1.011-.015*u-.046*v,v<.63?1:ease((1-v)/.37))+s*d];
    };
    surface(m.carbon,24,24,fin);
    join(k,m.carbon,24,t=>fin(0,t),t=>slot(.15,t*.972),8);
    if(!k.clay) surface(m.accent,6,21,(u,t)=>fin(.096*u,t,.003));
    const sill=(u,t,d=0)=>{
      const x=mix(-b+.372,a-.37,u);
      const y=.066+.061*t+.056*(1-u)**3*t;
      return [x,y,s*(1.012-.012*t+.006*sin(t*PI)+d)];
    };
    surface(m.carbon,44,9,sill);
    join(k,m.carbon,64,u=>sill(u,1),u=>{
      const [x,y]=sill(u,1); return side(x,y+.028,-.02);
    },7);
    if(!k.clay) surface(m.accent,44,3,(u,t)=>sill(u,.04+.107*t,.002));
    // Low brake duct under the diagonal return on the dihedral door.
    const vent=(u,t,d=0)=>side(-.055+.319*u+.07*t,.187+.05*t-.036*u,.007+d);
    aperture(k,vent,m.carbon,m.black,.086,.58);
    if(!k.low) for(let j=0;j<5;j++) rod(m.mesh,vent(-.53+.17*j,-.82,.004),vent(-.414+.17*j,.67,.005),.003);
    const seam=(u,t)=>side(.069-.345*t+.108*t*t+.98*u,.159+t*(.506-.091*u),.01);
    tube(m.inner,line(32,u=>seam(0,u)),.0023);
    tube(m.inner,line(38,u=>seam(u,0)),.0023);
    tube(m.inner,line(25,t=>seam(1,t)),.0023);
    if(!k.low) {
      for(const x of [-.733,1.087]) {
        const lug=(u,t,d)=>side(x+.013*u,.258+.047*t,.004+d);
        aperture(k,lug,m.metal,m.black,.13,.49);
      }
      for(const x of [-b,a]) {
        // Parallel pressure relief slots over each wheel house.
        for(let j=0;j<6;j++) {
          const gill=(u,t,d=0)=>h.deck(x-.195+j*.068+.036*u+.035*t,s*(.753+.179*t),.004+d);
          surface(m.black,6,19,gill);
          surface(m.carbon,5,19,(u,t)=>gill(u*.53,t,.012*u*sin(PI*t)));
        }
      }
    }
    if(k.clay) continue;
    if(livery===1 || livery===2) {
      // Launch split runs over the shoulder, across the intake and into
      // the lower air guide. Other finishes carry a smaller speed stripe.
      surface(m.paint,43,34,(u,v)=>{
        const x=mix(-.401,.539-.931*v,u);
        return side(x,.102+.577*v,.009);
      },s>0);
      if(livery===2) surface(m.accent,10,36,(u,v)=>{
        const y=.114+.552*v; return side(.544-.906*v+.066*u,y,.009);
      });
    } else {
      const band=(u,v,d=0)=>side(mix(-.771,.997,u),.174+.324*(1-u)**1.55+.125*v,.006+d);
      surface(m.trim,64,12,band);
      surface(m.accent,64,4,(u,v)=>band(u,.983+.153*v,.002));
      surface(m.accent,64,7,(u,v)=>{
        const x=mix(1.09,2.54,u);
        return h.deck(x,s*(.575-.284*u+.092*v),.005);
      });
    }
    if(!k.low) {
      k.graphic((g,w,h)=>{
        g.fillStyle='#111419';g.fillRect(0,0,w,h);
        g.fillStyle='#fff';g.fillRect(0,.183*h,w,.817*h);
        g.textAlign='center';g.textBaseline='middle';
        g.font='bold 95px Arial';g.fillText('GT   PRO',w*.5,h*.096);
        g.fillStyle='#101217';g.font='italic 900 640px Arial';g.fillText(k.number,w*.477,h*.619,w*.958);
      },(u,t)=>side(-.402+s*(u-.5)*.319+.064*(1-t),.284+.336*t,.017),1,24,26);
      k.label('Sablewick Swift',(u,t)=>side(.382+s*(u-.5)*.49,.426+.084*t-.034*s*(.5-u),.012),'#fff',5.8,.79);
    }
  }
}

export function buildEvo(k,spec) {
  spec.a=1.518;spec.b=1.178;
  const h=evoShell(spec.a,spec.b),{m}=k;
  if(!k.low && k.racing) {
    for(const mat of [m.paint,m.trim]) mat.defines.APX_CLOSE_PAINT=1;
  }
  m.glass.opacity=.81;
  m.glass.metalness=.38;
  m.cover.opacity=.054;
  m.carbon.color.set(0x33363b);
  m.carbon.roughness=.35;
  m.mesh.color.set(0x424650);
  m.pan=m.carbon.clone();m.pan.roughness=.74;m.pan.color.set(0x171921);
  m.enamel=m.rubber.clone();m.enamel.color.set(0xdf181a);
  k.own.add(m.enamel);
  const split=!k.clay && (spec.livery===1 || spec.livery===2);
  coachwork(k,spec,h,split?-.402:null);
  k.box(m.inner,[.07,.244,0],[1.565,.052,1.42]);
  k.box(m.black,[.789,.418,0],[.088,.42,1.372]);
  k.box(m.black,[-.526,.525,0],[.102,.553,1.344]);
  cabin(k,spec,h.roof,h.deck);
  mirrors(k,spec,h);
  sidesAndSills(k,spec,h);
  evoFront(k,spec,h);
  evoRear(k,spec,h);
  return h;
}
