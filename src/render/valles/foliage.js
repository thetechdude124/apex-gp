import * as T from 'three';
import {canvas} from './kit.js';
import {random} from './textures.js';

// Small canopy atlases made from clusters of short leafy shoots. Crossed
// planes keep the silhouette detailed at track level without per-leaf meshes.
export function trees(kit) {
  const {place,rng,solid}=kit;
  const bark=new T.CylinderGeometry(.37,1,1,5);
  // Share the cylinder buffers. The last group is the bottom cap.
  const rooted=new T.BufferGeometry();
  rooted.setAttribute('position',bark.attributes.position);
  rooted.setAttribute('normal',bark.attributes.normal);
  rooted.setIndex(bark.index);
  rooted.setDrawRange(0,bark.groups[2].start);
  const plane=new T.PlaneGeometry(1,1);
  const leaves=[0,1,2].map(index=>{
    const rand=random(421+index);
    const map=canvas(512,512,(ctx)=>{
      for(let n=0;n<70;n++){
        const angle=rand()*Math.PI*2;
        const radius=rand()**.55;
        const x=256+radius*195*Math.cos(angle), y=235+radius*134*Math.sin(angle);
        ctx.strokeStyle='#574939';ctx.lineWidth=3+rand()*3;
        ctx.beginPath();ctx.moveTo(256,504);ctx.bezierCurveTo(254,380,x,340,x,y);ctx.stroke();
      }
      const shoots=[];
      for(let i=0;i<285;i++) {
        const t=rand()*Math.PI*2,r=Math.sqrt(rand());
        const f=1+.083*Math.cos(7*t+index)+.074*Math.cos(t*11);
        const x=256+188*r*Math.cos(t)*f,y=241+r*156*Math.sin(t)*f+.0017*(x-256)**2;
        shoots.push({x,y});
      }
      for(const {x,y} of shoots.sort((a,b)=>b.y-a.y)) {
        const lit=(1-y/512)*.68+rand()*.31;
        const scale=.56+rand()*.63;
        for(let i=0;i<125;i++) {
          const u=(rand()+rand()+rand()-1.5)*35*scale,v=(rand()+rand()-1)*30*scale;
          const l=24+34*lit-v*.42+rand()*12;
          ctx.fillStyle='hsl('+(74+rand()*30)+','+(38+rand()*14)+'%,'+l+'%)';
          ctx.beginPath();ctx.ellipse(x+u,y+v,scale*(1+rand()*7),scale*(2+rand()*3),rand()*2,0,Math.PI*2);ctx.fill();
        }
      }
    });
    const mat=new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.36});
    // A crown is a rounded mass lit from above, not three flat boards. Lighting each plane by its own
    // facing left every plane turned from the sun black; light them all as an upward-facing canopy.
    mat.onBeforeCompile=shader=>{
      // darker and cooler under the crown, sunlit and warmer on top: the shading a round mass of leaves has
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
        '#include <map_fragment>\n diffuseColor.rgb*=mix(vec3(.5,.56,.6),vec3(1.2,1.16,1.),smoothstep(.12,.95,vMapUv.y));');
      shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\n normal=normalize(mat3(viewMatrix)*vec3(0.,1.,0.)*.85+normal*.15);');
    };
    mat.customProgramCacheKey=()=>'valles-canopy-2';
    return mat;
  });
  const id=new T.Quaternion();
  return (x,y,z,buried)=>{
    const pine=rng()>.31, height=pine?7+rng()*10:4+rng()*5;
    const radius=height*(pine?.28+rng()*.18:.39);
    const color=[0x7f9a62,0xa2b472,0x70905a,0x9dab6c,0x7d9868][Math.floor(rng()*5)];
    const width=radius*2.6,depth=height*(pine?.85:1.22);
    // Use larger tiles for the two trunk batches, keeping crowns independently culled.
    place(buried?rooted:bark,solid,[x,y+height*.39,z],id,[height*.023,height*.8,height*.023],0x554536,true,240);
    const yaw=rng()*Math.PI;
    const mat=leaves[Math.floor(rng()*3)];
    for(let i=0;i<3;i++) {
      const rotation=new T.Quaternion().setFromEuler(new T.Euler(0,yaw+i*Math.PI/3,0));
      place(plane,mat,[x,y+height-depth*.4,z],rotation,[width,depth,1],color);
    }
  };
}
