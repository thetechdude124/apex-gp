import { mix, PI, sin, cos, abs, sides, clamp } from './surfaces.js';
import { intake } from './gt-duct.js';
import { aperture, racePlate } from './cabin.js';
import { lampCase, projector, led } from './optics.js';

// Lay out the lamp in front elevation, then find the point where each
// ray meets the fender. This avoids stretching the emitters when a panel
// gets steeper or the nose length changes. Reuse the small projection
// grid for every lens, reflector and guide on that corner.
function lampProjector(hood,nose,s,layout,low) {
  const count=low?12:36;
  const grid=Array.from({length:count+1},(_,j)=>Array.from({length:count+1},(_,i)=>{
    const [z,y]=layout((i/count-.5)*2.24,(j/count-.5)*2.24);
    let lo=nose-.582,hi=nose;
    for(let n=0;n<12;n++) {
      const mid=(lo+hi)/2;
      if(hood(mid,z)[1]>y) lo=mid; else hi=mid;
    }
    return hood((lo+hi)/2,s*z);
  }));
  const coord=t=>clamp(t/2.24+.5)*(count-.0001);
  return (u,t,d=0)=>{
    const a=coord(u),b=coord(t),i=Math.floor(a),j=Math.floor(b);
    const p=grid[j][i].map((v,k)=>mix(mix(v,grid[j][i+1][k],a-i),
      mix(grid[j+1][i][k],grid[j+1][i+1][k],a-i),b-j));
    p[0]+=.004+.79*d;
    p[1]+=.004+.675*d;
    return p;
  };
}

