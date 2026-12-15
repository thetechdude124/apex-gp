import { astonMark } from './studies/aston.js';
import { mix, sin, cos, PI, sides, clamp, canvasMap } from './surfaces.js';
import { wordmark, ferrariStripes } from './296/paint.js';
import { amgMark } from './amg/identity.js';
import { mclarenMark, porscheMark, stripes } from './studies/markings.js';
import { windscreen } from './cockpit/windscreen.js';
import { wordmark as cadillacMark } from './cadillac/graphics.js';

const frontEdge=v=>.975-.037*(2*v-1)**6;

// Fine, non-reflective flock on the Vantage scuttle. Seed the grain once
// per cabin so it stays put in the reflections and across showroom views.
function dashCloth(rubber) {
  const cloth=rubber.clone();
  cloth.map=canvasMap(1024,256,(g,w,h)=>{
    const frame=g.createImageData(w,h);
    let seed=95;
    for(let i=0;i<frame.data.length;i+=4) {
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      const y=26+(seed>>>28);
      frame.data[i]=y; frame.data[i+1]=y+2; frame.data[i+2]=y+6; frame.data[i+3]=255;
    }
    g.putImageData(frame,0,0);
  });
  cloth.color.set(0xffffff);
  cloth.roughness=.97;
  cloth.metalness=0;
  cloth.emissiveMap=cloth.map;
  cloth.emissive.setScalar(.22);
  return cloth;
}

