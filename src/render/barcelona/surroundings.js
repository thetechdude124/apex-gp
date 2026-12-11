import * as T from 'three';
import { land,wood } from '../../sim/barcelona/survey.js';
import {frame,offset,fade,verge,mix,clamp} from '../../sim/barcelona/surface.js';
import {length} from '../../sim/barcelona/layout.js';
import {trees} from './foliage.js';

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
      for(let d=0;d<wall+3;d+=3) {
        const [x,y,z]=offset(f,d*side);
        const i=Math.round((x-x0)/step), j=Math.round((z-z0)/step);
        for(let r=-5;r<=5;r++) for(let c=-5;c<=5;c++) {
          const index=(j+r)*w+i+c;
          const dist=Math.sqrt(r*r+c*c)*step;
          heights[index]=Math.min(heights[index],y-1.5+Math.max(0,dist-9)*.54);
          if(dist<10) clear[index]=1;
        }
      }
    }
  }
  const vertices=[],colors=[],indices=[], {rng}=kit;
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
    const x=x0+i*step,z=z0+j*step,k=j*w+i;
    const edge=fade(Math.max(Math.abs(x)/620,Math.abs(z)/720),.98,1.25);
    const y=Math.min(heights[k],natural(x,z)+.28*rng())-edge*35;
    heights[k]=y;
    vertices.push(x,y,z);
    const green=clamp(.46+.25*Math.sin(x*.083+z*.054)+.3*rng());
    const color=new T.Color(0xb59d69).lerp(new T.Color(0x77793a),green);
    colors.push(color.r,color.g,color.b);
    if(i&&j) indices.push(k-w-1,k-1,k,k-w-1,k,k-w);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({vertexColors:true});
  mat.onBeforeCompile=program=>{
    program.uniforms.stone={value:stone};
    program.vertexShader='varying vec2 worldXZ;\n'+program.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nworldXZ=position.xz;');
    program.fragmentShader='uniform sampler2D stone; varying vec2 worldXZ;\n'+program.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb*=.68+.39*texture2D(stone,worldXZ*.041).r+.25*texture2D(stone,worldXZ*.001).b;');
  };
  const ground=new T.Mesh(g,mat);ground.receiveShadow=true;group.add(ground);

  // Mediterranean pines: exposed branching trunks and uneven, broad crowns.
  const tree=trees(kit);
  for(const [gx,gz] of wood) {
    const k=(gz-z0/step)*w+gx-x0/step;
    if(clear[k]||rng()<.42) continue;
    const x=gx*step+rng()*4-2,z=gz*step+rng()*4-2;
    if(x>76&&x<400&&z>-260&&z<140) continue;
    tree(x,heights[k]-1.1,z);
  }
}
// Montseny / coastal foothills beyond the survey.
export function skyline(group) {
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
      const color=new T.Color([0x3e523a,0x556955,0x647477][layer]);
      c.push(color.r*.4,color.g*.4,color.b*.4,color.r,color.g,color.b);
      if(i)idx.push(k-2,k-1,k,k,k-1,k+1);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));g.setIndex(idx);
  group.add(new T.Mesh(g,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})));
}
