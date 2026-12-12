// Geometry batching for scenery: boxes, beams, tubes and quads are written straight into one
// buffer per material (with vertex colours and metre-scaled UVs), so a whole grandstand or pit
// building is a handful of draw calls. Materials used with a Batch must have vertexColors on.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _l = new THREE.Matrix4();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _one = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
const WHITE = [1, 1, 1];

export const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

export class Batch {
  constructor({ uv = true } = {}) {
    this.lists = new Map(); this.frame = new THREE.Matrix4(); this.nrm = new THREE.Matrix3();
    this.uv = uv;
  }
  setFrame(m) { if (m) this.frame.copy(m); else this.frame.identity(); this.nrm.getNormalMatrix(this.frame); return this; }
  list(mat) {
    let L = this.lists.get(mat);
    if (!L) {
      // Mixed batches can omit UVs just for the untextured materials.
      const uv = this.uv && !mat.userData?.noUV;
      L = { pos: [], nor: [], uv: uv ? [] : null, col: [], idx: [] };
      this.lists.set(mat, L);
    }
    return L;
  }
  // local matrix `lm` (or null) is applied before the frame
  _vert(L, lm, nm, x, y, z, nx, ny, nz, u, v, c) {
    _v.set(x, y, z); _n.set(nx, ny, nz);
    if (lm) { _v.applyMatrix4(lm); _n.transformDirection(lm); }
    _v.applyMatrix4(this.frame); _n.applyMatrix3(this.nrm).normalize();
    L.pos.push(_v.x, _v.y, _v.z); L.nor.push(_n.x, _n.y, _n.z); L.col.push(c[0], c[1], c[2]);
    if (L.uv) L.uv.push(u, v);
  }
  // quad a-b-c-d (counter-clockwise seen from the front). uv = [u0, v0, u1, v1]; colours per vertex or one
  quad(mat, a, b, c, d, { uv = [0, 0, 1, 1], color = WHITE, colors = null, normal = null } = {}) {
    const L = this.list(mat), o = L.pos.length / 3;
    let nx, ny, nz;
    if (normal) [nx, ny, nz] = normal;
    else {
      _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]); _a.cross(_b).normalize();
      nx = _a.x; ny = _a.y; nz = _a.z;
    }
    const us = [uv[0], uv[2], uv[2], uv[0]], vs = [uv[1], uv[1], uv[3], uv[3]];
    [a, b, c, d].forEach((p, k) => this._vert(L, null, null, p[0], p[1], p[2], nx, ny, nz, us[k], vs[k], colors ? colors[k] : color));
    L.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    return this;
  }
  // box centred at (x, y, z). o: { ry, rx, rz, color, uv (uv per metre), m (local Matrix4 instead of x/y/z/r*), skip: 'b' | 'tb' ... faces to leave out (t,b,l,r,f,k), top/bot colour }
  box(mat, w, h, d, x = 0, y = 0, z = 0, o = {}) {
    const L = this.list(mat), s = o.uv ?? 0.25, c = o.color || WHITE, skip = o.skip || '';
    let lm = o.m || null;
    if (!lm) {
      if (o.ry || o.rx || o.rz) lm = _l.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), _one).clone();
      else lm = _l.makeTranslation(x, y, z).clone();
    }
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const face = (key, n, p, uw, vh, col) => {
      if (skip.includes(key)) return;
      const q = L.pos.length / 3, us = [0, uw * s, uw * s, 0], vs = [0, 0, vh * s, vh * s];
      for (let k = 0; k < 4; k++) this._vert(L, lm, null, p[k][0], p[k][1], p[k][2], n[0], n[1], n[2], us[k] + (o.u0 || 0), vs[k] + (o.v0 || 0), col);
      L.idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
    };
    const cs = o.sideColor || c;
    face('f', [0, 0, 1], [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]], w, h, c);
    face('k', [0, 0, -1], [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]], w, h, c);
    face('r', [1, 0, 0], [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]], d, h, cs);
    face('l', [-1, 0, 0], [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]], d, h, cs);
    face('t', [0, 1, 0], [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]], w, d, o.topColor || c);
    face('b', [0, -1, 0], [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]], w, d, o.botColor || c);
    return this;
  }
  // square bar of thickness t (t2 across the other axis) from p0 to p1
  beam(mat, p0, p1, t, o = {}) {
    _a.set(p0[0], p0[1], p0[2]); _b.set(p1[0], p1[1], p1[2]);
    const len = _a.distanceTo(_b);
    if (len < 1e-4) return this;
    _n.subVectors(_b, _a).divideScalar(len);
    _q.setFromUnitVectors(_up, _n);
    const m = new THREE.Matrix4().compose(_a.add(_b).multiplyScalar(0.5), _q, _one);
    return this.box(mat, t, len, o.t2 ?? t, 0, 0, 0, { ...o, m, skip: o.skip ?? 'tb' });
  }
  // round tube / pole from p0 to p1
  tube(mat, p0, p1, r, seg = 6, o = {}) {
    const L = this.list(mat), c = o.color || WHITE, r1 = o.r1 ?? r;
    _a.set(p0[0], p0[1], p0[2]); _b.set(p1[0], p1[1], p1[2]);
    const len = _a.distanceTo(_b);
    if (len < 1e-4) return this;
    _n.subVectors(_b, _a).divideScalar(len);
    const m = new THREE.Matrix4().compose(_a.clone(), new THREE.Quaternion().setFromUnitVectors(_up, _n), _one);
    const q = L.pos.length / 3;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      this._vert(L, m, null, ca * r, 0, sa * r, ca, 0, sa, k / seg, 0, c);
      this._vert(L, m, null, ca * r1, len, sa * r1, ca, 0, sa, k / seg, len * (o.uv ?? 0.25), c);
    }
    for (let k = 0; k < seg; k++) { const a = q + k * 2; L.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    return this;
  }
  // an existing geometry (position / normal / uv), transformed by `lm` then the frame
  geo(mat, g, lm = null, color = WHITE) {
    const L = this.list(mat), o = L.pos.length / 3, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, cc = g.attributes.color;
    for (let k = 0; k < p.count; k++) this._vert(L, lm, null, p.getX(k), p.getY(k), p.getZ(k), n ? n.getX(k) : 0, n ? n.getY(k) : 1, n ? n.getZ(k) : 0, u ? u.getX(k) : 0, u ? u.getY(k) : 0, cc ? [cc.getX(k) * color[0], cc.getY(k) * color[1], cc.getZ(k) * color[2]] : color);
    if (g.index) for (let k = 0; k < g.index.count; k++) L.idx.push(o + g.index.getX(k));
    else for (let k = 0; k < p.count; k++) L.idx.push(o + k);
    return this;
  }
  // one mesh per material. opts(mat) may return { cast, receive, renderOrder, noAO }
  flush(root, opts = () => ({})) {
    const out = [];
    for (const [mat, L] of this.lists) {
      if (!L.idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(L.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(L.nor, 3));
      if (L.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(L.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(L.col, 3));
      g.setIndex(L.idx);
      const mesh = new THREE.Mesh(g, mat), o = opts(mat) || {};
      mesh.castShadow = o.cast ?? true; mesh.receiveShadow = o.receive ?? true;
      if (o.renderOrder) mesh.renderOrder = o.renderOrder;
      if (o.noAO) mesh.userData.noAO = true;
      root.add(mesh); out.push(mesh);
    }
    this.lists.clear();
    return out;
  }
}

// One big indexed mesh as a grid of meshes that share its vertex buffers. The triangles and the
// material are unchanged, so it looks the same, but each piece has its own bounds and the parts
// of it behind the camera (or outside the mirror's view) are no longer sent to the GPU.
export function splitForCulling(mesh, cells = 6) {
  const g = mesh.geometry, pos = g.attributes.position, idx = g.index.array;
  g.computeBoundingBox();
  const { min, max } = g.boundingBox, sx = cells / (max.x - min.x + 1e-6), sz = cells / (max.z - min.z + 1e-6);
  const bins = Array.from({ length: cells * cells }, () => []);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    const cx = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3, cz = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    bins[Math.min(cells - 1, Math.floor((cx - min.x) * sx)) + cells * Math.min(cells - 1, Math.floor((cz - min.z) * sz))].push(a, b, c);
  }
  const group = new THREE.Group(), box = new THREE.Box3(), v = new THREE.Vector3();
  group.userData.apexTerrain = true;
  for (const tri of bins) {
    if (!tri.length) continue;
    const part = new THREE.BufferGeometry();
    for (const k in g.attributes) part.setAttribute(k, g.attributes[k]);
    part.setIndex(tri);
    box.makeEmpty();
    for (const i of tri) box.expandByPoint(v.fromBufferAttribute(pos, i));
    part.boundingBox = box.clone();
    part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(part, mesh.material);
    m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder;
    group.add(m);
  }
  return group;
}