// A pillar and screen share their boundary curve. Front-facing glass lets the
// driver's camera see out without rendering an extra dark surface over the road.
export function cabin(k,spec,roof,deck) {
  const {surface, tube, rod, oval, loft, m, label}=k;
  const cad=spec.id==='proto1';
  const {id,study}=spec, proto=spec.family==='prototype';
  const [baseFront,front,back,baseRear,belt,height,width,cap]=roof;
  const ferrari=id==='volante';
  const evo=id==='marlow' && study;
  const roofPaint=evo && (spec.livery===1 || spec.livery===2)?m.trim:m.paint;
  const amg=id==='mercedes';
  const mid=id==='marlow'||id==='volante', p=id==='falke', rsr=p && study, am=id==='ashford' && study;
  const crown=cad ? .059 : proto ? .085 : .056, arch=cad ? .033 : proto ? .078 : .055;
  const top=(u,t,off=0)=>[
    mix(back-.114*(1-t*t),front+.087*(1-t*t),u),
    height-(rsr?.036:.043)*(2*u-1)**2-crown*t*t+off,
    t*(cap+.021*sin(PI*u)),
  ];
  const foot=deck ? deck(baseRear,width)[1]-.006 : belt+.058;
  const side=(s,u,v)=>{
    const xt=top(u,s);
    const bulge=sin(v*PI);
    return [
      mix(mix(baseRear,baseFront,u),xt[0],v)+.049*bulge*(2*u-1),
      mix(belt+(foot-belt)*(1-u)**2,xt[1],v)+(rsr?.028+.037*u:p?.021+.023*u:arch)*bulge,
      s*mix(width+.026*sin(u*PI),Math.abs(xt[2]),v)+s*.038*bulge,
    ];
  };
  const window=(f,t,v,off=0)=>{
    const edge=side(1,f,v);
    // Bind the bottom seam of the fastback to the measured deck. Let
    // its correction die out smoothly before the top edge of the pane.
    const bow=1-t*t;
    const fillet=deck && !f ? (deck(baseRear-.211*bow,width*t)[1]-.006-foot-.031*bow)*(1-v)**2 : 0;
    return [
      edge[0]+(f?1 : -1)*(1-t*t)*mix(proto ? .272 : .211,f ? .087 : .114,v)+(f?off:-off),
      edge[1]+fillet+bow*mix(.031,crown,v)+off-
        (!f && mid ? (ferrari?.049:.108)*(1-t*t)*sin(v*PI)**2 : 0),
      edge[2]*t,
    ];
  };
  surface(am?m.carbon:roofPaint,32,36,(u,v)=>top(u,v*2-1));
  const roofStripe=(z,t)=>top(t,z/(cap+.021*sin(PI*t)),.002);
  if(amg && !k.clay) {
    for(const s of sides) for(const [mat,w,d] of [[m.accent,.274,.021],[m.trim,.312,.153]]) {
      surface(mat,34,7,(u,v)=>top(u,s*(w+v*d)/(cap+.021*sin(PI*u)),.003));
    }
  } else if(study && !amg && !evo) stripes(k,spec,roofStripe,32);
  if(ferrari) ferrariStripes(k,spec.livery,roofStripe,32);
  surface(m.glass,44,20,(u,v)=>window(1,u*2-1,v),true);
  if(!proto && !k.low) {
    const mount=(u,v)=>window(1,-.324+.044*u,(rsr || evo ? .839 : amg ? .791 : am ? .78 : .708)+.034*v,-.004);
    surface(m.inner,8,6,mount);
    spec.mirrorMount=mount(.5,.5);
  }
  // Trim real apertures out of the roof shell. The four bands use the
  // glazing's own edges so no pane continues underneath a pillar.
  const pane=(point,l,r,b,t,flip=false,perimeter=.011)=>{
    const edge=(u,v)=>point(mix(l(v),r(v),u),v);
    const at=(u,v)=>edge(u,mix(b,t,v));
    surface(roofPaint,43,7,(u,v)=>point(u,b*v));
    surface(roofPaint,43,7,(u,v)=>point(u,mix(t,1,v)));
    surface(roofPaint,15,24,(u,v)=>point(l(mix(b,t,v))*u,mix(b,t,v)));
    surface(roofPaint,15,24,(u,v)=>point(mix(r(mix(b,t,v)),1,u),mix(b,t,v)));
    surface(m.glass,44,24,at,flip);
    for(const f of [0,1]){
      tube(m.inner,Array.from({length:26},(_,i)=>at(f,i/25)),perimeter);
      tube(m.inner,Array.from({length:36},(_,i)=>at(i/35,f)),perimeter);
    }
    return at;
  };
  const rear=(u,v)=>window(0,2*u-1,v);
  if(ferrari) {
    // A short rear screen between the flying buttresses, with a dark
    // engine deck and cooling slots in the lower shoulders.
    surface(m.paint,52,26,rear);
    const panel=(u,v,d=0)=>window(0,u*(.741-.031*v),.053+.857*v,.012+d);
    surface(m.carbon,44,20,(u,v)=>panel(2*u-1,v));
    surface(m.lens,41,15,(u,v)=>panel((2*u-1)*.947,.504+.452*v,.003));
    for(const s of sides) for(let j=0;j<6;j++) {
      surface(m.inner,18,5,(u,v)=>panel(s*(.033+.935*u),.021+j*.074+.052*v,.009+.013*v));
    }
  } else if(evo) {
    // Recessed engine hatch between the twin buttresses.
    surface(m.paint,64,36,rear);
    const hatch=(u,t,d=0)=>window(0,(2*u-1)*(.529+.116*t),.017+.968*t,.006+d);
    surface(m.carbon,44,35,hatch);
    for(let j=0;j<7;j++) {
      const slat=(u,t,d=0)=>hatch(.061+.878*u,.053+.09*j+t*.073,.003+d);
      surface(m.black,34,4,slat);
      surface(m.mesh,33,6,(u,t)=>slat(u,.632*t,.018*(1-t)*sin(PI*u)**.4));
    }
    surface(m.lens,32,12,(u,t)=>hatch(.049+.902*u,.706+.246*t,.004));
  } else if(study && p) {
    // On the RSR the rear screen is replaced by a vented engine cover.
    surface(m.paint,54,35,rear);
    const cover=(f,t,d=0)=>window(0,f*(.672-.077*t),.035+.823*t,.005+d);
    surface(m.carbon,54,24,(u,t)=>cover(2*u-1,t));
    for(let j=0;j<4;j++) {
      const vent=(u,t,d=0)=>cover(.947*u,.908-.088*j+.032*t,.006+d);
      aperture(k,vent,m.mesh,m.black,.036,.252);
      surface(m.carbon,34,4,(u,t)=>vent((2*u-1)*.96,.462*t,.016*t+.006));
    }
  } else if(proto) {
    surface(m.paint,48,28,rear);
  } else {
    const sill=amg?.068:am?.131:study?.231:mid ? .56 : p ? .498:.338;
    const margin=v=>(amg?.093:mid ? .213:p ? .191:.132)+.036*(1-v)+.066*((v-.63)**4)*14;
    pane(rear,margin,v=>1-margin(v),sill,p?.903:.948,false,.009);
    if(am) {
      stripes(k,spec,(z,t)=>window(0,z/width,sill*t,.004),12);
      // The polycarbonate is heavily smoked. The bulkhead prevents the
      // flat painted parcel shelf showing through from the chase camera.
      surface(m.inner,35,13,(u,t)=>window(0,(u-.5)*1.45,.106+.804*t,-.029));
    }
    // A vented engine cover or a fastback deck continues below the glass.
    if(mid || p) {
      const outlet=(u,t,d=0)=>window(0,u*(mid?.588:.635)*(1-.053*t),
        mix(.055,sill-.04,t),.005+d);
      surface(m.inner,45,14,(u,v)=>outlet(u*2-1,v));
      if(p) {
        for(let j=-11;j<=11;j++) {
          surface(m.mesh,4,13,(u,v)=>outlet(j*.085+(u-.5)*.033,v,.004+.009*sin(u*PI)));
        }
        tube(m.red,Array.from({length:17},(_,i)=>outlet((i/8-1)*.169,.85,.018)),.006);
      } else {
        for(let j=0;j<6;j++) for(const s of sides) {
          surface(m.carbon,24,6,(u,v)=>outlet(s*(.04+.941*u),.017+j*.161+.113*v,.004+.016*v));
        }
      }
    }
  }
  for(const s of sides) {
    const aft=v=>cad ? .652-.126*v+.049*(2*v-1)**6 : ferrari ? .175+.046*v+.119*(1-v)**4 : evo ? .261+.054*v+.054*(2*v-1)**4 : amg ? .156+.114*v+.098*(2*v-1)**4 : am ? .211+.143*v+.072*(2*v-1)**4 : rsr
      ? .187+.075*v+.037*(2*v-1)**4+.105*(1-v)**12
      : (study ? .215 : proto ? .394 : p ? .185 : mid ? .262 : .24)+(proto?.036:.07)*v+.06*(2*v-1)**4;
    const sidePane=pane((u,v)=>side(s,u,v),aft,frontEdge,
      cad?.119:proto?.178:rsr?.061:.038,cad?.909:proto?.868:rsr?.917:.926,s<0,cad?.009:proto?.014:.012);
    for(const x of [0,1]) {
      tube(roofPaint,Array.from({length:23},(_,j)=>side(s,x,j/22)),x ? (proto?.019:.015) : (p?.009:.019));
    }
    // The sill joins the door skin even where the greenhouse is narrower.
    surface(roofPaint,44,3,(u,v)=>{
      const [x,y,z]=side(s,u,0);
      return [x,y-v*.145,z+s*v*.063];
    });
    if(!proto) {
      // The narrow division between door and quarter glass is a flush
      // rubber seal, bounded at both ends by the actual window opening.
      surface(m.inner,3,28,(u,v)=>{
        const [x,y,z]=sidePane(amg?.286-.155*v+.023*u:rsr?.344-.21*v+.029*u:.239-.067*v+.016*u,v);
        return [x,y,z+.003*s];
      });
    } else {
      for(let j=0;j<4;j++) {
        surface(m.carbon,16,4,(u,v)=>{
          const [x,y,z]=side(s,.084+.177*u,.395+.078*j+.032*v-.063*u);
          return [x,y,s*.004+z];
        });
      }
    }
    if(evo) {
      const panel=(u,v,d=0)=>{
        const [x,y,z]=side(s,.074+.235*u+.028*v,.054+(.472+.416*u)*v);
        return [x,y,s*(Math.abs(z)+.006+d)];
      };
      surface(m.carbon,24,17,panel);
      const fuel=(u,t,d)=>panel(.667+.183*u-.084*t,.391+.272*t,d);
      aperture(k,fuel,m.inner,m.mesh,.12,1);
      aperture(k,(u,t,d)=>fuel(.743*u,.743*t,.007+d),m.metal,m.chrome,.191,1);
    } else if(am) {
      const port=(u,t,d=0)=>{
        const [x,y,z]=sidePane(.111+.051*u-.059*t,.28+.209*t);
        return [x,y,z+s*d];
      };
      surface(m.carbon,12,22,(u,t)=>{
        const [x,y,z]=sidePane(.231*u,t);
        return [x,y,z+s*.005];
      });
      aperture(k,(u,t,d)=>port(u,t,d+.009),m.inner,m.black,.148,1);
      aperture(k,(u,t,d)=>port(.762*u,.762*t,d+.016),m.mesh,m.inner,.12,1);
      if(!k.low) for(const u of [.031,.19]) for(const t of [.135,.762]) {
        const [x,y,z]=sidePane(u,t);
        rod(m.metal,[x,y,z],[x,y,z+.009*s],.004);
      }
    }
    if((study || ferrari) && !k.low) {
      const glazing=(u,v,d=.007)=>{
        const [x,y,z]=sidePane(rsr?.078+.922*u:u,v);
        return [x,y,z+d*s];
      };
      if(amg) {
        // Flush quarter-window service cover on the polycarbonate panel.
        surface(m.carbon,16,20,(u,v)=>glazing((.286-.155*v)*u,v,.002));
        const hatch=(u,v,d=0)=>glazing(.103+.051*u-.058*v,.392+.207*v,.008+.28*d);
        const border=aperture(k,hatch,m.inner,m.mesh,.056,.78);
        for(let i=0;i<10;i++) rod(m.metal,border(i/10,.817,.008),border(i/10,.817,.018),.003,.003,6);
        rod(m.inner,hatch(.349,.03,.017),hatch(.349,.03,.048),.012);
        rod(m.metal,hatch(.349,.03,.048),hatch(.349,.03,.058),.004);
      }
      // Sliding vent window and the flush fasteners on the quarter light.
      const slide=[[.335,.142],[.34,.618],[.347,.662],[.568,.662],[.59,.622],[.596,.145]];
      const slidePoint=(u,v)=>glazing(ferrari ? u-.051 : u,v);
      tube(m.mesh,slide.map(([u,v])=>slidePoint(u,v)),.003,true,35);
      rod(m.inner,slidePoint(.572,.29),slidePoint(.572,.467),.0065);
      const fastenerY=rsr || ferrari || evo ? .016 : amg ? .017 : .067;
      if(evo) tube(m.rubber,Array.from({length:28},(_,j)=>glazing(j/27,fastenerY,-.003)),.0065,false,34);
      for(const u of [.046,.136,.289,.484,.666,.815,.948]) {
        rod(m.metal,glazing(u,fastenerY,evo ? -.01 : -.012),glazing(u,fastenerY,.005),.0045,.0045,8);
      }
    }
    if(cad) {
      if(!k.low && !k.clay) k.label(spec.livery===3?'Endurance  |  GTP':'PRO  |  ENDURANCE',(u,v)=>{
        const [x,y,z]=side(s,.476+s*(u-.5)*.123,.032+.121*v);
        return [x,y,z+.013*s];
      },'#e9eef6',4,.98);
      const band=(u,v)=> {
        const [x,y,z]=side(s,.377+.623*u,.169+.026*v);
        return [x,y,z+s*.005];
      };
      surface(m.accent,24,3,(u,v)=>band(.411*u,v));
      surface(m.accent,32,3,(u,v)=>{
        const [x,y,z]=side(s,.253+.747*u,.927+.069*v);
        return [x,y,z+.004*s];
      });
      if(!k.low) {
        // Project the dry-break coupling into the sloping shoulder. Keep
        // the mouth circular in profile as the roof narrows above it.
        const port=(x,y,d=0)=>{
          const v=.495+.187*y;
          const u=(x*.075-.087-mix(baseRear,back,v)+.049*sin(v*PI))/
            (mix(baseFront-baseRear,front-back,v)+.098*sin(v*PI));
          const p=side(s,u,v);
          p[2]+=s*d;
          return p;
        };
        aperture(k,port,m.black,m.chrome,.139,1);
        aperture(k,(u,v,d)=>port(.769*u,.769*v,d+.008),m.metal,m.inner,.236,1);
        aperture(k,(u,v,d)=>port(.585*u-1.99,.585*v-.386,d+.002),m.yellow,m.inner,.304,1);
        for(let i=0;i<6;i++) {
          const a=i*PI/3;
          const screw=d=>port(.87*cos(a),.87*sin(a),d);
          rod(m.inner,screw(.012),screw(.021),.0035,.0035,6);
        }
        // The side window has a small sliding panel and latch.
        const hatch=(t,d=0)=>{
          const a=t*2*PI, r=x=>Math.sign(x)*Math.pow(Math.abs(x),.27);
          const p=sidePane(.346+.295*r(cos(a)),.496+.426*r(sin(a)));
          p[2]+=s*d;
          return p;
        };
        tube(m.mesh,Array.from({length:44},(_,i)=>hatch(i/44,.004)),.0038,true);
        rod(m.inner,hatch(.91,.003),hatch(.97,.003),.008);
        for(const u of [.06,.29,.56,.8,.96]) {
          const pt=sidePane(u,.035);
          rod(m.metal,pt,[pt[0],pt[1],pt[2]+s*.006],.003,.003,6);
        }
      }
    }
    if(proto && !cad && !k.low) {
      const vent=[[.421,.265],[.451,.572],[.68,.572],[.699,.265]];
      tube(m.mesh,vent.map(([u,v])=>sidePane(u,v)),.005,true,22);
      rod(m.black,sidePane(.696,.331),sidePane(.688,.442),.009);
    }
    surface(m.trim,18,4,(u,v)=>top(u,s*(.938+.061*v),.002));
    if(proto) {
      if (cad && !k.low) {
        // Tie the door bar into the roof rail behind the padded A-pillar.
        tube(m.inner,[[baseRear+.2,belt,width*.84*s],[back,height-.072,s*(cap-.01)],
          [front-.048,height-.066,s*(cap-.013)]],.022);
      } else rod(m.metal,[baseRear+.2,belt,width*.84*s],[front-.06,height-.122,cap*.89*s],.023);
      const frame=Array.from({length:19},(_,i)=>{
        const [x,y,z]=side(s,1,i/18);
        return [x-.01,y-.009,z*.979];
      });
      tube(m.inner,frame,.019);
      // Inner door cards close off the painted side channels from the seat.
      if(k.distant) continue;
      const lining=(u,v)=>{
        const [x,y,z]=side(s,u,.171);
        return [x,y-.003-v*.311,z*.941-s*.081*v];
      };
      surface(m.inner,40,8,lining);
      tube(m.carbon,Array.from({length:41},(_,i)=>lining(i/40,0)),.015);
    } else if(!k.distant) doorTrim(k,s,side,window,top);
  }
  if(am && !k.low) {
    for(const s of sides) {
      const shoulder=[-.448,1.076,.564*s], foot=[-.522,.34,.653*s];
      tube(m.paint,[foot,shoulder,[-.452,1.142,.48*s],[-.463,1.17,0]],.023);
      rod(m.paint,shoulder,[-1.434,.691,-.49*s],.021);
      const leg=t=>[.156+.45*t,1.057-.267*t,s*(.598+.096*t)];
      tube(m.inner,[shoulder,[-.113,1.119,s*.528],leg(0),leg(1.06)],.021);
      rod(m.rubber,leg(.06),leg(.93),.027,.027,20);
      for (const t of [.19,.77]) {
        rod(m.mesh,leg(t),leg(t+.047),.028,.028,18);
        rod(m.inner,leg(t+.007),leg(t+.04),.029,.029,18);
      }
      rod(m.paint,shoulder,[-.515,.413,-.628*s],.02);
      rod(m.inner,[-.445,.757,.634*s],[.589,.391,.675*s],.021);
      rod(m.inner,foot,[.607,.64,s*.641],.023);
    }
  }
  if((rsr || evo) && !k.low) {
    // Welded main hoop and rear X brace. Keep the front leg tucked up
    // behind the A pillar, clear of the driver's sightline.
    for(const s of sides) {
      if(evo) {
        const shoulder=[-.32,1.033,s*.511];
        tube(m.inner,[[-.431,.277,s*.655],shoulder,[-.32,1.119,0]],.024);
        rod(m.inner,shoulder,[-.324,.384,-s*.545],.021);
        const leg=t=>[.39+.525*t,1.013-.288*t,s*(.57+.134*t)];
        tube(m.inner,[shoulder,[.15,1.066,s*.482],leg(0),leg(1)],.022);
        rod(m.rubber,leg(.034),leg(.94),.027,.027,24);
        for(const t of [.15,.77]) {
          rod(m.mesh,leg(t),leg(t+.044),.028,.028,24);
          rod(m.inner,leg(t+.009),leg(t+.035),.0286,.0286,24);
        }
        rod(m.inner,[-.41,.37,s*.632],[.874,.719,s*.681],.022);
        rod(m.inner,[-.25,.702,s*.624],[.698,.366,s*.684],.022);
        continue;
      }
      const shoulder=[-.217,1.066,.551*s], foot=[-.335,.34,.674*s];
      const crown=[-.206,1.145,.471*s];
      tube(m.paint,[foot,shoulder,crown,[-.205,1.169,0]],.022);
      rod(m.paint,shoulder,[-.315,.363,-s*.588],.021);
      rod(m.paint,shoulder,[-1.157,.648,s*.5],.021);
      const leg = t => [.41+.426*t,1.058-.271*t,s*(.59+.105*t)];
      tube(m.inner,[crown,[.179,1.129,s*.531],leg(0),leg(1.19)],.021);
      // Foam sleeve and two pairs of retaining bands on the front leg.
      rod(m.rubber,leg(.023),leg(.94),.027,.027,22);
      for(const t of [.18,.79]) {
        rod(m.mesh,leg(t),leg(t+.049),.028,.028,22);
        rod(m.inner,leg(t+.01),leg(t+.039),.0287,.0287,22);
      }
      rod(m.paint,foot,[.842,.635,s*.652],.021);
      rod(m.paint,[-.23,.77,s*.609],[.765,.443,s*.657],.021);
    }
  }
  if(!proto && !k.distant) {
    surface(m.inner,42,24,(u,t)=>top(u,t*2-1,-.011));
    // Continue the headliner into the screen header instead of ending
    // the sun strip with a sharp corner in the side view.
    surface(m.rubber,52,7,(u,t)=>window(1,u*2-1,1-(.071+.146*(2*u-1)**8)*(1-t),-.008));
    if ((rsr || ferrari || am || evo) && !k.low) {
      // A narrow ceramic frit along the lower edge of the sunstrip.
      k.graphic((g,w,h)=>{
        g.fillStyle='#101216';
        for(let row=0;row<4;row++) for(let i=0;i<w;i+=4) {
          g.beginPath(); g.arc(i+(row%2)*2,2+4*row,1.95-.43*row,0,2*PI); g.fill();
        }
      },(u,v)=>window(1,2*u-1,(am?.724:.801)+.022*v-.047*(2*u-1)**6,-.004),48,56,4);
    }
  }
  surface(m.trim,52,8,(u,v)=>window(1,u*2-1,1-(proto?.092:(am?.261:.184)+.047*(2*u-1)**6)*(1-v),.004));
  const logo=proto ? 'A P E X   •   '+spec.tab : 'A P E X    R A C I N G';
  if(ferrari) wordmark(k,(u,t)=>window(1,(.5-u)*.959,.823+.163*t,.012));
  else if(evo) mclarenMark(k,(u,t)=>window(1,(.5-u)*1.198,.819+.176*t,.012));
  else if(amg) amgMark(k,(u,t)=>window(1,(.5-u)*1.491,.81+.175*t,.011),spec.livery===2?k.colors[1]:k.colors[0]);
  else if(cad) {
    surface(m.trim,52,8,(u,v)=>window(1,u*2-1,.824+.176*v,.007));
    surface(m.accent,52,3,(u,v)=>window(1,u*2-1,.962+.038*v,.012));
    if(!k.low && (k.racing || k.onboard)) {
      // Frit dots on the inner edge of the curved windscreen banner.
      k.graphic((g,w,h)=>{
        g.fillStyle='#080a0e';
        for(let j=0;j<3;j++) for(let i=0;i<w;i+=3) {
          g.beginPath(); g.arc(i+(j%2)*1.5,1+3*j,1.4-.38*j,0,2*PI); g.fill();
        }
      },(u,v)=>window(1,2*u-1,.817+.028*v,-.004),49,48,4);
    }
    if(!k.clay) cadillacMark(k,(u,v)=>window(1,(.5-u)*1.589,.825+.13*v,.014));
  }
  else if(rsr) porscheMark(k,(u,t)=>window(1,(.5-u)*1.621,.82+.174*t,.011));
  else if(am) astonMark(k,(u,t)=>window(1,(.5-u)*1.723,.758+.209*t,.012),true);
  else label(logo,(u,v)=>window(1,(.5-u)*(proto?1.061:1.65),1-(proto?.08:.168)*(1-v)+.002,.01),'#fff',proto?6 : 8.5,.91);
  for(const f of [0,1]) {
    const path=Array.from({length:25},(_,j)=>window(f,j/12-1,0));
    if (f) tube(m.inner,path,proto?.014:.008);
    tube(roofPaint,Array.from({length:25},(_,j)=>window(f,j/12-1,1)),.018);
    if (proto || f) surface(roofPaint,32,2,(u,v)=>{
      const [x,y,z]=window(f,u*2-1,0);
      return [x+(f ? .071:-.076)*v,y-.146*v,z];
    });
  }
  // The distant shell has opaque glazing. Omit the wiper, aerial and interior.
  if (k.distant) return;
  // The Vantage, 296 and Cadillac park their blades on the centreline.
  if ((rsr || cad || ferrari || amg || am || evo) && !k.low) spec.wiper = windscreen(k, window, rsr || amg || evo ? 0 : .25, false, am ? .739 : .816);
  else if(cad) {
    const pivot=window(1,0,0,.012);
    const blade=Array.from({length:25},(_,j)=>window(1,.014,.036+.803*j/24,.012));
    tube(m.inner,blade,.004);
    rod(m.mesh,pivot,window(1,.022,.361,.039),.006,.004);
    oval(m.inner,pivot,[.019,.013,.023]);
  } else {
    const blade=Array.from({length:14},(_,j)=>ferrari
      ? window(1,-.035+.094*j/13,.071+.657*j/13,.012)
      : am ? window(1,.012-.039*j/13,.05+.72*j/13,.009)
      : window(1,(evo?-.18:proto?.36:.019)+(evo?.968:.517)*j/13,.028+(evo?.017:proto?.231:.432)*j/13,.008));
    tube(m.inner,blade,.007);
    const pivot=window(1,am?.014:proto?.11:-.103,0,.006);
    const lever=window(1,am?.046:ferrari?-.053:proto?.429:.098,proto?.064:.113,.016);
    rod(m.black,pivot,lever,.012,.008);
    rod(m.black,lever,blade[7],.008,.006);
    oval(m.inner,pivot,[.026,.023,.027]);
  }
  if(amg) {
    tube(m.inner,[[.19,.47],[.205,-.47],[.818,-.47],[.818,.47]].map(([u,t])=>top(u,t,.002)),.0021,true,44);
  }
  const aerial=top(cad?.869:.46,cad?-.471:0);
  if(cad) {
    const other=top(.804,.454);
    rod(m.black,other,[other[0],1.088,other[2]],.002,.001);
  }
  rod(m.black,aerial,[aerial[0]-.032,height+(cad?.109:.17),aerial[2]],.005,.002);
  oval(m.carbon,aerial,cad?[.019,.014,.013]:[.049,.026,.044]);
  // Move the driver's seat and column together to open the sightline
  // to the left mirror. Rival rigs retain their compact driver pose.
  const seatX = !k.low && (rsr || am) ? front-(am?.201:.154) : front+.006;
  spec.eye=evo && !k.low ? [.069,.94,-.303] : cad && !k.low ? [.194,.84,-.147] : amg && !k.low ? [front-.195,height-.218,-.332] : ferrari ? (k.low ? [.153,.913,-.304] : [.047,.904,-.334]) : proto ? [front-.122,cad ? .835:.852,-.121] : [seatX,height-(am && !k.low ? .253 : .236),-.283];
  spec.roofHeight=height;
  spec.pod=ferrari ? [.321,height+.159,0] : proto ? [front+.031,height+.151,0] : [front+.156,height+.149,0];
  const [x,y,z]=spec.eye;
  oval(m.black,[x-.12,y-.171,z],[.106,.291,.221],.21);
  oval(m.black,[x-.143,y-.032,z],[.075,.147,.223]);
  for (const s of sides) {
    if(proto) rod(m.trim,[x-.055,y-.037,z+s*.124],[x+.032,belt-.012,z+s*.141],.031);
    else surface(m.trim,6,16,(u,v)=>[
      x-.097+.053*sin(v*PI),mix(y-.093,belt-.146,v),z+s*(.109+.048*u+.024*v)]);
  }
  // The driver rig supplies the complete AMG fascia, including the scuttle.
  if(amg && !k.low && (k.racing || k.onboard)) return;
  {
    // Low padded dash, vents and control panel. The steering column sits on
    // the driver side of the dash and clears the windshield cross member.
    const xf=x+.452, upper=belt+(proto ? .104:.014);
    const cloth=am && !k.low && (k.racing || k.onboard) ? dashCloth(m.rubber) : null;
    if(proto) {
      // Wrap the top of the instrument binnacle into the windscreen seal.
      // The dark inner sill hides the outer body seams from the seat.
      const dash=(u,v)=>{
        const [px,py,pz]=window(1,u,.051);
        const cowl=.027*Math.exp(-(((pz-z)/.176)**4));
        return [mix(xf+.047,px-.013,v),mix(upper-.024+cowl,py-.009,v)
          +.01*sin(v*PI),pz*(.879+.121*v)];
      };
      surface(m.inner,54,12,(u,v)=>dash(2*u-1,v));
      surface(m.inner,54,2,(u,v)=>{
        const [a,b,c]=dash(2*u-1,0);
        return [a,b-.073*v,c];
      });
      tube(m.carbon,Array.from({length:47},(_,i)=>dash(i/23-1,1)),.018);
      for(const s of sides) {
        const seal=(u,v)=>{
          const [px,py,pz]=window(1,s*(1-.087*u),v);
          return [px-.012,py-.013,pz*.976];
        };
        surface(m.inner,6,28,seal);
        tube(m.rubber,Array.from({length:29},(_,i)=>seal(1,i/28)),.007);
      }
      if(!k.low) {
        for(let j=-3;j<=3;j++) {
          surface(m.black,8,3,(u,v)=>dash(.358+(j+.5*u)*.05,.33+v*.241));
        }
      }
    } else {
      // Stitch the dash cover to the lower edge of the windshield.
      const dash=(u,t)=>{
        const [a,b,c]=window(1,2*u-1,.008);
        const recess=ferrari ? .101*clamp(1.9-Math.abs(c-z)/.135) : 0;
        return [mix(xf+.052+recess,a,t),mix(upper-.029,b,t)+.009*sin(PI*t),c*(.84+.16*t)];
      };
      surface(cloth || m.rubber,62,14,dash);
      surface(cloth || m.inner,62,3,(u,t)=>{
        const [a,b,c]=dash(u,0);
        return [a,b-.049*t,c];
      });
      if(!k.low) for(const s of sides) {
        const vent=(u,v,d=0)=>{
          const [a,b,c]=dash(.5+s*(.251+.125*u),.619+.087*v);
          return [a,b+d+.003,c];
        };
        aperture(k,vent,m.inner,m.black,.113,.43);
        for(let j=0;j<7;j++) surface(m.mesh,3,4,(u,t)=>vent(-.7+.215*j+.038*u,t-.5,.009));
      }
    }
    const pad=loft(cloth || m.inner,[
      [xf,belt-.193,upper-.061,width*.847,0,.43],
      [xf+.074,belt-.206,upper-.017,width*.895,0,.37],
      [baseFront+.061,belt-.168,upper,width*.906,0,.427],
      [baseFront+.231,belt-.108,belt+.014,width*.481,0,.64],
    ],1,40,52,ferrari ? (a,b,c)=>b-.04*clamp(2-Math.abs(c-z)/.14)*clamp((xf+.2-a)/.09) : null);
    // These rigs provide their own column, vents and switchgear.
    if ((rsr || ferrari || cad || am || evo) && !k.low && (k.racing || k.onboard)) return;
    if(amg) {
      rod(m.carbon,[x+.414,y-.261,z],[xf+.127,y-.284,z],.025,.038,24);
      // The binnacle blends into the soft upper dash, just below the driver's sightline.
      loft(m.inner,[[x+.48,.788,.918,.101,z,.57],[x+.503,.775,.927,.122,z,.65],
        [x+.588,.763,.916,.135,z,.7],[x+.685,.756,.826,.178,z,.82]],1,24,32);
    } else rod(m.carbon,[x+(am?.416:.396),y-(am?.258:.209),z],[xf+.127,y-(am?.268:.218),z],.034,.051,24);
    if(amg && !k.low) {
      // Exterior showroom: retain the two housings behind the smoked glass
      // without allocating live displays or the driver's moving hardware.
      k.box(m.carbon,[x+.531,y-.106,z],[.058,.119,.222]);
      k.box(m.inner,[x+.493,y-.154,z+.277],[.064,.107,.208]);
      k.box(m.black,[x+.459,y-.16,z+.277],[.006,.08,.193]);
      k.box(m.carbon,[x+.466,y-.326,z+.339],[.14,.228,.27]);
      rod(m.metal,[x+.531,y-.173,z+.507],[x+.474,y-.173,z+.507],.055,.052,26);
      rod(m.black,[x+.481,y-.173,z+.507],[x+.472,y-.173,z+.507],.046,.046,26);
      return;
    }
    for (const s of sides) {
      const z=s*width*.694;
      rod(m.mesh,[xf-.002,upper-.132,z],[xf+.053,upper-.132,z],.046,.048,28);
      rod(m.black,[xf-.004,upper-.132,z],[xf+.052,upper-.132,z],.041,.042,28);
      for (let j=-2;j<3;j++) rod(m.inner,[xf-.007,upper-.132+j*.012,z-.031],
        [xf-.007,upper-.132+j*.012,z+.031],.003);
      const lip=Array.from({length:23},(_,i)=>pad(xf+.041,s*i*.055));
      tube(m.mesh,lip,.002);
    }
    if(am && !k.low) {
      // AMR's square illuminated keypad and red cut-out above the console.
      k.box(m.carbon,[xf-.017,.687,.074],[.039,.188,.174]);
      for(let i=0;i<4;i++) for(let j=0;j<4;j++) {
        const z=.021+.035*j, y=.739-.034*i;
        k.box(m.mesh,[xf-.041,y,z],[.016,.028,.028]);
        k.box(m.metal,[xf-.05,y,z],[.004,.022,.022]);
        k.box(m.inner,[xf-.053,y,z],[.003,.012,.01]);
        for(const side of sides) k.box(m.metal,[xf-.055,y+.002,side*.002+z],[.002,.003,.0015]);
      }
      for(const h of [.596,.775]) rod(m.accent,[xf-.039,h,-.01],[xf-.039,h,.159],.003);
      rod(m.enamel,[xf-.045,.783,.181],[xf-.054,.779,.251],.013);
    } else if(!k.low && !ferrari) {
      if(evo) {
        // Carbon passenger fascia and a recessed switch bank. Keep the
        // projection clear of the driver's live screen and paddles.
        const dashFace=(u,v,d=0)=>[xf-.011-d,upper-.074+.044*v,.041+.348*u];
        surface(m.carbon,26,6,dashFace);
        mclarenMark(k,(u,v)=>dashFace(.294+.563*u,.091+.818*v,.002));
        for(const u of [.02,.98]) rod(m.metal,dashFace(u,.49),dashFace(u,.49,.004),.004);
        k.label('ABS     MAP    WIPER    FUEL    FAN',(u,v)=>[xf-.042,upper-.096+.014*v,-.025+.182*u],'#e8e6df',12,.84);
        tube(m.mesh,[[xf-.011,upper-.027,-.143],[xf-.012,upper-.028,.216],[xf+.019,upper-.031,.52]],.003);
        // Driver restraint net in the gap between the seat and the cage.
        for(const i of [0,1,2]) {
          const b=.563+.093*i;
          surface(m.inner,12,2,(u,v)=>[mix(-.266,.573,u),b+.018*v-.086*u,.015-.038*u]);
        }
      }
      const z0=proto ? .124:.068;
      k.box(m.carbon,[xf-.014,upper-.142,z0],[.04,.13,.213]);
      for (let j=0;j<5;j++) for(let l=0;l<2;l++) {
        const z=z0+.038*(j-2), y=upper-.116-l*.044;
        rod(m.inner,[xf-.048,y,z],[xf-.029,y,z],.016,.017,16);
        rod(l?m.mesh:j===0?(m.enamel ?? m.red):j===4?m.accent:m.metal,[xf-.056,y,z],[xf-.047,y,z],.009,.011,16);
      }
      tube(m.mesh,Array.from({length:23},(_,i)=>window(1,i/11-1,0,-.007)),.006);
    }
  }
}

