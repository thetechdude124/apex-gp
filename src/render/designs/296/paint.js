import { mix, sides } from '../surfaces.js';

export function wordmark(k,point) {
  if(!k.clay) k.label('EMBERFIN',point,'#fff',5);
}

// Draw in the badge's own coordinates so small marks on the nose and
// wheel remain legible without a network dependency or a font icon.
export function badge(g,w,h,_shape=true,ink='#ebedf0') {
  g.save();
  g.fillStyle=ink; g.textAlign='center'; g.textBaseline='middle';
  g.font='bold '+h*.76+'px sans-serif';
  g.fillText('EF',w/2,h/2,w*.94);
  g.restore();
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
      k.label('Emberfin Rondo',decal,k.contrast,5.88,.87);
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
