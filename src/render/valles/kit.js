import * as T from 'three';
import {frame, offset} from '../../sim/valles/surface.js';
import {random} from './textures.js';

export function canvas(w,h,draw) {
  const sheet=document.createElement('canvas');
  sheet.width=w; sheet.height=h;
  draw(sheet.getContext('2d'),w,h);
  const t=new T.CanvasTexture(sheet);
  t.colorSpace=T.SRGBColorSpace; t.anisotropy=8;
  return t;
}

// +X along the circuit, +Z to the driver's right. A sign's front faces +Z.
export function site(s,d=0) {
  const f=frame(s), [x,y,z]=offset(f,d);
  return {x,y,z,yaw:Math.atan2(-f.dz,f.dx)};
}
export function local(p,x,y,z) {
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  return [p.x+c*x+s*z,p.y+y,p.z-s*x+c*z];
}

// Instance static architecture by spatial tile and material, retaining culling.
export function kit(group, night=false) {
  const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry();
  const solid=new T.MeshLambertMaterial(), batches=new Map(), art=new Map();
  // By day, light bouncing off the ground and the stands opposite keeps shaded concrete and steel readable.
  if(!night) solid.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*vec3(.105,.1,.092);');
  };
  if(!night) solid.customProgramCacheKey=()=>'valles-solid-day';
  const light=new T.MeshBasicMaterial({toneMapped:false});
  // Local fill from the strip lights in the covered work bays.
  const indoor=new T.MeshLambertMaterial();
  indoor.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*.48;');
  };
  const position=new T.Vector3(), scale=new T.Vector3(), palette=new Map();
  const rng=random(927);
  function place(geo,mat,at,rot,size,color,shadow=true,tile=120) {
    const cell=shadow?Math.floor(at[0]/tile)+','+Math.floor(at[2]/tile):'art';
    const key=[geo.id,mat.id,cell].join('_');
    let batch=batches.get(key);
    if(!batch) batches.set(key,batch={geo,mat,shadow,objects:[]});
    const matrix=new T.Matrix4().compose(position.fromArray(at),rot,scale.fromArray(size));
    if(color!==null && !palette.has(color))palette.set(color,new T.Color(color));
    batch.objects.push([matrix,palette.get(color)]);
  }
  function box(p,x,y,z,w,h,d,color,pitch=0,roll=0) {
    const rot=new T.Quaternion().setFromEuler(new T.Euler(pitch,p.yaw,roll,'YXZ'));
    place(cube,solid,local(p,x,y,z),rot,[w,h,d],color);
  }
  function led(p,x,y,z,w,h,d,color=0xfffcec) {
    const rot=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),p.yaw);
    place(cube,light,local(p,x,y,z),rot,[w,h,d],color,false);
  }
  function litBox(p,x,y,z,w,h,d,color) {
    const rot=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),p.yaw);
    place(cube,indoor,local(p,x,y,z),rot,[w,h,d],color);
  }
  function beam(a,b,width,color,depth=width) {
    const v=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const l=v.length();
    if(!l) return;
    const rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
    place(cube,solid,a.map((n,i)=>(n+b[i])/2),rot,[width,l,depth],color);
  }
  function picture(p,x,y,z,w,h,mat,angle=0,pitch=0) {
    const rot=new T.Quaternion().setFromEuler(new T.Euler(pitch,p.yaw+angle,0,'YXZ'));
    place(plane,mat,local(p,x,y,z),rot,[w,h,1],null,false);
  }
  function label(text,bg,fg='#fff',aspect=5) {
    const key=text+bg+fg+aspect;
    if(!art.has(key)) {
      const tex=canvas(192*aspect,192,(ctx,w,h)=>{
        ctx.fillStyle=bg;
        if(bg==='ocean') {
          const fill=ctx.createLinearGradient(0,0,w,0);
          fill.addColorStop(0,'#008c54'); fill.addColorStop(1,'#0074b4');ctx.fillStyle=fill;
        }
        ctx.fillRect(0,0,w,h);
        ctx.font='bold '+Math.min(132,w*1.54/text.length)+'px Arial, sans-serif';
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=fg;
        ctx.fillText(text,w/2,h*.54,w*.91);
      });
      art.set(key,new T.MeshLambertMaterial({map:tex}));
    }
    return art.get(key);
  }
  function finish() {
    for(const {geo,mat,shadow,objects} of batches.values()) {
      const mesh=new T.InstancedMesh(geo,mat,objects.length);
      objects.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix);
        if(color)mesh.setColorAt(i,color);
      });
      mesh.castShadow=shadow;mesh.receiveShadow=true;
      group.add(mesh);
    }
    batches.clear();
  }
  return {box,litBox,led,beam,place,picture,label,solid,finish,rng};
}
