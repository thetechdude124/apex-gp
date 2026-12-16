import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const sides = [-1, 1];
export const { PI, sin, cos, abs, sqrt } = Math;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = t => Math.max(0, Math.min(1, t));
export const signedPow = (x, p) => Math.sign(x) * Math.pow(abs(x), p);
export const arc = (i, n) => i / n * 2 * PI;
const vec = p => new T.Vector3(...p);

// Cubic sections in metres. The first column is the longitudinal station.
// Use bounded tangents so a flat panel stays flat right up to the fillet.
export function sections(rows) {
  const slope = (i, j) => (rows[i+1][j] - rows[i][j]) / (rows[i+1][0] - rows[i][0]);
  const derivatives = rows.map((row, i) => row.map((_, j) => {
    if (!i) return slope(0, j);
    if (i === rows.length - 1) return slope(i-1, j);
    const l = slope(i-1, j), r = slope(i, j);
    return l*r <= 0 ? 0 : 2*l*r/(l+r);
  }));
  return x => {
    let i = 0;
    while (i < rows.length - 2 && x > rows[i+1][0]) i++;
    const a = rows[i], b = rows[i+1], dx = b[0] - a[0], f = clamp((x-a[0])/dx);
    const values = [];
    for (let j = 1; j < a.length; j++) {
      values.push(mix(a[j], b[j], f*f*(3-2*f)) + dx*f*(1-f)*((1-f)*derivatives[i][j]-f*derivatives[i+1][j]));
    }
    return values;
  };
}

export function canvasMap(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const texture = new T.CanvasTexture(c);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function finish(colors, low) {
  const [base, dark, accent] = colors;
  const paint = (color, metalness = .38, roughness = .24, extra = {}) => {
    const params = { color, metalness, roughness, side: T.DoubleSide, ...extra };
    return low ? new T.MeshStandardMaterial(params) : new T.MeshPhysicalMaterial({ ...params, clearcoat: .51, clearcoatRoughness: .195 });
  };
  const solid = (color, metalness = .15, roughness = .54, rest = {}) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide, ...rest });
  const carbon = solid(0x21242a, .21, .505);
  if (!low) {
    const twill = canvasMap(64, 64, g => {
      g.fillStyle = '#999'; g.fillRect(0,0,64,64);
      for (let y=0; y<8; y++) for (let x=0; x<8; x++) {
        const a = (x+y)%4 < 2;
        g.fillStyle = a ? '#eee' : '#aaa';
        g.fillRect(x*8, y*8, 8, 8);
        g.fillStyle = '#777';
        g.fillRect(x*8, y*8, a ? 1 : 8, a ? 8 : 1);
      }
    });
    twill.wrapS = twill.wrapT = T.RepeatWrapping;
    twill.repeat.set(40,40);
    carbon.map = twill;
  }
  return {
    paint: paint(base), trim: paint(dark), accent: paint(accent, .24), carbon,
    black: solid(0x07090c, .12, .78), rubber: solid(0x1a1b1e, .07, .77),
    inner: solid(0x111216, .32, .5), mesh: solid(0x32363c, .68, .45),
    metal: solid(0x86888b, .86, .3), chrome: solid(0xc5cdd1, .94, .15),
    glass: solid(0x0d1b27, .62, .115, {transparent:true, opacity:.83, depthWrite:false, side:T.FrontSide}),
    lens: paint(0x09131e, .5, .158),
    cover: solid(0xc5dcfa, .15, .105, {transparent:true, opacity:.112, depthWrite:false}),
    garnet: paint(0x570312, .53, .24),
    light: solid(0xf5faff, .2, .19, { emissive:0xd9f2ff, emissiveIntensity:2.5 }),
    red: solid(0xc80b15, .22, .23, { emissive:0xf70012, emissiveIntensity:1.05, toneMapped:false }),
    gold: solid(0xc19750, .8, .29),
  };
}

