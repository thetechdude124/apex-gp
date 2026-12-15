import * as T from 'three';
import { canvasMap, arc, PI, sin, cos, sides, signedPow } from './surfaces.js';

function lettering(color, open, id, front=true, sf21=false) {
  const f2=id==='formB', amg=id==='mercedes', pirelli=amg || id==='volante' || id==='marlow', oreca=id==='proto2', vantage=id==='ashford';
  return canvasMap(1024,1024,g=>{
    g.translate(512,512);
    function line(radius, width, ink, length = PI) {
      g.strokeStyle=ink; g.lineWidth=width;
      g.beginPath(); g.arc(0,0,radius,-PI/2-length,-PI/2+length); g.stroke();
    }
    function word(text, radius, px, spacing, ink) {
      g.save(); g.rotate(-(text.length-1)*spacing/2);
      g.fillStyle=ink; g.font='italic 900 '+px+'px Arial, sans-serif';
      g.textAlign='center'; g.textBaseline='middle';
      for (const c of text) { g.fillText(c,0,-radius); g.rotate(spacing); }
      g.restore();
    }
    if(vantage) {
      for(let j=0;j<2;j++) {
        line(408,43,'#1a4288',.438);
        word('MICHELIN',408,39,.092,'#f7f8fa');
        g.save();g.rotate(-.422);line(408,43,'#f9d126',.055);g.restore();
        g.rotate(PI/2);word('PILOT SPORT',394,15,.032,'#bebfc1');
        g.rotate(PI/2);
      }
      return;
    }
    const gold = open ? color : '#ffd154';
    if(f2) {
      if(sf21) {
      // The sidewall is almost half the tyre radius on the 13-inch rim.
      line(445,2,'#454448'); line(299,3,'#39373c');
      for(let i=0;i<2;i++) {
        word(i?'P ZERO':'PIRELLI',398,74,.129,gold);
        if(!i) line(439,12,gold,.45);
        g.rotate(PI/2);
        line(402,32,gold,.87);
        word(i?'ROTATION  >>>':'P ZERO     F1',356,14,.035,'#8b8786');
        g.rotate(PI/2);
      }
      return;
    }
    line(449,2,'#48484a'); line(348,4,'#38383b');
      for(let j=0;j<2;j++) {
        word(j?'P ZERO':'PIRELLI',402,j?50:57,.088,gold);
        if(!j) { g.save(); g.rotate(.022); line(425,7,gold,.275); g.restore(); }
        g.rotate(PI/2);
        line(406,28,gold,1.115);
        line(424,2,'#858486',1.11);
        word(j?'O U T S I D E':'P I R E L L I   R A C I N G',367,13,.024,'#adadb1');
        g.rotate(PI/2);
      }
      return;
    }
    if(sf21) {
      // The sidewall is almost half the tyre radius on the 13-inch rim.
      line(445,2,'#454448'); line(299,3,'#39373c');
      for(let i=0;i<2;i++) {
        word(i?'P ZERO':'PIRELLI',398,74,.129,gold);
        if(!i) line(439,12,gold,.45);
        g.rotate(PI/2);
        line(402,32,gold,.87);
        word(i?'ROTATION  >>>':'P ZERO     F1',356,14,.035,'#8b8786');
        g.rotate(PI/2);
      }
      return;
    }
    line(449, 2, '#4a494b'); line(364, 3, '#333438');
    for (let i=0;i<2;i++) {
      if(id==='proto1') {
        line(411,57,'#133995',.568);
        word('MICHELIN',412,49,.109,'#fff');
        g.rotate(.49); line(411,57,'#f6d448',.051);
        g.rotate(PI/2-.49); line(411,55,'#ecedef',.578);
        for(const side of sides) {
          g.save(); g.rotate(side*.493);
          line(397,27,'#0b45ad',.074);
          g.rotate(side*.087); line(425,27,'#0b45ad',.055);
          g.restore();
        }
        word('PILOT SPORT',408,25,.057,'#101525');
        g.rotate(PI/2);
        continue;
      }
      word(oreca ? 'GOODYEAR' : pirelli ? (i ? 'P ZERO' : 'PIRELLI') : i ? 'RACING' : 'TYREX',408,oreca ? 60 : 53,oreca ? .121 : .092,gold);
      if (!i) {
        g.save(); g.rotate(.059); line(429,6,gold,.27); g.restore();
      }
      g.rotate(PI/2);
      line(411,open ? 8 : 5,gold,.89);
      line(426,2,'#767779',.86);
      word(i ? 'ROTATION   >>>' : oreca ? 'EAGLE   F1' : amg ? (front ? '325/680  R18' : '325/705  R18') : pirelli ? 'GT3  R18' : '305/720  R18',389,15,.031,'#a9aaae');
      g.rotate(PI/2);
    }
  });
}

