import * as T from 'three';
import { canvasMap, PI, cos, sin } from '../surfaces.js';

// All cabin hardware is specified in mm on the face the driver looks at.
// Batch painted caps with vertex colours so each colour costs no extra draw.
export function fittings(k) {
  const {m, rod, add} = k;
  m.caps = new T.MeshBasicMaterial({vertexColors:true});
  m.trim.emissive.copy(m.trim.color).multiplyScalar(.24);
  m.mesh.emissive.set(0x1e222b);
  m.metal.emissive.set(0x272a32);
  m.rubber.color.set(0x27292e);
  m.rubber.emissive.set(0x171a20);
  m.mesh.color.set(0x51565e);
  m.metal.metalness = .61;
  const cap = (x,y,z,r,h,color) => {
    const g = rod(m.caps, [x,y,z], [x,y,z+h], r, r*.83, 20);
    const rgb = new T.Color(color);
    const colors = new Float32Array(g.attributes.position.count*3);
    // The backlit face remains legible at night. Shade the chamfer down
    // to the black collar without adding a light to the whole scene.
    const normal=g.attributes.normal;
    for (let i=0;i<normal.count;i++) {
      const light=normal.getZ(i)>.95 ? .9 : .24+.15*normal.getY(i);
      colors.set([rgb.r*light,rgb.g*light,rgb.b*light],3*i);
    }
    g.setAttribute('color', new T.BufferAttribute(colors,3));
  };
  const bolt = (x,y,z) => {
    rod(m.metal,[x,y,z],[x,y,z+1],2.95,2.65,12);
    rod(m.black,[x,y,z+1],[x,y,z+1.3],1.55,1.55,6);
  };
  const button = (x,y,z,ink) => {
    rod(m.mesh,[x,y,z],[x,y,z+2],10,9.6,22);
    rod(m.black,[x,y,z+2],[x,y,z+3],8.5,8.2,22);
    cap(x,y,z+3,7,4.5,ink);
  };
  const dial = (x,y,z,ink,angle) => {
    rod(m.black,[x,y,z],[x,y,z+6],12.8,12,26);
    cap(x,y,z+6,12,4,ink);
    rod(m.inner,[x,y,z+10],[x,y,z+13],8.6,8,24);
    for(let i=0;i<12;i++) {
      const a=i*PI/6, u=x+cos(a)*11.9, v=y+sin(a)*11.9;
      rod(m.rubber,[u,v,z+1],[u,v,z+6],1.2,1.1,5);
    }
    add(m.mesh,new T.BoxGeometry(6,18,5).rotateZ(angle).translate(x,y,z+14));
    add(m.light,new T.BoxGeometry(2.3,7,1).translate(0,5.5,0).rotateZ(angle).translate(x,y,z+16.5));
  };
  return {bolt,button,dial};
}

// Bake the silk screen, twill and contact shadows into one map per plate.
// Match UVs to the outline, including the cutaways between the wheel grips.
export function face(k, outline, z, draw) {
  const g = new T.ShapeGeometry(new T.Shape(outline.map(([x,y]) => new T.Vector2(x,y))));
  g.computeBoundingBox();
  const {min,max} = g.boundingBox, w=max.x-min.x, h=max.y-min.y;
  const uv = g.attributes.uv;
  for (let j=0;j<uv.count;j++) uv.setXY(j,(uv.getX(j)-min.x)/w,(uv.getY(j)-min.y)/h);
  const density = w > 500 ? 2 : 4;
  const map=canvasMap(w*density,h*density,(ctx,width,height)=>{
    ctx.fillStyle='#23272e';
    ctx.fillRect(0,0,width,height);
    // Repeat a small 2/2 weave instead of painting every strand on the dash.
    const tile=document.createElement('canvas');
    tile.width=tile.height=density*4;
    const weave=tile.getContext('2d');
    weave.scale(density,density);
    for(let j=0;j<4;j++) for(let i=0;i<4;i++) {
      const along=(i+j)%4<2;
      weave.fillStyle=along?'#383b44':'#21242b';
      weave.fillRect(i,j,1,1);
      weave.fillStyle=along?'#242831':'#16191d';
      weave.fillRect(i,j,along?.3:1,along?1:.3);
    }
    ctx.fillStyle=ctx.createPattern(tile,'repeat');
    ctx.fillRect(0,0,width,height);
    const shade=ctx.createLinearGradient(0,0,0,height);
    shade.addColorStop(0,'#7d87962b'); shade.addColorStop(1,'#0000006b');
    ctx.fillStyle=shade; ctx.fillRect(0,0,width,height);
    ctx.scale(density,density); ctx.translate(-min.x,max.y);
    ctx.textAlign='center';
    const label=(word,x,y,size,ink='#f5f9ff')=>{
      ctx.fillStyle=ink; ctx.font='bold '+size+'px Arial';
      ctx.fillText(word,x,-y+size*.36);
    };
    const ring=(x,y,r,ink,width=1)=>{
      ctx.strokeStyle=ink; ctx.lineWidth=width;
      ctx.beginPath(); ctx.arc(x,-y,r,0,2*PI); ctx.stroke();
    };
    const scale=(x,y,ink)=>{
      ring(x,y,12,'#060709',6);
      ring(x,y,14,ink,1.5);
      for(let i=0;i<12;i++) {
        const a=i*PI/6;
        label(i+1,x+18*cos(a),y+18*sin(a),4.7);
      }
    };
    draw({ctx,label,ring,scale});
  });
  const material=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.34,
    metalness:.18,roughness:.58});
  k.add(material,g.translate(0,0,z));
  return material;
}

export function shiftPaddles(paddles, travel=.28) {
  let lastGear;
  return (gear,dt) => {
    for(const paddle of paddles) paddle.rotation.y *= Math.exp(-dt*21);
    if (gear > 0 && lastGear > 0 && gear !== lastGear) {
      const up = gear > lastGear;
      paddles[up ? 1 : 0].rotation.y = up ? -travel : travel;
    }
    lastGear = gear;
  };
}