// One mesh per finish per moving assembly. All details use the game's +X nose,
// +Y up, +/-Z flanks, with origin at ground level below the centre of gravity.
// fine (< 1): the driver's own full car with fewer samples across each surface, for the lighter
// graphics presets (a surface's triangles go with the square of it)
export function workshop(colors, low, number, partner, density = 0, fine = 1, decalWidth = 768) {
  const m = finish(colors, low);
  const batches = new Map(), own = new Set(Object.values(m));
  const body = new T.Group();
  let kit;
  const add = (mat, g) => {
    if (!mat) throw new Error("Missing finish");
    if (!batches.has(mat)) batches.set(mat, []);
    if (!g.index) g.setIndex(Array.from({length:g.attributes.position.count}, (_,i)=>i));
    batches.get(mat).push(g);
    own.add(mat);
    return g;
  };
  function flush(group = body) {
    const meshes = new Map();
    for (const [mat, pieces] of batches) {
      const geom = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces);
      const mesh = new T.Mesh(geom, mat);
      // Hub nuts, bolts and switch caps are smaller than the shadow map's depth bias (about 3 cm):
      // they leave no shadow, only a draw call in every cascade.
      geom.computeBoundingSphere();
      let size = geom.boundingSphere.radius;
      for (let o = group; o; o = o.parent) size *= Math.max(Math.abs(o.scale.x), Math.abs(o.scale.y), Math.abs(o.scale.z));
      mesh.castShadow = !kit.noShadow && size > .04 && !mat.transparent && !mat.emissive?.getHex();
      mesh.receiveShadow = true;
      group.add(mesh); meshes.set(mat, mesh); own.add(geom);
    }
    batches.clear();
    return meshes;
  }
  function dispose() {
    const maps = new Set();
    for (const o of own) { if (o.map) maps.add(o.map); o.dispose(); }
    for (const map of maps) map.dispose();
  }
  // Distant shells sample the same curves as the race car. The larger
  // grids include closed outlines like vents and the edges of wheel arches.
  const count = n => density ? Math.max(n >= 48 ? 8 : n >= 16 ? 3 : 1, Math.round(n*density))
    : low && n > 2 ? Math.max(2, Math.round(n*.36)) : fine < 1 && n > 6 ? Math.max(6, Math.round(n*fine)) : n;
  // Skip fine metal fittings, wire grilles and fasteners before sampling
  // their surfaces. Coarse replacements can still be supplied via add().
  const omit = mat => density && (mat === m.chrome || mat === m.metal || mat === m.mesh);
  function surface(mat, nx, ny, evalPoint, reverse = false) {
    if (omit(mat)) return;
    return grid(mat, count(nx), count(ny), evalPoint, reverse);
  }
  function grid(mat, nx, ny, evalPoint, reverse) {
    // Write directly to the final buffers. A bonnet alone can have 35,000
    // vertices, and each race builds several grids from the same profiles.
    const size = (nx+1)*(ny+1);
    const points = new Float32Array(size*3), uv = new Float32Array(size*2);
    const indices = size >= 65536 ? new Uint32Array(nx*ny*6) : new Uint16Array(nx*ny*6);
    let index = 0;
    for (let j=0; j<=ny; j++) for (let i=0; i<=nx; i++) {
      const u = i/nx, v = j/ny, a = j*(nx+1)+i;
      const p = evalPoint(u,v);
      points[3*a]=p[0]; points[3*a+1]=p[1]; points[3*a+2]=p[2];
      uv[2*a]=u; uv[2*a+1]=v;
      if (i && j) {
        const b = a-nx-1;
        indices[index++]=b-1; indices[index++]=reverse?a:b; indices[index++]=reverse?b:a;
        indices[index++]=b-1; indices[index++]=reverse?a-1:a; indices[index++]=reverse?a:a-1;
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(points,3));
    g.setAttribute('uv', new T.BufferAttribute(uv,2));
    g.setIndex(new T.BufferAttribute(indices,1)); g.computeVertexNormals();
    return add(mat, g);
  }
  // Stations are [x, bottom, top, half-width, lateral centre, exponent].
  function loft(mat, rows, side = 1, nx = 60, ny = 48, inset) {
    const station = sections(rows);
    function point(x, a) {
      const [lo, hi, w, z = 0, exponent = .72] = station(x);
      const y = mix(lo, hi, .5 + .5*signedPow(cos(a), exponent));
      const offset = side*(z + w*signedPow(sin(a), exponent));
      return [x,inset ? inset(x,y,offset) : y,offset];
    }
    const x0 = rows[0][0], x1 = rows.at(-1)[0];
    // Sample all four cardinal points even on a coarse oval.
    const ring = density ? Math.max(4, Math.round(count(ny)/4)*4) : count(ny);
    grid(mat, count(nx), ring, (u,v) => point(mix(x0,x1,u), v*2*PI));
    for (const x of [x0,x1]) {
      const [lo,hi,,z=0] = station(x);
      grid(mat, 1, ring, (u,v) => u ? point(x,v*2*PI) : [x,(lo+hi)*.5,z*side]);
    }
    return point;
  }
  function box(mat, p, size, rot = 0) {
    if (omit(mat)) return;
    return add(mat,new T.BoxGeometry(...size).rotateZ(rot).translate(...p));
  }
  const oval = (mat,p,scale,rot=0) => {
    if (omit(mat) || (density && Math.max(...scale)<.05)) return;
    return add(mat, new T.SphereGeometry(1,count(32),count(20)).scale(...scale).rotateZ(rot).translate(...p));
  };
  function rod(mat, a, b, r, end = r, steps = 12) {
    if (omit(mat) || (density && r < .012 && mat !== m.red)) return;
    const v = vec(b).sub(vec(a)), mid = vec(a).lerp(vec(b),.5);
    const g = new T.CylinderGeometry(end,r,v.length(),Math.max(5,count(steps)));
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0), v.normalize()));
    return add(mat, g.translate(mid.x,mid.y,mid.z));
  }
  function tube(mat, pts, radius=.005, close=false, n=32) {
    if (omit(mat) || (density && radius < .012 && mat !== m.red && mat !== m.light)) return;
    const curve = new T.CatmullRomCurve3(pts.map(vec),close);
    const segments = density ? count(Math.max(pts.length,n)) : Math.max(pts.length,count(n));
    return add(mat,new T.TubeGeometry(curve,segments,radius,low?4 : 8,close));
  }
  // A flat plate with a bevel on its perimeter, extruded along Z.
  function plate(mat, pts, z, depth=.014, bevel=.003, hole=null) {
    if (omit(mat)) return;
    const path = new T.Shape(pts.map(p => new T.Vector2(...p)));
    if (hole && !density) path.holes.push(new T.Path(hole.map(p => new T.Vector2(...p))));
    if (density && depth < .05) return add(mat,new T.ShapeGeometry(path).translate(0,0,z));
    return add(mat,new T.ExtrudeGeometry(path,{depth,bevelEnabled:!low && bevel>0,bevelSegments:2,
      bevelThickness:bevel,bevelSize:bevel}).translate(0,0,z-depth/2));
  }
  // Text and cut vinyl are projected onto the same parametric surfaces as the paint.
  function graphic(draw, point, aspect = 4, nx=28, ny=10) {
    if (low) return;
    const map = canvasMap(decalWidth,Math.round(decalWidth/aspect),draw);
    const mat = new T.MeshStandardMaterial({map,transparent:true,side:T.DoubleSide,depthWrite:false,
      roughness:.36,metalness:.16,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    surface(mat,nx,ny,point);
    return mat;
  }
  function label(word, point, ink='#fff', aspect=4, size=.82, background=null) {
    return graphic((g,w,h)=>{
      if (background) { g.fillStyle=background; g.fillRect(0,0,w,h); }
      g.textAlign='center'; g.textBaseline='middle'; g.fillStyle=ink;
      g.font='italic 1000 '+h*size+'px "Arial Black", "Helvetica Neue", Arial, sans-serif';
      g.fillText(word,w/2,h*.54,w*.97);
    },point,aspect);
  }
  const ink=new T.Color(colors[0]);
  const contrast=ink.r*.21+ink.g*.72+ink.b*.07>.47 ? '#101725' : '#fff';
  kit = { body, m, low, distant: !!density, colors, contrast, number, partner, noShadow: false, surface, loft, box, oval, rod, tube, plate, graphic, label, add, count, flush, dispose, own };
  return kit;
}
