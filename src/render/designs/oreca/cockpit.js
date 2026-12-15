import * as T from 'three';
import { canvasMap, cos, mix, PI, sides, signedPow, sin } from '../surfaces.js';
import { windscreen } from '../cockpit/windscreen.js';
import { aperture } from '../cabin.js';
import { blend, join, line } from '../studies/skin.js';

function mirrors(k,{mirror:[x,y,z]},deck) {
  const {m,surface,loft,tube}=k;
  for(const s of sides) {
    const root=deck(s,1.168,.732);
    const stay=(t,u)=>{
      const p=blend(root,[x+.036,y-.022,s*(z-.047)],t);
      p[0]+=.024*sin(t*PI)+(.026+.014*(1-t))*cos(2*PI*u);
      p[2]+=s*(.015*sin(2*PI*u)-.012*sin(PI*t));
      return p;
    };
    surface(m.carbon,18,14,stay);
    const cap=loft(m.carbon,[
      [x+.004,y-.046,y+.045,.105,z,.32],[x+.028,y-.051,y+.047,.11,z,.41],
      [x+.081,y-.037,y+.043,.102,z-.005,.56],[x+.115,y-.004,y+.022,.071,z-.023,.89],
    ],s,22,28);
    surface(m.accent,22,17,(u,v)=>{
      const [a,b,c]=cap(x+.006+.108*u,(v-.5)*(3.98+.71*u));
      return [a,b+.002,c+.002*s*(2*v-1)];
    });
    tube(m.inner,line(36,t=>cap(x+.004,t*PI*2)),.0035,true);
    if(!k.low) {
      const base=(u,v,d)=>deck(s,1.168+.052*u,.732+.029*v,d+.003);
      aperture(k,base,m.mesh,m.carbon,.1,.68);
    }
  }
}

// Rounded windscreen running into the door lights. Use the same meridians
// to cut the glass, the frame, the padded sill and the dash underneath.
function screen(t,v,d=0) {
  const a=1.36*t;
  const y=.565+.393*sin(v*1.254)-.046*t*t*(.33+.67*v)+d;
  const width=.408-.087*v**2;
  return [1.036-.279*v**1.5+(.441-.25*v)*cos(a)+d,y,(width+d)*sin(a)];
}
function side(s,u,v,d=0) {
  const a=screen(s,v);
  const p=blend([-.348+.326*v,.504+.382*sin(1.34*v),s*(.461-.183*v*v)],a,u);
  p[1]+=.017*sin(PI*u)*v;
  p[2]+=s*(.033*sin(PI*u)+d);
  return p;
}
function roof(x,t,d=0) {
  const a=side(1,x,1);
  const rise=mix(.107,.046,x);
  return [a[0]+(.191*(cos(1.36*t)-cos(1.36)))*x,
    a[1]+rise*(1-t*t)+.027*sin(PI*x)*(1-t*t)+d,mix(t*a[2],.321*sin(1.36*t),x)];
}
function airbox(k) {
  const {m,loft,surface,rod}=k;
  const inlet=loft(m.paint,[[-.745,.711,.814,.053,0,.79],[-.411,.814,.939,.094,0,.71],[-.098,.909,1.035,.125,0,.451],
    [.377,.952,1.045,.122,0,.33],[.732,.954,1.045,.119,0,.36]],1,55,33);
  const port=(u,v,d)=>[.731+d,.999+.044*v,.118*u];
  aperture(k,port,m.carbon,m.black,.098,.384);
  surface(m.accent,39,9,(u,v)=>inlet(mix(-.205,.731,u),(v-.5)*2.693).map((a,i)=>a+(i===1?.002:0)));
  if(!k.distant) {
    rod(m.carbon,[.366,1.042,0],[.366,1.066,0],.033,.024,18);
    loft(m.inner,[[.288,1.066,1.083,.044],[.337,1.056,1.096,.049],[.419,1.057,1.089,.035]],1,15,14);
    rod(m.lens,[.414,1.074,0],[.424,1.074,0],.013);
  }
}

