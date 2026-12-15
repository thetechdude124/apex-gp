import * as T from 'three';
import { cos, sin, PI } from '../surfaces.js';

// In windscreen coordinates the pivot is at the centre of the scuttle.
// Follow the same arc on the curved glass for both the blade and the water.
const rest = .105, sweep = PI - 2*rest, aspect = .89, inner = .085, outer = .902;
const bladeAngle = cycle => rest + sweep * (.5 - .5*cos(2*PI*cycle));

export function windscreen(k, pane, park = 0, parallel = false, header = .816) {
  const {body,m,own,oval} = k;
  const point = (u,v,d) => pane(1,u,v*aspect,d);
  oval(m.inner,point(0,0,.007),[.028,.021,.027]);
  // Bent arm and rubber blade. Keep a single dynamic buffer for both.
  const vertices = [], indices = [];
  function strip(start,end,segments,width,lift,bend) {
    for(let i=0;i<=segments;i++) {
      const t=i/segments, r=start+(end-start)*t, n=vertices.length;
      for (const side of [-1,1]) vertices.push([r,side*width+sin(PI*t)*bend,lift]);
      if(i) indices.push(n-2,n-1,n,n,n-1,n+1);
    }
  }
  strip(inner,outer,24,.008,.006,0);
  strip(0,.49,12,.011,.015,.039);
  strip(.461,.52,2,.019,.018,0);
  if (parallel) {
    // Offset the second pivot along the scuttle, independently of blade
    // rotation. Both ends of the short carrier follow the curved pane.
    const offset=.046, first=vertices.length;
    oval(m.inner,point(offset,0,.008),[.015,.014,.015]);
    strip(0,.49,12,.005,.014,.012);
    for(let i=first;i<vertices.length;i++) vertices[i][3]=offset;
    const n=vertices.length;
    for(const dx of [0,offset]) {
      vertices.push([.466,0,.018,dx],[.493,0,.018,dx]);
    }
    indices.push(n,n+1,n+2,n+2,n+1,n+3);
  }
  const geom = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(vertices.length*3),3).setUsage(T.DynamicDrawUsage);
  geom.setAttribute('position',pos);
  geom.setIndex(indices);
  const blade = new T.Mesh(geom,m.inner);
  blade.frustumCulled = false;
  body.add(blade);
  own.add(geom);
  function pose(cycle) {
    const angle=bladeAngle(cycle), x=cos(angle), y=sin(angle);
    vertices.forEach(([r,w,h,dx=0],i)=>pos.setXYZ(i,...point(x*r-y*w+dx,y*r+x*w,h)));
    pos.needsUpdate=true;
    geom.computeVertexNormals();
  }
  pose(park);
  if (!k.racing) return;
  const water = droplets(header);
  k.surface(water,40,22,(u,v)=>pane(1,2*u-1,v,-.002));
  let cycle = 0;
  return (dt, rain, inside) => {
    const wet = rain > .02;
    water.visible = inside && wet;
    if (!wet && !cycle) return;
    // Finish the stroke before parking when the shower passes.
    cycle += dt*(.56 + rain*.66);
    if (cycle>=1) cycle = wet ? cycle%1 : 0;
    const phase = (cycle + park) % 1;
    pose(phase);
    water.uniforms.phase.value=phase;
    water.uniforms.amount.value=rain;
  };
}

// Water lives on the screen itself, so it never blurs the instruments,
// mirrors or hands. Invert the motor motion to get time since either pass.
function droplets(header) {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, side:T.FrontSide, visible:false,
    uniforms:{phase:{value:0},amount:{value:0}},
    vertexShader:`
      varying vec2 pane;
      void main(){
        pane=vec2(uv.x*2.-1., uv.y/${aspect});
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 pane;
      uniform float phase, amount;
      vec2 drops(vec2 p,float film) {
        vec3 h=fract(floor(p).xyx*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yxz+33.33);
        h=fract((h.xxy+h.yzz)*h.zyx);
        vec2 v=(fract(p)-.5-(h.xy-.5)*.68)*vec2(1.,.75);
        float size=.045+.108*h.x*h.x;
        float bead=1.-smoothstep(size-.045,size+.025,length(v));
        bead*=smoothstep(h.z,h.z+.15,film);
        float light=smoothstep(-.04,.08,v.y);
        return vec2(bead*light,bead);
      }
      void main(){
        if(pane.y*${aspect} > ${header}-.047*pow(abs(pane.x),6.)) discard;
        float r=length(pane);
        float a=(atan(pane.y,pane.x)-${rest})/${sweep};
        float age=1.;
        if(r>${inner} && r<${outer} && a>0. && a<1.){
          float pass=acos(1.-2.*a)/6.2831853;
          age=min(fract(phase-pass),fract(phase+pass));
        }
        float film=.83*amount*smoothstep(0.,.89,age);
        vec2 p=pane+vec2(.017*sin(pane.y*34.),.011*cos(pane.x*22.));
        vec2 bead=drops(p*29.,film)+drops(p*63.,film*.82)*.53;
        gl_FragColor=vec4(vec3(.026,.046,.068)+vec3(.57,.68,.79)*bead.x,.32*bead.y+.026*film);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
