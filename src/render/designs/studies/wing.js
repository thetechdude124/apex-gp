import { ExtrudeGeometry, Path, Shape } from 'three';
import { mix, PI, sides, sin } from '../surfaces.js';
import { foil } from '../aero.js';
import { porscheMark } from './markings.js';
import { join, line } from './skin.js';

// Keep the trailing edge near the same station as the fourth Round 7
// wing. Most of the added chord is at the front of the section.
export function wingPlan(rsr,v) {
  if(!rsr) return {span:.981,chord:.347,pitch:.082,height:1.099};
  return {
    span:[1.013,1.031,1.063,1.048][v],
    chord:[.362,.377,.392,.383][v],
    pitch:[.072,.085,.111,.096][v],
    height:[1.147,1.156,1.174,1.161][v],
  };
}

// Machined slots are holes through the endplate. Leave a continuous web
// of carbon between their lower edges and the foil's pressure surface.
function endplate(k,{x,y,c,r,z},v,bolt) {
  const {m,rod,surface,tube}=k, s=Math.sign(z);
  const bottom=v===2?-.135:-.112;
  if(k.distant) {
    // The slots are too small to resolve. Preserve the tip and its rolled foot.
    k.plate(m.carbon,[[x+.035,y-.039],[x+.03,y+.064],[x-c-.022,y+r+.056],
      [x-c-.017,y-.026],[x-c+.084,y+bottom],[x-.064,y+bottom]],z);
    surface(m.carbon,5,1,(u,t)=>[x-.064-u*(c-.151),y+bottom+.012*t,
      z+s*(v===2?.053:.037)*t*sin(PI*u)]);
    return;
  }
  const panel=new Shape();
  panel.moveTo(.035,-.039);
  panel.lineTo(.035,.019);
  panel.quadraticCurveTo(.031,.057,-.032,.064);
  panel.lineTo(-c+.061,r+.056);
  panel.quadraticCurveTo(-c-.022,r+.067,-c-.022,r+.033);
  panel.lineTo(-c-.017,-.026);
  panel.bezierCurveTo(-c-.014,-.062,-c+.046,-.035,-c+.059,-.069);
  panel.lineTo(-c+.084,bottom+.006);
  panel.lineTo(-.064,bottom);
  panel.quadraticCurveTo(.012,bottom-.005,.035,-.039);
  panel.closePath();
  const arc=(u,h)=>[x-.072-u*(c-.103),y+.064+(r-.008)*u+h,z+s*.008];
  for(let j=0;j<(v===0?1:2);j++) {
    const start=.168+.172*j;
    const h=-.026-.02*j;
    const slot=new Path();
    const at=(u,d)=>{const [a,b]=arc(u,h+d);return [a-x,b-y];};
    slot.moveTo(...at(start,.005));
    slot.lineTo(...at(.878,.005));
    slot.quadraticCurveTo(...at(.921,0),...at(.878,-.005));
    slot.lineTo(...at(start,-.005));
    slot.quadraticCurveTo(...at(start-.047,0),...at(start,.005));
    panel.holes.push(slot);
  }
  const depth=.011;
  k.add(m.carbon,new ExtrudeGeometry(panel,{depth,curveSegments:k.low?3:9,
    bevelEnabled:!k.low,bevelSegments:2,bevelSize:.0015,bevelThickness:.0015}).translate(x,y,z-depth/2));
  tube(m.accent,[[x+.035,y+.004,z+s*.006],[x+.025,y+.042,z+s*.006],
    [x-.008,y+.058,z+s*.007],...line(19,t=>arc(t,-.001))],.0038);
  // A short, rolled foot curls up outboard of the endplate. Its inside
  // edge is bonded along the lower section of the plate.
  const foot=(u,t,d=0)=>{
    const size=v===2?.053:.037;
    return [x-.064-u*(c-.151)-.017*t,
      y+bottom+.014+.006*u+t*t*(.009+.016*u)+d,
      z+s*size*t*(.135+.865*sin(PI*u)**.54)];
  };
  for(const d of [0,-.005]) surface(m.carbon,30,7,(u,t)=>foot(u,t,d));
  join(k,m.mesh,30,u=>foot(u,1),u=>foot(u,1,-.005));
  tube(m.accent,line(29,u=>foot(u,1)),.0021);
  if(k.low) return;
  // Index marks and a pivot set into the plate, beneath the aft slot.
  const hinge=[x-.272,y+.031,z+s*.006];
  for(let i=0;i<5;i++) {
    const dx=-.031-.001*i, dy=.011-.011*i;
    const [a,b,d]=hinge;
    rod(m.metal,[a+dx,b+dy,d-.003*s],[a+dx,b+dy,d+.003*s],.004);
    rod(m.inner,[a+dx,b+dy,d],[a+dx,b+dy,d+.004*s],.0027);
  }
  bolt(...hinge,.007);
}