export function cockpit(k,spec,deck) {
  const {m,surface,tube,rod,label,box}=k;
  // The glass faces outward only so the driver has a clear view.
  surface(m.glass,64,32,(u,v)=>screen(2*u-1,v),true);
  surface(m.paint,44,12,(u,v)=>screen(2*u-1,.817+.183*v,.003));
  surface(m.paint,44,34,(u,v)=>roof(u,2*v-1));
  tube(m.inner,line(40,t=>screen(2*t-1,1)),.008);
  const sill=(u,v)=>{
    const [x,y,z]=screen(u,0);
    return [x+.022*v,y-.139*v,z*(1+.095*v)];
  };
  surface(m.paint,52,4,(u,v)=>sill(2*u-1,v));
  tube(m.inner,line(44,t=>screen(2*t-1,0)),.009);
  surface(m.trim,44,12,(u,v)=>screen(2*u-1,.811+.177*v,.005));
  if(!k.clay) label('Rillstone',(u,v)=>screen((.5-u)*1.12,.836+.143*v,.009),
    spec.livery===0 || spec.livery===3 ? '#162136' : '#fff',5.8,.9);
  for(const s of sides) {
    const rear=v=>.342+.093*v+.054*(2*v-1)**6, front=v=>.98-.074*(2*v-1)**6;
    const at=(u,v,d)=>side(s,mix(rear(v),front(v),u),v,d);
    surface(m.glass,38,22,(u,v)=>at(u,.13+.68*v),s<0);
    surface(m.paint,44,8,(u,v)=>side(s,u,.13*v));
    surface(m.paint,44,10,(u,v)=>side(s,u,.81+.19*v));
    surface(m.paint,26,28,(u,v)=>side(s,u*rear(.13+.68*v),.13+.68*v));
    surface(m.paint,9,28,(u,v)=>side(s,mix(front(.13+.68*v),1,u),.13+.68*v));
    for(const f of [0,1]) {
      tube(m.inner,line(21,t=>at(f,.13+.68*t)),.009);
      tube(m.inner,line(25,t=>at(t,.13+.68*f)),.008);
    }
    join(k,m.paint,54,u=>side(s,u,0),u=>deck(s,side(s,u,0)[0],.46),6);
    tube(m.paint,line(28,v=>screen(s,v)),.014);
    tube(m.paint,line(36,u=>side(s,u,1)),.008);
    surface(m.inner,8,24,(u,v)=>blend(screen(s*(1-.048*u),v,-.011),side(s,.962+.038*u,v,-.013),1-u));
    tube(m.inner,line(36,v=>screen(s*.976,.839*v,-.014)),.018);
    if(k.distant) continue;
    // Door seam and fuel filler. Keep the brace behind the driver's eyes.
    tube(m.inner,line(23,v=>side(s,.273-.033*v,v,.003)),.002);
    tube(m.mesh,line(28,u=>side(s,.274+.726*u,.039,.003)),.002);
    const vent=(u,v)=>at(.249+.208*u,.452+.131*v,.004);
    tube(m.mesh,line(36,u=>vent(signedPow(cos(2*PI*u),.44),signedPow(sin(2*PI*u),.44))),.003,true);
    rod(m.black,vent(.964,-.76),vent(.964,.03),.006);
    const fuel=(u,v,d)=>side(s,.142+.058*u,.404+.158*v,d+.003);
    aperture(k,fuel,m.chrome,m.black,.155,.98);
    rod(m.metal,fuel(0,0,.009),fuel(0,0,.018),.037,.031,25);
    tube(m.accent,line(32,t=>fuel(1.1*sin(PI*2*t),1.1*cos(PI*2*t),.006)),.005,true);
    surface(m.carbon,35,10,(u,v)=>{
      const [x,y,z]=side(s,u,.141);
      return [x,y-.359*v,z-s*(.027+.065*v)];
    });
    tube(m.rubber,line(27,t=>side(s,t,.132,-.024)),.018);
    if(!k.clay) {
      for(let i=0;i<2;i++) {
        const flag=(u,v)=>side(s,.22+.076*i+.085*v+.049*u,v,.005);
        surface(i?m.accent:m.trim,5,26,flag);
      }
    }
  }
  airbox(k);
  mirrors(k,spec,deck);
  if(k.distant) return;
  const interior=k.low ? m.inner : lining(k);
  surface(interior,28,26,(u,v)=>roof(u,v*2-1,-.012));
  surface(interior,40,7,(u,v)=>screen(2*u-1,.818+.182*v,-.007));
  if(k.low) {
    tube(m.rubber,line(16,t=>screen(.048+.036*t,.062+.739*t,.008)),.006);
  } else {
    // Park just to the right of the driver's line of sight on the compound curve.
    spec.wiper=windscreen(k,(_,u,v,d)=>screen(u,Math.max(0,v),d),.24,true);
  }
  const [x,y,z]=spec.eye;
  box(m.inner,[.379,.243,0],[1.39,.068,.835]);
  box(m.inner,[.014,.54,0],[.094,.59,.614]);
  k.oval(m.black,[x-.161,y-.152,z],[.11,.295,.185],.18);
  const dash=(t,v)=>{
    const [a,b,c]=screen(t,.025);
    return [mix(x+.525+.03*Math.tanh(c*12),a-.006,v),mix(.594+.032*Math.exp(-(((c-z)/.165)**4)),b-.006,v)
      +.01*sin(PI*v),c*(.92+.08*v)];
  };
  surface(k.low ? m.carbon : dashCloth(),52,12,(u,v)=>dash(2*u-1,v));
  tube(m.rubber,line(42,t=>dash(2*t-1,1)),.012);
  surface(m.rubber,48,6,(u,v)=>{
    const [a,b,c]=dash(2*u-1,0);
    return [a+.019*v,b-.292*v,c];
  });
  if(!k.low) detailing(k, dash, interior);
}