function treadMap() {
  return canvasMap(512,1024,(g,w,h)=>{
    let seed = 226;
    const random = () => ((seed = seed*16807%2147483647)/2147483647);
    const image = g.createImageData(w,h);
    for (let x=0;x<w;x++) {
      const line = 21 + 5*random() + 2*sin(x*.061)**2 - 16*(x/w*2-1)**6;
      for (let y=0;y<h;y++) {
        const a=(y*w+x)*4;
        const v=line+random()*13;
        image.data[a]=v; image.data[a+1]=v; image.data[a+2]=v+1; image.data[a+3]=255;
      }
    }
    g.putImageData(image,0,0);
  });
}

export function tireHalfWidth({open,id,sf21}, front) {
  if(sf21) return front ? .1525 : .2025;
  if (id==='proto1') return front ? .145 : .17;
  if (id==='mercedes') return .1625;
  if (id==='volante' || id==='proto2') return front ? .15 : .155;
  if (!open) return front ? .15 : .163;
  if(id==='formB') return front ? .1524 : .174;
  return front ? .153 : id==='formA' ? .201 : .185;
}

function alloyColor({id,index,study,livery,sf21}) {
  if(sf21) return 0xc1bcb5;
  if(id==='mercedes') return [0x353b41,0x41454c,0x947846,0x53565a][livery];
  if(id==='marlow') return [0x444954,0x303237,0x858890,0x363c46][livery];
  if(id==='proto2') return [0x54565c,0x414349,0x81848b,0xa28a5e][livery];
  if(id==='formB') return 0xc9c9cc;
  if(id==='proto1') return 0x63656a;
  if(study && id==='falke') return [0x47484e,0x797e86,0x636873,0x987345][livery];
  if(study && id==='ashford') return [0x41444c,0x987349,0x363741,0x50545b][livery];
  if(study) return [0x595b60,0xaeb3bb,0x53545a,0x9b7952][livery];
  return id==='volante' ? [0x54545d,0x93969d,0xb8974f,0x55575a][livery] : [0x45464d,0xb7bdc6,0x28282a,0xbb8948][index];
}

// Fixed wheels for the middle distances. Keep the axle positions and
// rim colour, then drop the tyre shoulders and centre locks farther away.
export function fixedWheels(k, spec, wheels, far) {
  const {add,m} = k, n = far ? 12 : 16;
  // The single shell material reflects less of the dark surroundings than
  // polished metal. Match the rim's apparent brightness and the FA cover.
  const alloy = new T.MeshStandardMaterial({color:spec.id==='formA' && !spec.sf21 ? 0x292c32 : alloyColor(spec)});
  alloy.color.multiplyScalar(.57);
  const spokes = far ? 6 : 8;
  for (const w of wheels) {
    const {x,y:r,z} = w.steer.position, half = tireHalfWidth(spec,w.front);
    const face = z + Math.sign(z)*half;
    const tyre = far ? new T.CylinderGeometry(r,r,2*half,n) : new T.LatheGeometry([
      [0,-half],[r-.035,-half],[r,-half+.033],[r,half-.033],[r-.035,half],[0,half],
    ].map(([u,v])=>new T.Vector2(u,v)),n);
    add(m.rubber,tyre.rotateX(PI/2).translate(x,r,z));
    const disk = (mat,radius,d) => add(mat,new T.CircleGeometry(radius,n).translate(x,r,face+Math.sign(z)*d));
    disk(alloy,spec.sf21?.172:.224,.002);
    if (spec.id !== 'formA' || spec.sf21) {
      disk(m.inner,spec.sf21?.151:.201,.004);
      for(let i=0;i<spokes;i++) add(alloy,new T.PlaneGeometry(spec.sf21?.13:.194,.024)
        .translate(spec.sf21?.086:.113,0,0).rotateZ(arc(i,spokes)).translate(x,r,face+Math.sign(z)*.006));
    }
    if (!far) {
      disk(m.inner,.056,.008);
      disk(m.gold,.025,.01);
    }
  }
}