function frontLights(k,spec,{nose,hood},s) {
  const {m,tube,surface}=k, {id,variant:v}=spec;
  const wide=v===2, slim=v===3;
  const p=id==='porsche', mc=id==='mclaren', aston=id==='aston';
  const layout=(u,t)=>{
    u*=wide?1.024:slim?.977:1;
    if(p) return [.696+.138*u+.008*t,.607+.125*t-.007*u];
    if(mc) return [.684+.187*u*(1+.249*t)+.041*t,.503+.113*t+.039*u+.009*u*u];
    if(aston) return [.697+.143*u*(1-.115*t)+.017*t,.621+.086*t+.037*u+.009*u*u];
    // 296 lamps taper to a narrow bright inner tip. The outer optical
    // bay is higher, following the line of the front wheel arch.
    return [.714+.192*u+.026*t,.546+(.069+.021*u)*t+.046*u+.012*u*u];
  };
  const point=lampProjector(hood,nose,s,layout,k.low);
  if(s>0) spec.lampAt=point(0,0,.038);
  const shape=p?.996:mc?.763:aston?.705:.393;
  const ring=lampCase(k,point,shape);
  const arc=(start,end,r,mat,thickness,d=.019)=>{
    tube(mat,Array.from({length:43},(_,j)=>ring(mix(start,end,j/42),r,d)),thickness);
  };
  const trace=(fn,mat,r)=>tube(mat,Array.from({length:32},(_,j)=>fn(j/31)),r);
  if (p) {
    // Raised oval surrounds, four rectangular DRLs and a separate dipped beam.
    arc(0,1,.951,m.chrome,.003,.012);
    arc(.542,.961,.834,m.metal,.004,.014);
    arc(.043,.458,.832,m.inner,.006);
    arc(.019,.482,.707,m.mesh,.003,.019);
    projector(k,point,0,-.042,.326,.348);
    for(const h of sides) for(const w of sides) {
      const x=w*.415,y=h*.431;
      const cell=(u,t,d)=>point(x+u,y+t+.103*u*w*h,d);
      surface(m.inner,8,4,(u,t)=>cell((u-.5)*.431,(t-.5)*.257,.015));
      for(const offset of [-.088,.088]) led(k,cell,offset,0,.096,.094);
      trace(t=>cell((t-.5)*.317,-h*.064,.022),m.light,.0038);
      trace(t=>cell((t-.5)*.32,h*.093,.021),m.chrome,.0023);
    }
    for(let j=0;j<9;j++) {
      const x=(j-4)*.063;
      tube(m.metal,[point(x,-.704,.015),point(x,-.566,.018)],.0019,false,3);
    }
    if(wide) arc(.035,.465,.85,m.light,.004);
  } else if(mc) {
    // Black eye socket with a suspended light bridge above the cooling duct.
    const brow=u=>.411-.26*u*u-.133*u;
    surface(m.mesh,46,6,(u,t)=>{
      const x=1.658*u-.86;
      return point(x,brow(x)+.225*(t-.5),.013+.012*sin(PI*t));
    });
    const upper=t=>point(t*1.671-.874,brow(t*1.671-.874)+.121,.027);
    trace(upper,m.light,.007);
    trace(t=>point(-.864-.021*sin(t*PI),.334-.433*t,.021),m.light,.005);
    trace(t=>point(.803+.026*sin(t*PI),.259-.381*t,.024),m.metal,.003);
    trace(t=>point(.742*t-.127,brow(.742*t-.127)+.185,.025),m.chrome,.0028);
    for (const x of [-.474,-.203,.074,.348]) {
      projector(k,point,x,brow(x)-.119,.101,.158);
    }
    for(let j=0;j<5;j++) {
      const y=-.177-.115*j;
      surface(m.mesh,19,3,(u,t)=>point((u-.5)*(1.267-.102*j),y+.048*t+.174*(u-.5),.013+t*.005));
    }
    arc(.512,.935,.861,m.carbon,.006);
    arc(-.061,.142,.787,m.light,.004);
  } else if(aston) {
    arc(.037,.404,.86,m.metal,.003);
    arc(.55,.923,.866,m.chrome,.0024);
    projector(k,point,-.351,-.132,.262,.428);
    projector(k,point,.327,.128,.209,.362);
    trace(t=>point(.018+.781*t,.55-.291*t*t,.027),m.light,.0038);
    for(let i=0;i<5;i++) led(k,point,-.663+.14*i,-.601+.014*i,.045,.059);
    trace(t=>point(.745-.029*t,.231-.426*t,.023),m.metal,.003);
  } else {
    const blade=(u,t,d=0)=>point(-.916+.892*u+.082*t,
      .033+.198*u+.097*sin(PI*u)+t*(.11+.261*u),.021+d);
    surface(m.chrome,33,6,(u,t)=>blade(u,1.212*t-.112));
    surface(m.light,33,6,(u,t)=>blade(u,t,.004+.003*sin(t*PI)));
    trace(t=>blade(t,.067,.008),m.light,.004);
    trace(t=>point(-.059+.193*t,-.765+1.544*t,.026),m.mesh,.006);
    projector(k,point,.332,.039,.153,.372);
    projector(k,point,.675,.178,.113,.284);
    for(let j=0;j<5;j++) led(k,point,-.746+.128*j,-.353+.021*j,.041,.087,wide);
    trace(t=>point(.82-.763*t,-.391-.231*t,.023),m.metal,.0028);
    arc(.043,.43,.86,m.chrome,.002);
    for(let j=0;j<5;j++) {
      surface(m.carbon,6,13,(u,t)=>hood(nose-.412-j*.036+.019*u-.053*t,
        s*(.699+t*.149),.005+.009*u));
    }
    if(wide) arc(.724,.919,.798,m.light,.003);
  }
}