// Carbon tub, roof bows and door surrounds. Give the twill some reflected
// skylight in the shadow of the roof without lighting the outside of the car.
function lining(k) {
  const map=k.m.carbon.map.clone();
  map.repeat.set(59,45);
  return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0x1e2229,
    color:0x2e3137,metalness:.24,roughness:.69,side:T.DoubleSide});
}

function dashCloth() {
  const map=canvasMap(1024,512,(g,w,h)=>{
    const shade=g.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#12161d');shade.addColorStop(.5,'#31343b');
    shade.addColorStop(.95,'#42454c');shade.addColorStop(1,'#161920');
    g.fillStyle=shade;g.fillRect(0,0,w,h);
    for(let i=0;i<28000;i++) {
      g.fillStyle=i%2 ? '#00040c38' : '#96999f28';
      g.fillRect((i*879.274)%w,(i*i*15.971)%h,1.4,2);
    }
    g.fillStyle='#a4a9b3';
    for(let x=0;x<w;x+=9) g.fillRect(x,h-34,5,1.9);
  });
  return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.105,
    roughness:.96,metalness:0,side:T.DoubleSide});
}

function detailing(k,dash,interior) {
  const {m,rod,tube,box,surface}=k;
  const seam=(t,d=.002)=>dash(t,.03).map((p,i)=>p+(i===1?d:0));
  tube(m.rubber,line(43,t=>seam(2*t-1,.003)),.005);
  const header=(t,v)=>screen(t,.825+.162*v,-.015);
  tube(m.rubber,line(48,t=>header(2*t-1,0)),.008);
  tube(interior,line(48,t=>header(2*t-1,.78)),.014);
  for(const t of [-.94,-.73,-.36,0,.36,.73,.94]) {
    const pin=d=>screen(t,.889,d);
    rod(m.black,pin(-.012),pin(-.018),.0075);
    rod(m.metal,pin(-.018),pin(-.019),.0058);
    rod(m.inner,pin(-.019),pin(-.02),.0028,.0028,6);
  }
  for(const s of sides) {
    const frame=v=>screen(s*.968,v,-.02);
    tube(interior,line(30,t=>frame(.83*t)),.0195);
    const boss=frame(.821);
    k.oval(m.rubber,boss,[.049,.037,.035]);
    const bolt=d=>[boss[0]+d,boss[1],boss[2]-s*.025];
    rod(m.mesh,bolt(-.022),bolt(-.043),.015,.012);
    rod(m.metal,bolt(-.043),bolt(-.046),.008,.008,6);
    for(const v of [.048,.141,.671,.705]) rod(m.mesh,frame(v),frame(v+.017),.021,.021,16);
    surface(interior,24,6,(u,v)=>side(s,u,.827+.173*v,-.012));
    tube(m.inner,line(32,u=>side(s,u,.827,-.015)),.019);
    tube(m.rubber,line(32,u=>side(s,u,.143,-.024)),.009);
    rod(m.black,side(s,.27,0,-.044),side(s,.42,.86,-.011),.027);
  }
  // Door release on the driver's left jamb, including the two hinge
  // fasteners, lock pin and the yellow direction marker on the bracket.
  const pin=(y,z,x=.939)=>[x,y,z];
  box(interior,pin(.604,-.369,.999),[.122,.115,.037]);
  box(m.black,pin(.604,-.369),[.008,.116,.038]);
  for(const height of [.555,.652]) {
    rod(m.mesh,pin(height,-.369),pin(height,-.369,.929),.0085);
    rod(m.metal,pin(height,-.369,.929),pin(height,-.369,.927),.006,.006,6);
  }
  const anodized=new T.MeshStandardMaterial({color:0xb70e19,roughness:.42,metalness:.41,emissive:0x500309});
  rod(m.mesh,pin(.608,-.369),pin(.608,-.369,.918),.014);
  rod(anodized,pin(.608,-.369,.918),pin(.608,-.369,.902),.012);
  rod(m.metal,pin(.608,-.369,.902),pin(.608,-.369,.899),.005,.005,6);
  // Bring the lever around the scuttle lip before it drops down the
  // side of the tub. Both the joint and fingertip pad sit aft of the dash.
  tube(anodized,[pin(.61,-.369,.91),pin(.606,-.369,.885),pin(.567,-.359,.883),pin(.562,-.359,.875)],.006,false,16);
  k.oval(anodized,pin(.562,-.359,.875),[.008,.008,.009]);
  const yellow=new T.MeshBasicMaterial({color:0xfada26,side:T.DoubleSide});
  surface(yellow,2,2,(u,v)=>pin(.623+.01*v,-.373+.008*u,.933));
  surface(yellow,2,2,(u,v)=>pin(.633+.01*v,-.369+.010*(2*u-1)*(1-v),.933));
  const plenum=(u,v)=>dash(.142+.31*u,.3+.204*v).map((p,j)=>p+(j===1?.004:0));
  surface(m.black,12,4,plenum);
  for(let i=0;i<8;i++) rod(m.mesh,plenum(.05+.119*i,.08),plenum(.11+.119*i,.91),.002);
  for(const t of [-.63,-.51,-.33,-.19,.08,.52]) {
    const stud=d=>dash(t,.13).map((p,j)=>p+(j===1 ? d : 0));
    rod(m.black,stud(-.003),stud(.003),.0075);
    rod(m.metal,stud(.003),stud(.004),.005);
    rod(m.inner,stud(.004),stud(.005),.0028,.0028,6);
  }
  for(const t of [-.73,.155,.61]) tube(m.black,line(16,u=>dash(t,u)),.0025);
}