// One fitted A-pillar per side. Both edges follow the glazing, eliminating
// the separate diagonal cage tubes and their exposed ends at the roof.
function doorTrim(k,s,side,window,top) {
  const {m,surface,tube,rod}=k;
  const border=(u,v)=>{
    const a=window(1,s*(1-.037*u),v);
    const b=side(s,1-.035*(1-u),v);
    return a.map((n,i)=>mix(b[i],n,u)-[.014,.009,s*.017][i]);
  };
  surface(m.inner,9,42,border);
  // Turn the trim back to meet the side glass, including the curved
  // corners of the door. This caps the gap above the driver's shoulder.
  surface(m.rubber,5,42,(u,v)=>{
    const a=border(0,v), b=side(s,frontEdge(v),v);
    return a.map((n,i)=>mix(n,b[i],u));
  });
  const seal=(fn,r)=>tube(m.rubber,Array.from({length:41},(_,i)=>fn(i/40)),r);
  seal(v=>border(1,v),.005);
  surface(m.inner,44,6,(u,t)=>{
    const a=top(u,s*.96,-.011), b=side(s,u,.919);
    return a.map((n,i)=>mix(n,b[i],t)-(i===2?s*.018*t:0));
  });
  const card=(u,t,d=0)=>{
    const [x,y,z]=side(s,u,.043);
    const flare=.046+.099*t+.013*sin(PI*t)+d;
    return [x,y-.345*t,z-s*flare];
  };
  surface(m.rubber,50,6,(u,t)=>{
    const a=side(s,u,.043), b=card(u,0);
    return [a[0],a[1]+.003*sin(t*PI),mix(a[2],b[2],t)];
  });
  surface(m.inner,9,9,(u,t)=>{
    const a=border(u,0), b=card(.982+.018*u,.218);
    return a.map((v,i)=>mix(v,b[i],t));
  });
  surface(m.rubber,50,12,card);
  surface(m.inner,48,5,(u,t)=>card(u,.045+.132*t,.013*sin(PI*t)));
  seal(u=>card(u,0),.009);
  if(k.low) return;
  surface(m.mesh,48,2,(u,t)=>card(u,.185+.006*t,.002));
  const pocket=(u,t,d=0)=>card(.694+.068*u,.356-.095*t,.006+d);
  aperture(k,pocket,m.inner,m.black,.136,.388);
  surface(m.trim,26,4,(u,t)=>pocket(1.513*u-.754,.364*t-.182,.007+.026*sin(u*PI)));
  for(const f of [.435,.575,.832,.963]) rod(m.mesh,card(f,.117,.008),card(f,.117,.016),.004,.004,8);
}

