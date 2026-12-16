import * as T from 'three';
import { land,wood } from '../../sim/valles/survey.js';
import {frame,offset,fade,verge,mix} from '../../sim/valles/surface.js';
import {length} from '../../sim/valles/layout.js';
import {splitForCulling} from '../batch.js';
import {turfGLSL} from './textures.js';
import {trees} from './foliage.js';
import {serviceYards,yardEdge} from './pits.js';

function natural(x,z) {
  const i=Math.max(0,Math.min(123.999,(x+620)/10)), j=Math.max(0,Math.min(143.999,(z+720)/10));
  const a=Math.floor(i), b=Math.floor(j);
  return mix(mix(land[b][a],land[b][a+1],i-a),mix(land[b+1][a],land[b+1][a+1],i-a),j-b)-110;
}

// Lower the underlying DTM everywhere inside the playable ribbon. Nearby
// banks rise from the wall; distant woods retain the original terrain relief.
export function landscape(group,kit,stone) {
  const step=5,w=330,h=370,x0=-825,z0=-925;
  const heights=new Float32Array(w*h).fill(1000);
  const clear=new Uint8Array(w*h);
  for(let s=0;s<length;s+=2) {
    const f=frame(s);
    for(const side of [-1,1]) {
      const wall=verge(s,side).wall;
      const yard=side===1 && serviceYards.some(([a,b])=>s>=a && s<=b);
      for(let d=0;d<(yard?yardEdge:wall)+3;d+=3) {
        const [x,y,z]=offset(f,d*side);
        const i=Math.round((x-x0)/step), j=Math.round((z-z0)/step);
        const depth=d>wall+3 ? .43 : 1.5;
        for(let r=-5;r<=5;r++) for(let c=-5;c<=5;c++) {
          const index=(j+r)*w+i+c;
          const dist=Math.sqrt(r*r+c*c)*step;
          heights[index]=Math.min(heights[index],y-depth+Math.max(0,dist-9)*.54);
          if(dist<10) clear[index]=1;
        }
      }
    }
  }
  const vertices=new T.BufferAttribute(new Float32Array(w*h*3),3);
  const colors=new T.BufferAttribute(new Float32Array(w*h*3),3);
  const indices=new Uint32Array((w-1)*(h-1)*6);
  const meadow=new T.Color(0x7a8446),grass=new T.Color(0x3d6a34),color=new T.Color();
  const {rng}=kit;
  let n=0;
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
    const x=x0+i*step,z=z0+j*step,k=j*w+i;
    const edge=fade(Math.max(Math.abs(x)/620,Math.abs(z)/720),.98,1.25);
    const y=Math.min(heights[k],natural(x,z)+.28*rng())-edge*35;
    heights[k]=y;
    vertices.setXYZ(k,x,y,z);
    // Broad cooler patches on the banks, with a lighter cut along the fence.
    // Keep fine variation out of the five-metre terrain triangles.
    const green=.44+.17*Math.sin(x*.032+Math.cos(z*.04))+.14*Math.sin(z*.047-x*.019)+.12*rng();
    color.lerpColors(meadow,grass,green*(clear[k] ? .42 : 1));
    colors.setXYZ(k,color.r,color.g,color.b);
    if(i&&j) {
      indices[n++]=k-w-1;indices[n++]=k-1;indices[n++]=k;
      indices[n++]=k-w-1;indices[n++]=k;indices[n++]=k-w;
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',vertices);
  g.setAttribute('color',colors);
  g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  mat.onBeforeCompile=program=>{
    program.uniforms.stone={value:stone};
    program.uniforms.turfMap={value:stone.userData.turfMap};program.uniforms.macroMap={value:stone.userData.macro};
    program.vertexShader='varying vec2 worldXZ;\n'+program.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nworldXZ=position.xz;');
    program.fragmentShader='uniform sampler2D stone; varying vec2 worldXZ;\n'+turfGLSL+program.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb*=turf(worldXZ);');
  };
  const ground=new T.Mesh(g,mat);ground.receiveShadow=true;
  // Lower bends can see the banks beneath higher sections of pavement.
  // Keep that continuous surface, but cull out-of-view tiles independently.
  group.add(splitForCulling(ground,7));

  // Mediterranean pines: exposed branching trunks and uneven, broad crowns.
  const tree=trees(kit);
  for(const [gx,gz] of wood) {
    const k=(gz-z0/step)*w+gx-x0/step;
    if(clear[k]||rng()<.42) continue;
    const x=gx*step+rng()*4-2,z=gz*step+rng()*4-2;
    if(x>76&&x<400&&z>-260&&z<140) continue;
    // A jittered trunk (radius < .4 m) stays within the six triangles at k.
    // Bound the drop under its whole base using the furthest possible offset
    // and the lowest neighbour, leaving closed trunks on steep banks.
    const low=Math.min(heights[k-1],heights[k+1],heights[k-w],heights[k+w],heights[k-w-1],heights[k+w+1]);
    const reach=(Math.abs(x-gx*step)+Math.abs(z-gz*step)+.8)/step;
    tree(x,heights[k]-1.1,z,reach*(heights[k]-low)<1.1);
  }
  // The small grove inside the pit turn sits close to the access fence.
  for(const [s,d] of [[3474,36],[3482,43],[3496,33],[3505,37],[3512,44],[3538,35],[3547,42],[3552,34],[3569,38]]) {
    const [x,,z]=offset(frame(s),d);
    const i=Math.round((x-x0)/step), j=Math.round((z-z0)/step);
    tree(x0+step*i,heights[j*w+i]-1.1,z0+step*j,false);
  }
}
// Montseny / coastal foothills beyond the survey.
export function skyline(group,night) {
  const v=[],c=[],idx=[];
  for(let layer=0;layer<3;layer++) {
    const radius=1050+layer*380;
    for(let i=0;i<=850;i++){
      const a=i*Math.PI*2/850;
      const relief=Math.cos(5*a)*15+Math.sin(13*a+layer)*15+Math.sin(30*a)*4+Math.cos(87*a)*2+Math.sin(237*a);
      const y=42+layer*24+(1-Math.sin(a))*layer*11+relief;
      const x=Math.cos(a)*radius,z=Math.sin(a)*radius;
      const k=v.length/3;
      v.push(x,-150,z,x,y,z);
      // Daylight hills: wooded slopes broken by drier, paler patches, each ridge hazier and bluer than the one in front,
      // and a foot that fades into the haze, not into black.
      const color=new T.Color((night?[0x080f19,0x0f1726,0x192636]:[0x5f7858,0x7d9388,0x9aacb8])[layer]);
      const patch=night?1:.86+.14*Math.sin(41*a+layer*2)+.1*Math.sin(97*a+1.3*layer)+.06*Math.sin(233*a);
      const foot=night?.4:.78+layer*.08;
      c.push(color.r*foot,color.g*foot,color.b*foot,color.r*patch,color.g*patch*(night?1:.97+.03*patch),color.b*(night?1:patch*.96));
      if(i)idx.push(k-2,k-1,k,k,k-1,k+1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);
  group.add(new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})));
}