export function noseDetails(k,spec,shell) {
  const {surface,m,tube,rod}=k;
  const {id,variant:v,a}=spec;
  const {nose,face,hood,flank,glass}=shell;
  const p=id==='porsche', mc=id==='mclaren', aston=id==='aston';
  const wide=v===2, slim=v===3;
  // Different air paths at the four noses. The Vantage mouth spans
  // the clamshell, the other noses have dedicated outboard brake ducts.
  const w=(aston?.679:p?.44:mc?.452:.539)*(wide?1.021:slim?.98:1);
  const grille=(u,t,h=0)=>{
    const f=abs(u), z=u*w*(1+t*(aston?-.052:mc?-.211:p?.016:-.114));
    let y;
    if(aston) {
      // Straight upper bridge, steep shoulders and a broad lower opening.
      const step=clamp((f-.433)/.254);
      const high=.49-.064*step*step*(3-2*step)-.096*f**4;
      y=mix(.137+.026*f*f,high,.5+.5*t);
    }
    else if(p) y=.232+.123*t+.016*u*u;
    else if(mc) y=.197+.096*t+.021*f**4;
    else y=.219+.111*t+.025*f**3+.009*cos(PI*u);
    return face(true,z,y,h+.005);
  };
  const outline=intake(k,grille,aston?.268:p?.315:mc?.453:.367,m.carbon,aston?4.01:5.5,aston?.044:.083);
  // The valance is continuous from the lower bumper all the way down
  // to the tray. Both endpoints come from the body and splitter surfaces.
  surface(m.carbon,90,6,(u,t)=>{
    const z=(u*2-1)*.888;
    const [x,y,pz]=face(true,z,.111,.004);
    const lower=shell.splitter(pz/1.0145,.47,.036);
    return [mix(x,lower[0],t),mix(y,lower[1],t),pz];
  });
  if(aston) {
    const edge=slim?m.mesh:m.accent;
    const rail=Array.from({length:168},(_,j)=>outline(j/168,.979,.039));
    tube(edge,rail,.0055,true,172);
    for(const [y,half] of [[.226,.569],[.393,.438]]) {
      const slat=(u,t)=>face(true,(2*u-1)*half,y+.014*t,.016+.014*t);
      surface(m.inner,55,4,slat);
      tube(m.mesh,Array.from({length:48},(_,i)=>slat(i/47,1)),.003);
    }
    for(const s of sides) {
      const upright=(u,t)=>grille(s*(.747-.044*t+.024*u),t*1.952-.974,.038+.005*sin(PI*u));
      surface(edge,9,24,upright);
      for(const u of [0,1]) surface(m.inner,18,3,(t,v)=>{
        const [x,y,z]=upright(u,t);
        return [x-.036*v,y,z];
      });
      const brake=(u,t,d=0)=>face(true,s*(.824+.049*u*(1+.164*t)-.029*t),.279+.116*t,.012+d);
      aperture(k,brake,m.trim,m.black,.091,.533);
      for(let j=0;j<3;j++) surface(m.inner,8,3,(u,t)=>brake(1.416*u-.708,.41*j-.56+.083*t,.011+.006*t));
    }
  } else if(p) {
    for(const t of [-.65,-.306,.064,.423,.72]) tube(m.mesh,Array.from({length:23},(_,j)=>
      grille(.872*(j/11-1),t,.019)),.005);
  } else {
    // A painted central beak divides the 720's carbon chin. On the
    // 296, an elevated transverse blade splits the upper and lower airways.
    if(mc) surface(m.paint,8,13,(u,t)=>grille((2*u-1)*(.057+.119*t*t),1.02*t-.055,.039+.033*t));
    else {
      surface(m.carbon,42,5,(u,t)=>grille((2*u-1)*.929,.12+.092*t,.025+t*.017));
      tube(m.accent,Array.from({length:41},(_,i)=>grille((i/20-1)*.924,.148,.044)),.004);
    }
    for(const s of sides) for(const f of [.313,.658]) {
      surface(m.mesh,6,14,(u,t)=>grille(s*(f+.021*u+.093*(1-t)),1.827*t-.911,.024+.009*sin(u*PI)));
    }
  }
  for(const s of sides) {
    frontLights(k,spec,shell,s);
    if(!aston) {
      const w=mc ? .173:p ? .181:.14;
      const duct=(u,t,h=0)=>{
        const z=(mc?.695:p?.679:.733)+u*w+(p?.009:mc?-.017:.014)*t;
        return face(true,z*s,(mc?.216:.24)+t*(mc?.107:p?.126:.123)+.012*u,h+.007);
      };
      intake(k,duct,mc?.584:p?.298:.372,m.carbon,1.74,.113);
      for(const t of (mc?[-.177]:[-.376,.026,.399])) tube(m.mesh,[-.806,-.32,.294,.806].map(u=>duct(u,t,.016)),.007);
      if(p || mc) {
        // Brake pickup at the inboard corner of each radiator duct.
        const pickup=(u,t,d=0)=>duct(-.49+.233*u,.342*t+.276,d+.022);
        aperture(k,pickup,m.mesh,m.black,.205,mc?.902:.741);
        if(!k.low) for(let j=-2;j<=2;j++) {
          tube(m.carbon,[-.495,.495].map(u=>pickup(u,.231*j,.009)),.0025);
        }
      }
    }
    // Lower dive planes sweep from the bumper skin to the outside of
    // the wheel arch, separate from the little fence on the tray.
    for(let j=0;j<(v===0?1:2);j++) {
      const wing=(u,t)=>{
        const x=mix(nose-.009,a+.397,u);
        const [px,y,z]=flank(x,.154+.071*j+.123*u*u,s);
        const rise=.036*u*t;
        return [px+.073*t*(1-u),y+rise,z+s*(.091*sin(PI*u)**.7*t-.004)];
      };
      surface(m.carbon,30,5,wing);
      tube(m.carbon,Array.from({length:31},(_,i)=>wing(i/30,1)),.006);
    }
    if(!k.low) {
      // Short stays terminate on the splitter and inside the opening lip.
      const z=s*(aston?.733:p?.475:mc?.482:.568);
      const base=shell.splitter(z/1.02,.209,.04);
      const root=face(true,z,.183,.013);
      rod(m.metal,base,root,.005);
      k.oval(m.carbon,base,[.021,.008,.017]);
      k.oval(m.mesh,root,[.016,.015,.014]);
    }
    // A pair of sculpted shut lines and functional extraction slots leave the
    // center of the hood intact. The Porsche has one transverse radiator exit.
    const cut=Array.from({length:32},(_,n)=>{
      const t=n/31;
      return hood(mix(nose-.116,glass[0]+.069,t),s*(.451+.123*t+.06*t*t),.003);
    });
    tube(m.inner,cut,.003);
    if(!k.low) {
      for(const x of [nose-.481,glass[0]+.212]) {
        const latch=(u,v,d=0)=>hood(x+.042*u,s*(.392+.02*v),.006+d);
        aperture(k,latch,m.mesh,m.carbon,.153,.914);
        tube(m.metal,[latch(-.462,0,.012),latch(.31,0,.012)],.003);
      }
      const line=Array.from({length:25},(_,i)=>hood(nose-.109-.014*(i/24)**2,s*.451*i/24,.004));
      tube(m.inner,line,.0024);
    }
    if(!p) {
      const vent=(u,t,d=0)=>{
        const x=nose-(aston?1.053:mc ? .777:.81)+(wide ? .193:slim ? .11:.155)*t;
        const z=s*((aston ? .441:.35)+u*(wide ? .119:.093)-(mc ? .073:.033)*t);
        return hood(x,z,d+.004);
      };
      aperture(k,vent,m.carbon,m.black,.103,aston ? .271:.492);
      for(let j=0;j<(slim?2:4);j++) {
        surface(m.mesh,13,4,(u,t)=>vent((u-.5)*1.738,(slim?-.417+j*.738:-.687+j*.397)+.173*t,.009+.014*t));
      }
    }
    if(wide || p || mc) {
      const n=wide?7:4;
      for(let j=0;j<n;j++) {
        surface(m.carbon,6,16,(u,t)=>hood(a+.08-j*.045+.034*u,s*(.735+.13*t),.003+.013*u));
      }
    }
    if(slim) surface(m.accent,63,3,(u,t)=>hood(mix(nose-.085,glass[0]+.123,u),
      s*(p ? .395+.027*t+.051*u:.152+.028*t-.061*u),.005));
  }
  if(p) {
    const vent=(u,t,h=0)=>hood(nose-.625+.132*t,.329*u*(1-.071*t),h+.003);
    aperture(k,vent,m.carbon,m.black,.079,.388);
    for(let j=0;j<4;j++) surface(m.mesh,29,4,(u,t)=>vent((2*u-1)*.887,-.794+j*.43+t*.196,.013+.018*t));
  }
  // Bumper tow eye and a small enamel emblem.
  const tow=grille(-.53,-.427,.022);
  rod(m.metal,tow,[tow[0]+.049,tow[1],tow[2]],.009);
  tube(m.red,Array.from({length:16},(_,i)=>[tow[0]+.051,tow[1]+.03*cos(i*PI/8),tow[2]+.03*sin(i*PI/8)]),.007,true,20);
  const badge=(u,t,d=0)=>hood(nose-.133+.027*t,(aston?.073:.031)*u*(1+.293*t),d+.003);
  aperture(k,badge,m.chrome,p||id==='ferrari'?m.gold:m.inner,.16,aston?.716:.532);

}


