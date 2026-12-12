import * as T from 'three';

// The inboard glass uses the full, reversed rear view (side 0). Keeping
// the support and mirror in car space makes them track a driver's glance.
export function rearview(body, eye, trim, glass, own, anchor) {
  const [x,y,z]=eye, width=.192, height=.048;
  const mount=new T.Group();
  // Keep the whole housing inside the windscreen. Maintain its angular size
  // so the road and timing panel stay clear even on the shorter cabins.
  const depth=anchor ? Math.min(.368,anchor[0]-x-.024) : .368;
  const scale=depth/.368;
  mount.position.set(x+depth,y+.093*scale,z+.119*scale);
  mount.scale.setScalar(scale);
  mount.rotation.y=-Math.PI/2-.12;
  const add=(geometry,material)=>{
    own(geometry);
    const mesh=new T.Mesh(geometry,material);
    mount.add(mesh);
    return mesh;
  };
  const outline=(w,h,r)=>{
    const shape=new T.Shape();
    shape.moveTo(w-r,h);
    shape.lineTo(r-w,h); shape.quadraticCurveTo(-w,h,-w,h-r);
    shape.lineTo(-w,r-h); shape.quadraticCurveTo(-w,-h,r-w,-h);
    shape.lineTo(w-r,-h); shape.quadraticCurveTo(w,-h,w,r-h);
    shape.lineTo(w,h-r); shape.quadraticCurveTo(w,h,w-r,h);
    return shape;
  };
  const frame=outline(width/2+.005,height/2+.005,.012);
  add(new T.ExtrudeGeometry(frame,{depth:.014,bevelSize:.002,bevelThickness:.002,
    bevelSegments:2,curveSegments:5}).translate(0,0,-.017),trim);
  const start=new T.Vector3(0,height/2,-.01);
  const end=anchor ? new T.Vector3(...anchor).sub(mount.position)
    .applyQuaternion(mount.quaternion.clone().invert()).divideScalar(scale) : new T.Vector3(0,.079,-.01);
  const stem=add(new T.CylinderGeometry(.007,.006,start.distanceTo(end),10),trim);
  stem.position.lerpVectors(start,end,.5);
  stem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.clone().sub(start).normalize());
  if(!anchor) add(new T.BoxGeometry(.05,.014,.064).translate(...end),trim);
  const g=new T.ShapeGeometry(outline(width/2,height/2,.008),6);
  const {uv,position}=g.attributes;
  for(let i=0;i<uv.count;i++) uv.setXY(i,.5+position.getX(i)/width,.5+position.getY(i)/height);
  const mesh=add(g,glass);
  body.add(mount);
  return {mesh,side:0};
}
