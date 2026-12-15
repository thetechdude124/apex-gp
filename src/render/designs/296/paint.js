import { mix, sides } from '../surfaces.js';

export function wordmark(k,point) {
  if(k.clay) return;
  k.graphic((g,w,h)=>{
    g.fillStyle='#fff';
    g.font='bold '+h*.94+'px "Liberation Serif",serif';
    g.textAlign='center';
    g.fillText('Ferrari',w*.5,h*.818,w*.962);
    g.fillRect(.083*w,.176*h,.842*w,.063*h);
  },point,5.1);
}

// Draw in the badge's own coordinates so small marks on the nose and
// wheel remain legible without a network dependency or a font icon.
export function badge(g,w,h,shield=true,ink='#ebedf0') {
  g.save();
  g.scale(w/100,h/128);
  if(shield!==null) {
    g.lineWidth=5;
    g.strokeStyle='#171717';
    g.fillStyle='#ffcf09';
    g.beginPath();
    if(shield) {
      g.moveTo(4,7);g.quadraticCurveTo(50,-1,96,7);
      g.bezierCurveTo(96,71,89,100,50,125);
      g.bezierCurveTo(11,100,4,71,4,7);
    } else g.rect(6,3,88,122);
    g.closePath(); g.fill(); g.stroke();
    ['#00834a','#fff','#da1221'].forEach((c,i)=>{
      g.fillStyle=c;g.fillRect(10+27*i,9,27,9);
    });
    g.fillStyle='#111';
    g.font='italic bold 15px serif';g.textAlign='center';
    g.fillText(shield?'S     F':'Ferrari',50,110);
  } else g.fillStyle=ink;
  if(typeof Path2D==='undefined') { g.restore(); return; }
  const horse=new Path2D('M30 26 L27 18 L36 24 Q45 19 52 34 L56 29 L55 39 L60 38 L56 46 Q51 52 61 58 Q72 59 76 48 Q67 28 90 28 Q78 34 84 43 Q91 61 74 65 Q76 73 68 78 L77 87 L67 101 L60 101 L65 94 L69 87 L55 79 L58 89 L43 96 L37 95 L41 90 L51 86 L47 75 L39 61 L30 63 L27 78 L20 82 L22 58 L33 55 L20 48 L12 58 L11 51 L18 40 L36 46 L40 34 L33 32 L23 39 L18 36 Z');
  g.fill(horse);g.restore();
}

export function ferrariStripes(k,v,project,steps) {
  if(k.clay || v===1) return;
  const {m,surface}=k;
  const band=(mat,l,r)=>surface(mat,k.distant?1:6,steps,(u,t)=>project(mix(l,r,u),t));
  if(v===0) band(m.trim,-.095,.095);
  if(v===2) band(m.accent,-.139,.139);
  if(v===3) {
    band(m.trim,-.123,-.042);
    band(m.accent,.042,.123);
  }
}

export function graphics(k,{livery:v},{deck,flank}) {
  const {surface,m,graphic,tube}=k;
  ferrariStripes(k,v,(z,t)=>deck(1.361+1.106*t,z,.003),49);
  ferrariStripes(k,v,(z,t)=>deck(-1.89+.76*t,z,.003),26);
  if(v===1) {
    const flash=(u,t)=>deck(2.463-.014*t,.643*(2*u-1),.003);
    surface(m.accent,64,3,flash);
    for(const s of sides) surface(m.accent,16,8,(u,t)=>deck(
      2.459-.067*t-.093*u*t,s*(.463+.228*u+.023*t),.003));
  }
  const nose=(u,t)=>deck(2.431-.051*t,.017*(1-2*u),.01);
  graphic((g,w,h)=>badge(g,w,h,false),nose,.7,6,5);
  graphic((g,w,h)=>badge(g,w,h,null),(u,t)=>[-1.918,.65+.064*t,.051*(u-.5)],.82,4,4);
  for(const s of sides) {
    const side=(x,y,d=.003)=>flank(x,y,s,d);
    graphic(badge,(u,t)=>side(.94+s*(u-.5)*.079,.501+.111*t,.011),.765,10,10);
    surface(m.accent,41,4,(u,t)=>side(.954-1.736*u,.165+.076*u+.042*t*u+.01*t));
    if(v===1) {
      surface(m.trim,34,3,(u,t)=>side(.916-1.685*u,.148+.077*u+.011*t));
      graphic((g,w,h)=>{
        ['#008652','#fff','#de1619'].forEach((c,i)=>{g.fillStyle=c;g.fillRect(i*w/3,0,w/3+1,h);});
      },(u,t)=>side(.669+s*.501*(u-.5),.18+.012*t-.021*u*s,.007),30);
    }
    if(!k.distant) {
      // Factory speed lines sweep over the haunches, following the
      // actual crown so the pattern rolls over the top of the wheel.
      for(let j=0;j<13;j++) {
        const q=j/12;
        surface(m.trim,25,3,(u,t)=>{
          const x=mix(-.389-.332*q,-.821-.077*q,u);
          const y=.268+.341*q+.039*u+.021*t*u;
          return side(x,y,.004);
        });
        surface(m.trim,21,3,(u,t)=>{
          const x=mix(1.265,1.737+.178*q,u);
          return deck(x,s*(.328+.369*q+.014*t*(1-u)+.045*u),.002);
        });
      }
      const decal=(u,t)=>{
        const x=-1.206+s*(u-.5)*.585;
        return deck(x,s*(.993-.103*t),.006);
      };
      k.label('296 GT3',decal,k.contrast,5.88,.87);
      tube(m.accent,[side(.878,.152),side(.258,.174),side(-.277,.204),side(-.772,.232)],.004);
    }
    if(v!==1) {
      graphic((g,w,h)=>{
        g.fillStyle='#fff';g.fillRect(0,0,w,h);
        g.fillStyle='#121316';g.fillRect(0,0,w,.206*h);
        g.fillStyle='#fff';g.textAlign='center';g.font='bold 130px Arial';
        g.fillText('GT3',w/2,h*.166);
        g.fillStyle='#15151b';g.font='italic 900 601px Arial';
        g.fillText(k.number,w*.46,h*.885,w*.937);
      },(u,t)=>side(.167+s*.397*(u-.5),.244+t*.349,.006),1.13);
    }
  }
}
