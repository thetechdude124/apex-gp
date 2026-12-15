import { PI, mix, sin, cos, abs, clamp, signedPow, sections, sides } from './surfaces.js';
import { foil, mirrors } from './aero.js';

import { runningGear, underbody, noseWing, tailWing } from './formula-revision.js';

function frontWing(k,spec,tip) {
  const {m,plate,label,rod,tube} = k;
  const {a,id,index:i} = spec;
  const junior = id==='formB', half=junior ? .94 : .996, span=half-.013;
  const x=a+(junior ? .982 : 1.149);
  const sweep=[.19,.251,.106,.16][i], rise=[.064,.036,.088,.057][i];
  const width=[.95,.86,1,.94][i];
  const offset = t=>.042*t*t + rise*Math.exp(-(((abs(t)-.72)/.23)**2));
  const n=junior ? 3 : 4;
  const paintInk=k.contrast;
  const swept=junior || i===3;
  for(let j=0;j<n;j++) {
    const chord = (j===0 ? .252 : junior ? .168 : .127)*width;
    const section=t=>{
      const f=abs(t), step = j===0 ? 0 : .236*width+(j-1)*(junior ? .16 : .12)*width;
      const bow=swept ? -.053*sin(PI*f) : .025*f;
      return [x-sweep*t*t-step+bow, .077+offset(t)+j*(junior ? .059 : .046)+f**4*j*.016+.014*j*(1-f*f),
        chord*(1-.11*f*f), (j ? .053 : .042)*(1+1.12*f**4),.022];
    };
    const point=foil(k, j===n-1 || (j===0 && i===1) ? m.paint:m.carbon,span,section);
    if(!k.low) for(const s of sides) {
      if(j===n-1) {
        tube(m.accent,Array.from({length:19},(_,q)=>point(s*(.08+q*.05),.976)),.0035);
        label('KERBSTONE',(u,v)=>point(s*.5+(.5-u)*.46,.1+v*.84),paintInk,5,.94);
      }
      if(j===0) label('V O L T A',(u,v)=>point(s*.52+(.5-u)*.49,.14+v*.62),i===1?paintInk:'#f9f9f9',4.7,.65);
      for(const f of [.31,.63,.81]) {
        if (j) rod(m.metal,point(s*f,.09),[point(s*f,.09)[0]+.021,point(s*f,.09)[1]-.04,s*f*span],.006);
      }
    }
  }
  for(const s of sides) {
    const z=half*s, x1=x-sweep+(swept?0 : .025);
    const edge = [[x1+.005,.077],[x1-.016,.169],[x1-.14,i===2 ? .306 : .252],[x1-.43,junior ? .414 : .414],
      [x1-.575*width,junior ? .407 : .412],[x1-.49*width,.197],[x1-.39,.105],[x1-.26,.073]];
    plate(i===0||i===3 ? m.paint:m.trim,edge,z,.023,.007);
    tube(m.carbon,edge.slice(1,5).map(([px,y])=>[px,y,z]),.009);
    tube(m.accent,[[x1-.06,.127,z+s*.019],[x1-.24,.154,z+s*.019],[x1-.476,.26,z+s*.019]],.007);
    label('ORBIT',(u,v)=>[x1-.33+(u-.5)*.282*s,.241+.072*(v-.5)-.093*(u-.5)*s,z+s*.021],'white',4);
    for(const f of [.47,.72,.91]) {
      plate(m.carbon,[[x1-.016,.067],[x1-.235,.05],[x1-.398,.16],[x1-.118,.14]],s*f*span,.009);
    }
    const offsetX=i===3 ? .015 : .053;
    plate(m.carbon,[[tip-.033,i===1 ? .244 : .164],[tip-.161,.236],[tip-.112,.103],[tip-.023+offsetX,.084]],s*.071,.021);
    if(i===2 || junior) {
      const drift=s*(half+.018);
      plate(m.carbon,[[x1-.39,.073],[x1-.14,.066],[x1-.404,.214],[x1-.468,.236]],drift,.011);
    }
  }
}