export function scoop(k,x,h,len,w) {
  const {loft,m,oval}=k;
  loft(m.paint,[[x-len,h-.425,h-.342,w*.143],[x-len*.63,h-.24,h-.018,w*.765],
    [x-.163,h-.117,h+.091,w],[x,h-.057,h+.074,w*.89]],1,32,36);
  oval(m.black,[x+.001,h+.022,0],[.008,.042,w*.76]);
}

// Rounded aperture mapped to any surface with a raised surround and recessed core.
export function aperture(k,project,rim,inside,edge=.09,exponent=.48) {
  const {surface}=k;
  const point=(t,d,h=0)=>{
    const u=cos(2*PI*t), v=sin(2*PI*t);
    return project(Math.sign(u)*Math.abs(u)**exponent*d,Math.sign(v)*Math.abs(v)**exponent*d,h);
  };
  surface(rim,56,5,(u,v)=>point(u,1-v*edge,.004+.012*sin(v*PI)));
  surface(inside,56,8,(u,v)=>point(u,(1-edge)*(1-v),.004));
  return point;
}

export function racePlate(k,project,cls) {
  k.graphic((g,w,h)=>{
    g.fillStyle='#f5f6f8'; g.fillRect(0,0,w,h);
    g.fillStyle='#101119'; g.fillRect(0,0,w,.156*h);
    g.textAlign='center'; g.fillStyle='white'; g.font='bold 81px Arial'; g.fillText('APEX   RACING',w*.5,h*.115);
    g.fillStyle='#09090d'; g.font='italic 1000 645px Arial'; g.fillText(k.number,w*.469,h*.81,w*.915);
    g.fillStyle=cls==='P1'?'#ee132c':cls==='P2'?'#2164c9':'#fa5622';g.fillRect(0,h*.85,w,h*.15);
    g.fillStyle='white';g.font='bold 95px Arial';g.fillText(cls,w*.5,h*.969);
  },project,1);
}