// The review cars have a dished, forged wheel. Each spoke has a rounded
// section, forks above the hub and lands inside the lip of the barrel.
function studyRim(k,alloy,half,index,band,rsr) {
  const {surface,m,rod}=k, count=rsr?10:6;
  band(alloy,.216,.006,half-.014);
  band(m.metal,.223,.002,half-.003);
  for(let i=0;i<count;i++) {
    const a=arc(i,count);
    for(const s of sides) {
      surface(alloy,15,10,(u,t)=>{
        const distance=.046+.176*u;
        const fork=s*(rsr?.027*u**1.81:.048*u**1.32);
        const w=(rsr?.011-.005*sin(PI*u):.012-.006*sin(PI*u)-.003*u)*cos(2*PI*t);
        const depth=.013*sin(2*PI*t);
        return [distance*cos(a)-(fork+w)*sin(a),distance*sin(a)+(fork+w)*cos(a),
          half-.036+.027*sin(PI*.806*u)-.009*u**4+depth];
      });
    }
    const x=.073*cos(a), y=.073*sin(a);
    rod(m.inner,[x,y,half-.022],[x,y,half-.011],.0045);
  }
}

export function wheels(k, spec, color) {
  const {m, body, low, add, surface, rod, plate, flush, own, count} = k;
  const {open, id, index, a, b, track} = spec;
  const ferrari = id==='volante';
  const formA = id==='formA', f2=id==='formB';
  const rubber = new T.MeshStandardMaterial({color:0x18181a,roughness:.76,metalness:.04,side:T.DoubleSide});
  const tread = low ? rubber : new T.MeshStandardMaterial({map:treadMap(),roughness:.78,side:T.DoubleSide});
  const alloy = new T.MeshStandardMaterial({color:alloyColor(spec),metalness:.78,roughness:.29});
  const wall = low ? null : new T.MeshStandardMaterial({map:lettering(color,open,id,true,spec.sf21),transparent:true,depthWrite:false,roughness:.69});
  const discMat = new T.MeshStandardMaterial({ color:0x635e58,metalness:.64,roughness:.55,emissive:0xff3e08,emissiveIntensity:0 });
  const caliper = new T.MeshStandardMaterial({color:id==='proto1'?0x756753:id==='ashford'?0x887256:f2 ? 0x796648 : 0xde2815,metalness:.35,roughness:.28});
  const result = [];
  // Build one complete wheel for each axle, including its own upright.
  for (const front of [true,false]) {
    const half = tireHalfWidth(spec,front);
    const sidewall = !low && !front && id==='mercedes' ? wall.clone() : wall;
    if (sidewall !== wall) sidewall.map = lettering(color,open,id,false);
    const r = ferrari ? (front ? .34 : .355) : front ? spec.radius : spec.rearRadius ?? spec.radius;
    const z = ferrari ? (front ? .863 : .855)
      : id==='marlow' ? (front ? .8725 : .858)
      : spec.p2 ? (front ? spec.frontTrack : spec.rearTrack)/2 : track-half, n = count(96);
    const shoulder = r-.034;
    const profile = spec.sf21 ? [
      [.164,-half+.013],[.19,-half+.003],[.256,-half-.003],[.284,-half],
      [.308,-half+.006],[.324,-half+.017],[.333,-half+.029],[r,-half+.043],
      [r,half-.043],[.333,half-.029],[.324,half-.017],[.308,half-.006],
      [.284,half],[.256,half+.003],[.19,half-.003],[.164,half-.013]
    ] : [[.223,-half+.012],[.239,-half],[shoulder-.024,-half-.003],[shoulder,-half],
      [r-.019,-half+.005],[r-.008,-half+.015],[r-.002,-half+.025],[r,-half+.045],
      [r,half-.045],[r-.002,half-.025],[r-.008,half-.015],[r-.019,half-.005],
      [shoulder,half],[shoulder-.024,half+.003],[.239,half],[.223,half-.012]];
    const lathe = (mat, pairs) => add(mat, new T.LatheGeometry(pairs.map(([x,y]) => new T.Vector2(x,y)),n).rotateX(PI/2));
    lathe(rubber,profile);
    if (!low) {
      surface(tread,12,96,(u,v)=>{
        const radius = r+.0007-.003*(u*2-1)**8;
        return [radius*cos(2*PI*v),radius*sin(2*PI*v),(u*2-1)*(half-.025)];
      });
      const ring = new T.RingGeometry(spec.sf21?.18:.232,shoulder,n);
      const {position, uv} = ring.attributes;
      for(let i=0;i<position.count;i++) uv.setXY(i,.5+position.getX(i)/(2*r),.5+position.getY(i)/(2*r));
      add(sidewall,ring.translate(0,0,half+.0037));
    }
    if(spec.sf21) {
      // Recessed magnesium barrel with ten swept, tapered spokes. Scale
      // only the hard parts, preserving the tyre's full section width.
      lathe(m.inner,[[.17,half],[.16,half],[.155,half-.025],[.155,-half],[.169,-half],[.17,half]]);
      lathe(alloy,[[.154,half-.086],[.159,half-.025],[.165,half-.006],[.173,half-.005],[.178,half-.015]]);
      add(alloy,new T.TorusGeometry(.168,.005,low?4:8,n).translate(0,0,half-.004));
      const disk=(mat,r,d,w,seg=n)=>add(mat,new T.CylinderGeometry(r,r,w,seg).rotateX(PI/2).translate(0,0,d));
      disk(m.inner,.159,-half+.01,.018);
      disk(discMat,.137,half-.092,.023);
      disk(m.mesh,.068,half-.073,.028);
      for(let i=0;i<10;i++) {
        const a=arc(i,10);
        surface(alloy,12,10,(u,v)=>{
          const d=.039+.126*u, w=(.011-.005*sin(PI*u))*cos(2*PI*v)+.014*u*u;
          return [d*cos(a)-w*sin(a),d*sin(a)+w*cos(a),half-.047+.018*sin(PI*u)-.009*u+.011*sin(2*PI*v)];
        });
        if(!low) rod(m.black,[.049*cos(a),.049*sin(a),half-.032],[.049*cos(a),.049*sin(a),half-.027],.004,.004,6);
      }
      disk(alloy,.051,half-.045,.032);
      disk(m.inner,.039,half-.027,.023,24);
      disk(m.metal,.031,half-.013,.026,12);
      disk(m.black,.018,half-.001,.01,16);
      if(!low) add(m.chrome,new T.TorusGeometry(.029,.0025,6,40).translate(0,0,half));
    } else {
      lathe(m.inner,[[.232,half],[.219,half],[.214,half-.023],[.214,-half],[.232,-half],[.232,half]]);
      const band = (mat,radius,thick,depth)=>add(mat,new T.TorusGeometry(radius,thick,low?4 : 8,n).translate(0,0,depth));
      band(alloy,.226,.006,half);
      const disk = (mat, radius, depth, thick, seg=n) =>
        add(mat,new T.CylinderGeometry(radius,radius,thick,seg).rotateX(PI/2).translate(0,0,depth));
      if(open) {
        disk(m.inner,.222,-half+.006,.012);
        if (!low) {
          band(m.mesh,.203,.007,-half);
          band(m.rubber,.254,.002,-half);
        }
      }
      const discR = id==='mercedes' ? (front ? .195 : .1775) : ferrari ? (front ? .2 : .166) : .187;
      disk(discMat,discR,half-.077,ferrari ? (front ? .036 : .032) : .024);
      disk(m.inner,.089,half-.065,.033,24);
      if (!low) {
        band(m.metal,id==='mercedes' ? discR+.001 : discR,.002,half-.067);
        for(let i=0;i<24;i++) {
          const t=arc(i,24);
          for(const d of [.109,.134,.16]) {
            const a=t+2*d;
            rod(m.inner,[d*cos(a),d*sin(a),half-.066],[d*cos(a),d*sin(a),half-.063],.004,.004,6);
          }
        }
      }
      if (formA) {
        // Shallow dished wheel cover with a machined vent ring and a deep
        // centre-lock recess. All radial measurements share the tyre axis.
        lathe(m.mesh,[[.048,half-.034],[.051,half-.024],[.067,half-.011],
          [.083,half-.006],[.129,half-.003],[.166,half-.004],[.193,half-.008],
          [.202,half-.012],[.219,half-.012],[.224,half-.018]]);
        band(m.inner,.061,.004,half-.014);
        band(m.metal,.073,.002,half-.008);
        band(m.inner,.183,.004,half-.006);
        band(m.metal,.21,.002,half-.009);
        if(!low) {
          band(m.carbon,.142,.002,half-.003);
          for(let i=0;i<24;i++) {
            const t=arc(i,24);
            surface(m.black,10,2,(u,v)=>{
              const a=t+.147*u+.017*v;
              const d=.191+.01*v+.002*Math.sin(PI*u);
              return [d*cos(a),d*sin(a),half-.005-.003*v];
            });
            if(i%3===0) rod(m.metal,[.097*cos(t),.097*sin(t),half-.009],
              [.097*cos(t),.097*sin(t),half-.003],.003,.003,6);
          }
        }
      } else if(spec.p2) {
        band(alloy,.215,.005,half-.012);
        band(m.metal,.224,.0018,half-.001);
        for(let i=0;i<15;i++) {
          const a=arc(i,15);
          surface(alloy,12,9,(u,t)=>{
            const x=.043+.177*u, y=cos(t*PI*2)*(.008+.004*(2*u-1)**4);
            return [x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),half-.037+.026*sin(PI*u*.82)+.012*sin(t*PI*2)];
          });
        }
      } else if(ferrari && !low) {
        // Seven paired forged spokes, with a raised outer rib and a deep hub.
        band(alloy,.215,.005,half-.007);
        band(m.chrome,.228,.0017,half+.004);
        for(let j=0;j<7;j++) for(const s of sides) {
          const a=arc(j,7);
          surface(alloy,17,12,(u,t)=>{
            const x=.043+.178*u, y=s*(.009+.005*u)+(.008-.002*sin(PI*u))*cos(2*PI*t);
            return [x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),
              half-.037+.029*sin(PI*.749*u)+.011*sin(2*PI*t)];
          });
        }
      } else if(f2 && !low) {
        // Eight tapering, dished magnesium spokes on the 18-inch O.Z.
        lathe(alloy,[[.213,half-.061],[.209,half-.012],[.223,half],[.235,half-.002],[.235,half-.028]]);
        band(m.chrome,.222,.002,half+.002);
        for(let j=0;j<8;j++) {
          const a=arc(j,8);
          surface(alloy,16,12,(u,v)=>{
            const r=.042+.174*u, t=2*PI*v;
            const w=(.019-.007*sin(PI*u)+.01*u**5)*signedPow(cos(t),.55);
            const d=.014*signedPow(sin(t),.58);
            return [r*cos(a)-w*sin(a),r*sin(a)+w*cos(a),half-.031-.022*sin(PI*u)+d+.017*u];
          });
        }
        disk(alloy,.068,half-.037,.03);
        band(m.inner,.051,.006,half-.013);
      } else if((spec.study || id==='proto1') && !low) {
        studyRim(k,alloy,half,index,band,id==='falke' || id==='marlow' || id==='mercedes' || id==='proto1');
      } else {
        const num=f2 ? 8 : id==='volante' ? 10 : [10,7,6,8][index];
        for (let i=0;i<num;i++) {
          const t=arc(i,num);
          const shape = (pts)=>plate(alloy,pts.map(([x,y])=>[x*cos(t)-y*sin(t),x*sin(t)+y*cos(t)]),half-.032,.027,.002);
          if(index===2 || index===0 || id==='volante') {
            for (const s of sides) shape([[.044,0],[.081,0],[.218,s*.033],[.218,s*.05],[.111,s*.02],[.044,s*.016]]);
          } else shape([[.04,-.015],[.095,-.014],[.22,.004],[.22,.037],[.18,.022],[.04,.015]]);
        }
      }
      disk(alloy,.059,half-.037,.041,24);
      // Recess the centre lock inside the outer face of the wheel.
      const lock=half-(f2 ? .012 : spec.p2 ? .006 : 0);
      disk(m.inner,.046,(f2 ? lock : half)-.015,.021,24);
      disk(id==='ashford' || id==='proto1'?m.mesh:formA || f2 ? m.gold : open ? m.metal : m.gold,.035,lock-.003,.027,12);
      disk(m.black,.019,lock+.012,.007,20);
      if (!low) {
        band(m.metal,.019,.002,lock+.015);
        band(m.chrome,.033,.0015,lock+.01);
        for(let i=0;i<6;i++) {
          const t=arc(i,6);
          rod(m.metal,[.05*cos(t),.05*sin(t),half-.02],[.05*cos(t),.05*sin(t),half-.01],.005,.005,6);
        }
      }
    }
    const spin = new T.Group(), meshes = flush(spin);
    const fixed = new T.Group();
    if(spec.sf21) plate(m.inner,[[-.115,-.044],[-.141,0],[-.112,.088],[-.08,.094],[-.068,.022]],half-.091,.043);
    else plate(caliper,[[-.19,-.027],[-.2,.025],[-.17,.108],[-.127,.142],[-.092,.108],[-.139,.02],[-.146,-.03]],half-.079,.08);
    flush(fixed);
    for(const s of sides) {
      const steer = new T.Group(), rolling = spin.clone();
      steer.position.set(front?a:-b,r,s*z);
      if (s<0) rolling.rotation.y=PI;
      const bracket=fixed.clone(); bracket.scale.z=s;
      steer.add(rolling,bracket); body.add(steer);
      const part = mat => rolling.children[spin.children.indexOf(meshes.get(mat))];
      result.push({steer,spin:rolling,front,disc:part(discMat),walls:low?[]:[part(sidewall)]});
    }
  }
  function setCompound(hex) {
    if (!open || !wall) return;
    wall.map.dispose(); wall.map=lettering(hex,true,id,true,spec.sf21);
  }
  own.add(rubber);
  return { wheels:result, setCompound };
}