function sidepods(k, spec) {
  const {m, surface, label, tube, rod, low} = k;
  const {index:i, b, id} = spec;
  const junior = id==='formB', inlet=(junior ? .709 : .94) + [0,-.134,.072,.006][i];
  const top=(junior ? .551 : .627)+[0,.018,.073,-.007][i];
  const edge=(junior ? .714 : .826)+[0,-.157,.067,.031][i];
  const cut = [ .156,.079,.157,.207 ][i]*(junior ? .57 : 1);
  const lipHeight=[.34,.24,.44,.29][i];
  const throat=edge-[.062,.123,.022,.038][i];
  const waist=junior ? .247 : .253, end=-b+.015;
  // Centre, outer shoulder, floor and lip at each station.
  const section = sections([
    [end,.174,.264,.09,.187],[end+.26,.195,.383,.091,.242],
    [-.76,waist,edge*[.76,.61,.75,.731][i],.112,junior ? .397 : .393],
    [-.32,.272,edge*[.914,.796,.889,.933][i],.147,top-[.073,.131,.089,.042][i]],
    [.13,.264,edge,.194,top-.019],[inlet-.123,.262,edge-.005,.252,top],
    [inlet,.295,throat,lipHeight,top-.034],
  ]);
  for(const s of sides) {
    const hull=(x,t,bias=0)=>{
      const [inner,out,bottom,roof] = section(x);
      const u=signedPow(sin(t),junior ? .52:[.62,.77,.41,.36][i]);
      const v=signedPow(cos(t),[.54,.72,.48,.392][i]);
      const undercut=cut*(1-v)**2*.26*clamp((x-end)/1.34);
      const dx=[.073,-.056,.137,.105][i]*clamp((x-inlet+.35)/.35)*(v+u*.35);
      const gutter = i===2 ? .069*Math.exp(-(((u-.15)/.39)**2))*clamp(v)*clamp((x-end)/.7) : 0;
      return [x+dx,mix(bottom,roof,.5+.5*v)-gutter+v*bias,
        s*(mix(inner,out,.5+.5*u)-undercut+u*bias)];
    };
    surface(m.paint,68,54,(u,v)=>hull(mix(end,inlet,u),2*PI*v));
    const [inside,out,bottom,roof] = section(inlet);
    const center = [inlet-.088,(bottom+roof)/2,s*((out+inside)/2-cut*.21)];
    const lip = (v,f) => hull(inlet,2*PI*v).map((n,j)=>mix(n,center[j],f));
    surface(m.trim,48,6,(v,f)=>lip(v,.19*f));
    surface(m.black,48,4,(v,f)=>lip(v,.19+.81*f));
    if (i===1) {
      // Separate mirror fairing over the narrow, upright radiator duct.
      const shoulder=(u,v)=>[inlet-.262+.331*u-.094*v*v,
        top+.013+.041*(1-u)**2-.022*v*v,s*(.259+.516*v)];
      surface(m.paint,16,22,shoulder);
      tube(m.accent,Array.from({length:21},(_,j)=>shoulder(.946,j/20)),.006);
      rod(m.carbon,shoulder(.384,.664),[inlet-.159,top-.049,s*(edge-.041)],.015);
    }
    if (i===3) {
      rod(m.accent,lip(.5,.045),lip(0,.06),.014);
      surface(m.trim,64,6,(u,v)=>hull(mix(end+.196,inlet-.002,u),.709+v*.35+.492*(1-u)**2,.004));
    }
    if (junior || i===2) {
      // Extended lower intake shelf on FB, upper radiator lip on the wide body.
      const edge=(t,v)=>{
        const [x,y,z]=lip((junior ? .25 : .75)+t*.5,0);
        const extension=(junior ? .091 : .139)*sin(PI*t);
        return [x+extension*v,y+(junior?-.013 : .011)*v,z];
      };
      surface(i===2?m.trim:m.paint,38,5,edge);
      tube(m.accent,Array.from({length:29},(_,j)=>edge(j/28,1)),.006);
    }
    if(!low) for(let j=1;j<10;j++) rod(m.mesh,lip(.25-j*.023,.28),lip(.25+j*.023,.28),.004);
    const stripe=(u,v,t=0)=>hull(mix(end+.044,inlet-.01,u),1.97-.67*(1-u)**2+v*.39+t,.004);
    surface(m.trim,64,5,(u,v)=>stripe(u,v));
    surface(m.accent,64,2,(u,v)=>stripe(u,v*.114,-.064));
    const ink=k.contrast;
    label(k.partner,(u,v)=>hull(mix(-.487,inlet-.155,s>0?u:1-u),1.8-.67*v,.006),ink,4.8,1.01);
    label('V E L O C E',(u,v)=>hull(.301+(u-.5)*.438*s,(.5-v)*.562,.005),ink,4);
    if(!low && i!==1) {
      for(let j=0;j<(i===2?9 : 5);j++) surface(m.inner,3,12,(u,v)=>
        hull(-.223-j*.066+.044*v+.035*u,-.12+v*.86,.004));
    }
  }
}