export function sideDetails(k,spec,shell,s) {
  const {m,surface,tube}=k;
  const {id,variant:v,a,b}=spec;
  const {flank,glass}=shell;
  const mc=id==='mclaren', p=id==='porsche', aston=id==='aston';
  const wide=v===2, slim=v===3;
  const at=(x,y,d=.006)=>flank(x,y,s,d);
  const x0=-b+.409, x1=a-.411;
  const bottom=(u,t)=>{
    const x=mix(x0-.053,x1+.036,u);
    return [x,.051+.067*t+.04*(1-u)**5,s*(1.007-.021*sin(PI*u)-.034*t)];
  };
  surface(m.carbon,55,7,bottom);
  surface(m.carbon,55,2,(u,t)=>{
    const [x,y,z]=bottom(u,0);
    return [x,y,z-.231*t*s];
  });
  surface(m.accent,56,3,(u,t)=>bottom(u,.281+.114*t));
  const waist=(u,t,d=0)=>at(mix(x0-.042,x1+.045,u),.087+t*(.098+.171*(1-u)**5+.053*u**4),.007+d);
  surface(m.trim,58,12,(u,t)=>waist(u,t));
  surface(m.accent,58,2,(u,t)=>waist(u,.98+.071*t,.002));
  const front=glass[0]-.043;
  const end=x0+(mc ? .436:aston ? .049:.312);
  const seam=[[end+.038,glass[4]],[end,.603],[end+.079,.262],[end+.184,.215],
    [front-.053,.209],[front+.066,.413],[front,glass[4]]];
  tube(m.inner,seam.map(([x,y])=>at(x,Math.min(y,shell.top(x,1)[1]-.004))),.0035,false,41);
  tube(m.mesh,[at(end+.12,.619,.01),at(end+.248,.623,.012)],.01);
  const door=(u,t,d=0)=>at(mix(x0+.032,x1-.142,u),.647+.016*sin(u*PI)+t*.008,d+.001);
  surface(m.paint,44,3,(u,t)=>door(u,t,.006*t));
  if(p) {
    // The quarter intake sits ahead of the rear arch and curves into
    // the door shut line. A smaller slot vents the front wheel well.
    const duct=(u,t,d=0)=>at(x0+.135+.125*u*(1+.163*t)-.046*t,
      .557+.173*t+.031*u,.009+d);
    intake(k,duct,.481,m.carbon,.786,.095);
    surface(m.mesh,24,4,(u,t)=>duct(u*1.696-.852,.017+.057*t,.014+.013*t));
    const slot=(u,t,d=0)=>at(x1-.08+.053*u+.038*t,.522+.17*t,.012+d);
    aperture(k,slot,m.carbon,m.inner,.135,.427);
    for(let j=0;j<4;j++) surface(m.trim,12,3,(u,t)=>slot(u*1.52-.76,.667-.395*j-.13*t,.011+.019*t));
  } else {
    const center=aston?x1-.139:mc?x0+.181:x0+.137;
    const width=(mc ? .231:aston ? .119:.154)*(wide?1.093:slim ? .9:1);
    const vent=(u,t,d=0)=>at(center+width*u*(1+.154*t)+(aston ? .029:mc?-.109:.047)*t,
      (aston?.449:mc?.436:.542)+(mc?.212:aston?.173:.125)*t+(mc?-.067:aston?0:.031)*u,d+.011);
    aperture(k,vent,m.carbon,m.black,.116,mc ? .664:.423);
    for(let j=0;j<3;j++) {
      const t=-.654+.289*j;
      surface(m.mesh,26,3,(x,h)=>vent((x*2-1)*.788,t+h*.058,.012+.013*h));
    }
    if(mc) {
      // The 720's door carries a second skin over its side duct.
      const scoop=(t,u)=>{
        const x=mix(x0-.038,.782,t);
        const y=mix(.651,.238,t)+.059*sin(2*PI*t)-.044*sin(PI*t);
        const flare=.071*sin(PI*t)**.58;
        return at(x,y-u*.179*clamp(1-t*1.43),.004+flare*(1-u)**2);
      };
      surface(m.paint,48,12,scoop);
      tube(m.accent,Array.from({length:41},(_,j)=>scoop(j/40,0)),.004);
    } else if(aston) {
      const port=(u,t,d=0)=>at(x0+.347+.133*u,.162+.044*t,.053+d);
      aperture(k,port,m.carbon,m.inner,.103,.419);
      for(const dir of sides) {
        const bore=(u,t,d=0)=>port(.408*dir+.358*u,.819*t,.014+d);
        aperture(k,bore,m.metal,m.black,.131,.912);
      }
      tube(m.accent,Array.from({length:21},(_,j)=>vent(.415,-.82+.081*j,.024)),.004);
    } else {
      const inlet=(u,t)=>{
        const [x,y,z]=vent(-.82+u*1.611,.812,.023);
        return [x+t*.088,y+t*.035,z+s*.021*sin(PI*t)];
      };
      surface(m.paint,21,4,inlet);
    }
  }
  const numX=aston?-.049:mc ? .485:.228;
  racePlate(k,(u,t)=>at(numX+s*(u-.5)*.329,.44+.32*(t-.5),.009),'GT3');
  k.label('APEX  •  PERFORMANCE',(u,t)=>at(.14+s*(u-.5)*.729,.143+.065*(t-.5),.011),'#ffffff',8.6);
  k.label('APEX',(u,t)=>at(a+.514+(u-.5)*s*.188,.357+.068*(t-.5),.008),k.contrast,3.1);
  // The wheel housing discharges through a tapered carbon outlet, carried
  // around the lower corner into the diffuser rather than a flat rear wall.
  const bevel=(u,t,d=0)=>{
    const x=mix(-b-.372,shell.tail+.008,u);
    const bottom=p?shell.lower(x)-.012:.087;
    const y=bottom+t*(p?.228-.089*u:.269*(1-u)**1.7+.107+.042*u*u);
    return at(x,y,d+.011);
  };
  surface(m.carbon,46,14,(u,t)=>bevel(u,t));
  tube(m.accent,Array.from({length:21},(_,i)=>bevel(i/20,.974,.005)),.004);
  for(let j=0;j<(wide?4:3);j++) {
    surface(m.mesh,21,4,(u,t)=>bevel(.028+u*.512,.237+.192*j+.049*t,.013*t));
  }
  if(!k.low && s<0) {
    const socket=(u,v,d=0)=>at(-b-.58+.056*u,.456+.056*v,.004+d);
    aperture(k,socket,m.metal,m.inner,.141,1);
    aperture(k,(x,y,d)=>socket(.604*x,.604*y,.008+d),m.mesh,m.black,.214,1);
    for (let i=0;i<6;i++) {
      const a=i*PI/3;
      k.rod(m.chrome,socket(.846*cos(a),.846*sin(a),.006),
        socket(.846*cos(a),.846*sin(a),.019),.003,.003,6);
    }
  }
  if(wide && !p) for(let j=0;j<3;j++) surface(m.carbon,9,18,(u,t)=>
    at((aston?x0+.018:x1-.194)+.049*j+.038*u+.04*t,.276+.32*t,.015+.021*(1-u)*sin(t*PI)));
}