export function wing(k,{variant:v},{deck,tail,rsr}) {
  const {m,surface,plate,tube,rod}=k;
  const {span,chord,pitch,height:h}=wingPlan(rsr,v);
  const leading=tail+chord-.228;
  const station=f=>[leading+.038*f**4,h+.017*f**4,chord-.018*f*f,pitch+.009*f*f,.054];
  const blade=foil(k,m.carbon,span,station,74);
  // Separate return flange and the upright edge strip along the trailing edge.
  const lip=(u,t)=>{const [x,y,z]=blade(2*u-1,1);return [x-.002*t,y+t*(rsr?(v===2?.023:.017):.012),z];};
  join(k,m.mesh,68,u=>blade(2*u-1,.977),u=>lip(u,0));
  surface(m.carbon,68,3,lip);
  tube(m.accent,line(72,u=>lip(u,1)),.0025);
  if(!k.clay) {
    surface(m.accent,62,4,(u,t)=>{
      const [x,y,z]=blade(2*u-1,.172+.055*t);
      return [x,y+.001,z];
    });
  }
  if(rsr) {
    porscheMark(k,(u,t)=>{
      const [x,y,z]=blade((u-.5)*1.538,.838-.473*t);
      return [x,y+.002,z];
    });
    // Thin anti-chafe strip and fasteners along the upturned trailing lip.
    surface(m.mesh,74,3,(u,t)=>{
      const [x,y,z]=blade(2*u-1,.939+.015*t);
      return [x,y+.001,z];
    });
    if(!k.low) for(let i=0;i<17;i++) {
      const [x,y,z]=lip(.039+.922*i/16,.46);
      rod(m.metal,[x+.001,y,z],[x-.002,y,z],.0029,.0029,7);
    }
  }
  const bolt=(x,y,z,d=.0045)=>{
    rod(m.inner,[x,y,z-.006],[x,y,z+.006],d*1.67);
    rod(m.metal,[x,y,z-.008],[x,y,z+.008],d,d,6);
  };
  for(const s of sides) {
    // Endplate curves follow the changing chord, including the forward
    // radius and the small step at the bottom of the trailing edge.
    const [x,y,c,r]=station(s);
    if(rsr) endplate(k,{x,y,c,r,z:s*span},v,bolt);
    else {
      const pts=[[.014,-.09],[.029,-.04],[.029,.016],[.021,.036],[0,.05],[-.048,.061],
        [-c+.035,r+.052],[-c-.012,r+.052],[-c-.022,r+.042],[-c-.017,-.038],
        [-c+.006,-.05],[-c+.022,-.081],[-c+.041,-.091],[-.141,-.104],[-.025,-.102]]
        .map(([dx,dy])=>[x+dx,y+dy]);
      plate(m.carbon,pts,span*s,.011,.0028);
      tube(m.accent,pts.slice(1,9).map(([x,y])=>[x,y,(span+.008)*s]),.0045);
    }
    for(const u of rsr?[.107,.41,.903]:[.104,.409,.814]) {
      const [a,b]=blade(s,u);
      bolt(a,b-.011,s*(span+.009));
      if(!k.low) tube(m.inner,[[a-.006,b-.031,s*(span+.009)],[a,b-.016,s*(span+.009)],[a+.004,b,s*(span+.009)]],.005,false,8);
    }
    if(!k.low && !k.clay) {
      // Cut vinyl chevrons on the endplates.
      for(let i=0;i<3;i++) surface(i===0?m.paint:m.accent,3,3,(u,t)=>
        [x-c*.73+.033*i+.022*u+.036*t,y-.069+.058*t,s*(span+.009)]);
      surface(m.accent,11,18,(u,t)=>{
        const [a,b,z]=blade(s*(.833+.083*u+.055*t),t*.986);
        return [a,b+.002,z];
      });
    }

    // A bonded shoe follows the curved deck. Pair of steel adjuster
    // cheeks above it clamp the blade between two indexed pivots.
    const z=(rsr?.464:.556)*s, f=z/span;
    const [ax,ay]=blade(f,0);
    const base=tail+(rsr?.305:.345);
    const y0=deck(base,z)[1];
    const shoe=(u,t,d=0)=>deck(base+.105*(2*u-1),z+.031*(2*t-1),d);
    surface(m.mesh,12,5,(u,t)=>shoe(u,t,.013));
    for(const edge of [0,1]) {
      join(k,m.inner,12,u=>shoe(u,edge),u=>shoe(u,edge,.013));
      join(k,m.inner,5,t=>shoe(edge,t),t=>shoe(edge,t,.013));
    }
    const hook=[
      [base-.074,y0-.008],[base+.081,y0-.008],
      [ax+.135,ay+.041],[ax+.125,ay+.064],[ax+.092,ay+.078],
      [ax-.107,ay+.091],[ax-.179,ay+.078],[ax-.192,ay+.053],
      [ax-.189,ay+.027],[ax-.062,ay+.012],[ax-.045,ay+.031],
      [ax+.031,ay+.023],[ax+.056,ay+.004],
    ];
    plate(m.carbon,hook,z,.018,.003);
    if(rsr && !k.low) {
      // Close-fitting reinforcement channels run up both sides of the
      // swan neck, seated against the same shoe as the carbon upright.
      for(const q of sides) {
        const rail=(u,t,d=0)=>{
          const a=mix(base-.04,ax+.061,u), b=mix(base+.056,ax+.114,u);
          return [mix(a,b,t),mix(y0+.013,ay+.038,u),z+q*(.011+d)];
        };
        surface(m.mesh,14,6,(u,t)=>rail(u,t,.003*sin(t*PI)));
        surface(m.inner,14,5,(u,t)=>rail(.118+.786*u,.214+.572*t,.0035));
        tube(m.accent,line(15,u=>rail(u,.128,.003)),.0019);
        for(const h of [.063,.903]) {
          const [a,b,d]=rail(h,.51,.004);
          bolt(a,b,d,.0042);
        }
      }
    }
    const pad=u=>blade(f,u);
    for(const q of sides) {
      const cheek=[[ax-.049,ay+.015],[ax-.077,ay+.066],[ax-.123,ay+.076],
        [ax-.175,ay+.074],[ax-.205,ay+.035],pad(.62),pad(.373),pad(.157)].map(([a,b])=>[a,b]);
      plate(m.mesh,cheek,z+.013*q,.005,.0015);
      for(const dx of [-.157,-.093]) bolt(ax+dx,ay+.049,z+.015*q,.006);
      if(!k.low) {
        for(let i=0;i<4;i++) {
          const a=ax-.158+.012*i, b=ay+.065-.001*i;
          rod(m.inner,[a,b,z+.015*q],[a,b,z+.019*q],.003);
        }
        tube(m.mesh,[[base-.054,y0+.017,z+.013*q],[ax+.076,ay+.011,z+.013*q],
          [ax+.062,ay+.051,z+.013*q],[ax-.044,ay+.058,z+.013*q]],.0035);
        for(const u of [.084,.912]) rod(m.metal,shoe(u,.5+.318*q,.011),shoe(u,.5+.318*q,.021),.006,.006,6);
      }
    }
    join(k,m.inner,16,u=>[...pad(.15+.459*u).slice(0,2),z-.017],u=>[...pad(.15+.459*u).slice(0,2),z+.017]);
  }
}