export function formula(k,spec) {
  const {m,loft,plate,tube,rod,oval,surface,label} = k;
  const {a,b,index:i,id} = spec;
  const jr=id==='formB', v=spec.variant;
  const wing=-b-(jr ? [.778,.793,.811,.78][v] : .933);
  const tip=a+(jr ? [.749,.791,.816,.788][v] : [1.061,1.061,1.031,1.089][v]);
  const nose=[.099,.07,.131,.164][i]*(jr?.763 : 1), h=jr ? [.222,.236,.249,.21][v] : [.231,.329,.202,.27][i]+(jr ? .043 : 0);
  const taper=jr?.932:1;
  const cockpit=(x,y,z)=>y-.242*clamp((.837-x)/.081)*clamp((x+.052)/.115)*
    clamp((.242-abs(z))/.061)*clamp((y-.373)/.152);
  const mono=loft(m.paint,[
    [-b-.54,.159,.411,.147,0,.66],[-b+.07,.087,.424,.208,0,.68],[-.78,.065,.483,.269,0,.51],
    [-.145,.071,.634,.332*taper,0,.48],[.505,.071,.627,.327*taper,0,.49],[.94,.156,.649,.286*taper,0,.55],
    [a-.53,.224,.562,.202*taper,0,.56],[a,.242,.465,.156*taper,0,.64],[tip-.294,h-.072,h+.121,nose+.025,0,.67],
    [tip-.074,h-.086,h+.053,nose,0,.68],[tip-.014,h-.073,h+.029,nose*.75,0,.85],[tip,h-.048,h+.01,nose*.46,0,.93],
  ],1,148,64,cockpit);
  surface(m.trim,42,10,(u,v)=>mono(mix(1.09,tip-.007,u),(.4+u*.24)*(2*v-1)));
  for (const s of sides) {
    surface(m.accent,56,2,(u,v)=>mono(mix(1.064,tip-.006,u),s*(.412+u*.242+v*.043)));
    surface(m.trim,58,10,(u,v)=>mono(mix(.61,tip-.106,u),s*(1.776+v*.63+.58*u)));
    label('AEROMAX',(u,v)=>mono(a-.513+s*(u-.5)*.55,s*(1.74-v*.57)),k.contrast,5);
  }
  const printScale=jr?(tip-a)/1.052:1;
  label(String(k.number),(u,v)=>mono(a+(.315+(.5-v)*.309)*printScale,(.5-u)*1.033),'#fff',.83,.94);
  label('KERB',(u,v)=>mono(a+(.62-v*.121)*printScale,(.5-u)*.99),'#fff',2.35,.86);
  label('V O L T A',(u,v)=>mono(a+(.833-v*.118)*printScale,(.5-u)*1.06),'#fff',3,.66);
  for (const x of [1.13,1.37,a-.09,tip-.109]) {
    tube(m.inner,Array.from({length:21},(_,j)=>mono(x,(j-10)*.206)),.002);
  }
  if(v || jr) noseWing(k,spec,tip,h);
  else frontWing(k,spec,tip);
  sidepods(k,spec);

  loft(m.carbon,[[-b-.02,.045,.19,.25],[-.71,.044,.286,.32],[.43,.044,.251,.355],[1.11,.045,.17,.219]],1,30,28);
  // Shell around the driver's shoulders and cockpit coaming.
  k.box(m.black,[.402,.39,0],[.811,.036,.395]);
  for(const s of sides) {
    loft(m.inner,[[.024,.404,.656,.051,.181],[.335,.379,.64,.029,.205],
      [.656,.392,.638,.032,.202],[.791,.437,.648,.047,.183]],s,35,22);
  }
  // Inner bulkhead and steering column under the forward cockpit lip.
  loft(m.inner,[[.741,.374,.593,.169],[.763,.369,.621,.207],
    [.819,.392,.631,.216]],1,18,32);
  rod(m.carbon,[.718,.634,0],[.828,.56,0],.031,.044);
  loft(m.inner,[[-.096,.515,.777,.135],[.058,.489,.805,.204],[.128,.486,.788,.189],
    [.189,.507,.669,.135]],1,30,36);
  if (!k.racing && !k.onboard) {
    plate(m.carbon,[[.706,.575],[.734,.575],[.748,.694],[.722,.694]],0,.28);
    for (const s of sides) oval(m.rubber,[.725,.633,.128*s],[.03,.073,.022]);
  }
  for(const s of sides) {
    // Sweep the cockpit rim underneath the engine cover. Both ends of the
    // rim disappear inside the chassis.
    const rail = loft(m.paint,[
      [-.678,.372,.571,.026,.131,.91],[-.465,.385,.679,.061,.178,.87],
      [-.297,.413,.729,.093,.195,.78],[-.125,.421,.747,.106,.205,.71],
      [.016,.444,.74,.092,.221,.65],[.186,.498,.703,.068,.249,.67],
      [.45,.512,.673,.05,.269,.72],[.688,.508,.665,.057,.231,.79],
      [.808,.535,.671,.057,.136,.84],[.942,.492,.62,.047,.084,.91]
    ],s,68,32);
    tube(m.inner,[[-.017,.7,s*.158],[.14,.695,s*.195],[.292,.673,s*.216],
      [.56,.646,s*.216],[.747,.65,s*.141],[.803,.613,s*.072]],.023);
    label('KERBSTONE',(u,v)=>rail(.332+.384*(u-.5)*s,1.548-.558*v),k.contrast,6);
  }
  mirrors(k,spec,[.833,.547,.212],[1.018,.733,.625]);

  // Engine cowling, shark fin and ram-air inlet.
  const air=(jr?1.014 : 1.007)+[0,-.022,.061,.009][i], finH=air+[0,-.09,.078,-.056][i];
  const engine=loft(m.paint,[
    [-b-.429,.249,.472,.114],[-b,.261,.615,.159],[-.911,.229,.774,.248],
    [-.57,.247,.858,.276],[-.285,.323,air-.057,.249],[-.127,.417,air-.007,.216],
    [-.038,.491,air,.18],[.043,.536,.841,.148],[.093,.573,.75,.115]
  ],1,62,44);
  plate(i===1?m.trim:m.paint,[[-b-.287,.418],[-b-.287,finH-[.282,.304,.116,.169][i]],[-b+.064,finH-(i===2 ? .083 : .167)],
    [-.91,finH-.094],[-.513,air-.10],[-.19,.717],[-1.012,.536]],0,.019,.006);
  for(const s of sides) {
    surface(m.trim,52,7,(u,v)=>engine(mix(-b-.36,-.298,u),s*(1.35+v*1.04+.44*u)));
    surface(m.accent,48,2,(u,v)=>engine(mix(-b-.36,-.299,u),s*(1.281+v*.067+.44*u)));
    label(String(k.number),(u,v)=>[-b+.109+(u-.5)*s*.25,finH-.265+(v-.5)*.16,s*.018],i===1 ? '#fff':k.contrast,1.38,1.11);
    label('N O V A',(u,v)=>engine(-.675+.535*(u-.5)*s,s*(1.26-.714*v)),k.contrast,3.7);
  }
  const airZ = jr ? .111 : i===2 ? .167 : .124;
  loft(m.trim,[[-.427,.754,.922,.119],[-.173,.807,air+.009,airZ],[-.011,.826,air+.017,airZ*.98],
    [.041,.84,air+.016,airZ*.837]],1,32,36);
  oval(m.black,[.044,air-.071,0],[.011,.075,airZ*.765]);
  rod(m.carbon,[.055,.841,0],[.055,air+.002,0],.008);
  if(i===3) rod(m.carbon,[.053,.942,-.096],[.053,.942,.096],.009);
  if(!k.low) {
    // Telemetry aerials and pitot bracket.
    for(const [x,h] of [[1.248,.161],[1.38,.092]]) {
      const p=mono(x,0);
      rod(m.carbon,p,[x-.017,p[1]+h,0],.005,.002);
      oval(m.inner,p,[.025,.011,.014]);
    }
    for(const s of sides) {
      for(let j=0;j<(i===1?2 : 4);j++) {
        surface(m.inner,4,12,(u,v)=>engine(-1.118-.052*j+.034*u+.029*v,s*(.398+.511*v)));
      }
    }
  }
  rod(m.carbon,[-.145,air,0],[-.145,air+.048,0],.024);
  loft(m.accent,[[-.234,air+.03,air+.055,.121],[-.147,air+.018,air+.069,.139],[-.082,air+.026,air+.058,.134]],1,12,18);

  runningGear(k,spec,mono);
  underbody(k,spec,wing);
  tailWing(k,spec,wing);
  spec.lampAt=[tip,h,.072];
  spec.driverEye=[.306,jr ? .809 : .817,0];
  spec.pod=[-.051,air+.133,0];
}
