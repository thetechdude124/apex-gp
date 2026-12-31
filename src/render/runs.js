// Draws only the part of each big scenery mesh that a camera can see.
//
// Scenery is built one material at a time for a whole circuit, so most of its meshes span the
// site and three.js, which accepts or rejects whole objects, never rejected any of them: the main
// view, both shadow maps, every mirror and every reflection face were each sent the full circuit
// (a 294 x 120 wing mirror drew up to 1.2 million triangles).
//
// Here the triangles of such a mesh, in the order they were built, are cut into short consecutive
// runs with a bounding box each. The builders work their way along the track object by object, so a
// run is a small neighbourhood. For every camera the runs outside its view are left out and the
// rest go to the GPU in one multi-draw. Buffers, materials, draw order and triangle order are all
// untouched, which is why the picture is the same to the last pixel, transparent and coplanar
// surfaces included. (chunks.js cuts the same meshes into separate objects instead: more draw
// calls, and a different order.)
import * as THREE from 'three';

const MAX_RUNS = 256;   // per mesh
const BLOCK = 16;       // runs per outer box
const MIN_RUN = 64;     // triangles
const MIN_TRIS = 600;
const MIN_SPAN = 40;    // metres: a smaller object is in view or it is not
const MARGIN = 2;       // metres added to every box, for what a vertex shader moves (flags, foliage, water)

const planes = new Float64Array(24), _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere();
export const culled = { triangles: 0, enabled: true };

function eligible(m) {
  if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.isBatchedMesh || !m.frustumCulled) return false;
  if (m.runs || m.userData.noRuns || Array.isArray(m.material) || m.material.wireframe) return false;
  const g = m.geometry, pos = g?.attributes?.position;
  if (!pos || pos.isInterleavedBufferAttribute || pos.usage !== THREE.StaticDrawUsage || (g.index && g.index.usage !== THREE.StaticDrawUsage)) return false;
  if (g.isInstancedBufferGeometry || g.drawRange.start !== 0 || g.drawRange.count !== Infinity || Object.keys(g.morphAttributes).length) return false;
  if ((g.index ? g.index.count : pos.count) / 3 < MIN_TRIS) return false;
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox;
  return Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) >= MIN_SPAN;
}

function buildRuns(g) {
  const pos = g.attributes.position, a = pos.array, size = pos.itemSize, src = g.index?.array;
  const total = src ? src.length : pos.count, tris = Math.floor(total / 3);
  const per = Math.max(MIN_RUN, Math.ceil(tris / MAX_RUNS)) * 3, n = Math.ceil(total / per);
  const box = new Float32Array(n * 6);
  for (let r = 0; r < n; r++) {
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = r * per, end = Math.min(total, k + per); k < end; k++) {
      const v = (src ? src[k] : k) * size, x = a[v], y = a[v + 1], z = a[v + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    box.set([x0 - MARGIN, y0 - MARGIN, z0 - MARGIN, x1 + MARGIN, y1 + MARGIN, z1 + MARGIN], r * 6);
  }
  // a box round every BLOCK runs, so most of a circuit is refused (or taken) without testing each run
  const blocks = Math.ceil(n / BLOCK), big = new Float32Array(blocks * 6);
  for (let b = 0; b < blocks; b++) for (let k = 0; k < 6; k++) {
    let v = box[b * BLOCK * 6 + k];
    for (let r = b * BLOCK + 1; r < Math.min(n, (b + 1) * BLOCK); r++) v = k < 3 ? Math.min(v, box[r * 6 + k]) : Math.max(v, box[r * 6 + k]);
    big[b * 6 + k] = v;
  }
  return { n, per, total, box, big, indexed: !!src, bytes: src ? src.BYTES_PER_ELEMENT : 0,
    starts: new Int32Array(n), counts: new Int32Array(n), pos, index: g.index, posVersion: pos.version, indexVersion: g.index?.version ?? 0 };
}

// A geometry edited after it was built (or swapped for another) is drawn whole.
const fresh = (mesh, R) => {
  const g = mesh.geometry;
  return culled.enabled && g.attributes.position === R.pos && g.index === R.index && R.pos.version === R.posVersion && (g.index?.version ?? 0) === R.indexVersion && g.drawRange.count === Infinity;
};

// The six planes in the mesh's own space, so the boxes never need transforming.
function localPlanes(frustum, world) {
  const e = world.elements;
  for (let k = 0; k < 6; k++) {
    const { normal: { x, y, z }, constant: w } = frustum.planes[k], o = k * 4;
    planes[o] = x * e[0] + y * e[1] + z * e[2];
    planes[o + 1] = x * e[4] + y * e[5] + z * e[6];
    planes[o + 2] = x * e[8] + y * e[9] + z * e[10];
    planes[o + 3] = x * e[12] + y * e[13] + z * e[14] + w;
  }
}

function inside(b, o) {
  for (let p = 0; p < 24; p += 4) {
    const x = planes[p], y = planes[p + 1], z = planes[p + 2];
    // the corner furthest along the plane's normal
    if (x * b[x > 0 ? o + 3 : o] + y * b[y > 0 ? o + 4 : o + 1] + z * b[z > 0 ? o + 5 : o + 2] + planes[p + 3] < 0) return false;
  }
  return true;
}

// ---- instanced scenery (trees, shrubs, umbrellas, parked cars)
// An instanced mesh has no triangles of its own to leave out, so a large one is split into a
// few smaller ones that can be culled. The original stays where it was, undrawn, and takes
// over again if anybody moves or recounts its instances.
const PIECE_TRIS = 5000, MAX_PIECES = 16, MIN_PIECE_SPAN = 130;
const intact = (m) => culled.enabled && m.count === m.pieces.count && m.instanceMatrix === m.pieces.matrix && m.instanceMatrix.version === m.pieces.version && (m.instanceColor?.version ?? 0) === m.pieces.colorVersion;

function splitInstances(m) {
  const g = m.geometry, n = m.count, tris = (g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3;
  if (m.pieces || m.children.length || !m.frustumCulled || m.morphTexture || Array.isArray(m.material) || m.material.transparent) return 0;
  if (tris * n < 2 * PIECE_TRIS || m.instanceMatrix.usage !== THREE.StaticDrawUsage || Object.values(g.attributes).some((a) => a.isInstancedBufferAttribute)) return 0;
  const M = m.instanceMatrix.array, C = m.instanceColor?.array;
  // Consecutive instances only, drawn in their original order: distant trees tie in the depth
  // buffer and the later one wins, so another order is another picture.
  const per = Math.max(Math.ceil(PIECE_TRIS / tris), Math.ceil(n / MAX_PIECES)), lists = [];
  for (let i = 0; i < n; i += per) lists.push(Array.from({ length: Math.min(per, n - i) }, (_, k) => i + k));
  if (!m.boundingSphere) m.computeBoundingSphere();
  if (lists.length < 2 || m.boundingSphere.radius * 2 < MIN_PIECE_SPAN) return 0;
  const made = [];
  for (const list of lists) {
    const p = new THREE.InstancedMesh(g, m.material, list.length);
    list.forEach((i, j) => p.instanceMatrix.array.set(M.subarray(i * 16, i * 16 + 16), j * 16));
    if (C) { p.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3); list.forEach((i, j) => p.instanceColor.array.set(C.subarray(i * 3, i * 3 + 3), j * 3)); }
    p.computeBoundingSphere(); p.reach = p.boundingSphere; p.reach.radius += MARGIN;
    p.boundingSphere = m.boundingSphere; // three.js sorts by this one: all pieces tie with the original, and ids keep them in order
    p.castShadow = m.castShadow; p.receiveShadow = m.receiveShadow; p.renderOrder = m.renderOrder;
    p.layers.mask = m.layers.mask; p.name = m.name;
    p.customDepthMaterial = m.customDepthMaterial; p.customDistanceMaterial = m.customDistanceMaterial;
    p.onBeforeRender = m.onBeforeRender; p.onAfterRender = m.onAfterRender;
    p.onBeforeShadow = m.onBeforeShadow; p.onAfterShadow = m.onAfterShadow;
    p.userData = m.userData; // (shared: flags set on the original later reach its pieces)
    p.matrixAutoUpdate = false; // (at the origin of the original)
    p.whole = m;
    made.push(p);
  }
  // instances strewn in no particular order: every piece spans the site and nothing would be culled
  if (made.reduce((t, p) => t + p.reach.radius, 0) / made.length > 0.7 * m.boundingSphere.radius) { for (const p of made) p.dispose(); return 0; }
  m.add(...made);
  m.pieces = { count: n, matrix: m.instanceMatrix, version: m.instanceMatrix.version, colorVersion: m.instanceColor?.version ?? 0 };
  return lists.length;
}

// 0 = out of view, 1 = partly in, 2 = wholly in
function where(b, o) {
  let all = 2;
  for (let p = 0; p < 24; p += 4) {
    const x = planes[p], y = planes[p + 1], z = planes[p + 2], w = planes[p + 3];
    if (x * b[x > 0 ? o + 3 : o] + y * b[y > 0 ? o + 4 : o + 1] + z * b[z > 0 ? o + 5 : o + 2] + w < 0) return 0;
    if (all === 2 && x * b[x > 0 ? o : o + 3] + y * b[y > 0 ? o + 1 : o + 4] + z * b[z > 0 ? o + 2 : o + 5] + w < 0) all = 1;
  }
  return all;
}

// 1) while three.js collects what to draw: a mesh with no run in view is skipped altogether
const wholeObject = THREE.Frustum.prototype.intersectsObject;
THREE.Frustum.prototype.intersectsObject = function (object) {
  if (object.pieces ? intact(object) : object.whole && !intact(object.whole)) return false;
  if (object.whole) return this.intersectsSphere(_s.copy(object.reach).applyMatrix4(object.matrixWorld));
  if (!wholeObject.call(this, object)) return false;
  const R = object.runs;
  if (!R || !fresh(object, R)) return true;
  localPlanes(this, object.matrixWorld);
  // the run that was in view last time usually still is
  if (inside(R.box, (R.last || 0) * 6)) return true;
  for (let b = 0, r = 0; r < R.n; b++, r += BLOCK) {
    if (!inside(R.big, b * 6)) continue;
    for (let k = r, end = Math.min(R.n, r + BLOCK); k < end; k++) if (inside(R.box, k * 6)) { R.last = k; return true; }
  }
  return false;
};

// 2) just before its draw call: which runs, joined where they follow one another
let pending = null, ranges = 0;
function select(mesh, camera) {
  const R = mesh.runs;
  if (!fresh(mesh, R)) { pending = null; return; }
  _f.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
  localPlanes(_f, mesh.matrixWorld);
  let n = 0, open = false, drawn = 0;
  const { box, big, starts, counts, per, total } = R;
  let block = 0;
  for (let r = 0; r < R.n; r++) {
    if (r % BLOCK === 0) {
      block = where(big, (r / BLOCK) * 6);
      if (block === 0) { open = false; r += BLOCK - 1; continue; }
    }
    if (block === 1 && !inside(box, r * 6)) { open = false; continue; }
    const c = Math.min(per, total - r * per);
    if (open) counts[n - 1] += c;
    else { starts[n] = r * per; counts[n++] = c; open = true; }
    drawn += c;
  }
  if (drawn === total) { pending = null; return; }
  culled.triangles += (total - drawn) / 3;
  if (R.indexed) for (let k = 0; k < n; k++) starts[k] *= R.bytes;
  pending = R; ranges = n;
}
const release = () => { pending = null; };

// 3) the draw call itself
export function installRuns(renderer) {
  const gl = renderer.getContext();
  if (gl.apexRuns) return;
  gl.apexRuns = true;
  const multi = gl.getExtension('WEBGL_multi_draw');
  const elements = gl.drawElements.bind(gl), arrays = gl.drawArrays.bind(gl);
  gl.drawElements = (mode, count, type, offset) => {
    const R = pending;
    if (!R || !R.indexed) return elements(mode, count, type, offset);
    if (ranges === 1) elements(mode, R.counts[0], type, R.starts[0]);
    else if (multi && ranges) multi.multiDrawElementsWEBGL(mode, R.counts, 0, type, R.starts, 0, ranges);
    else for (let k = 0; k < ranges; k++) elements(mode, R.counts[k], type, R.starts[k]);
  };
  gl.drawArrays = (mode, first, count) => {
    const R = pending;
    if (!R || R.indexed) return arrays(mode, first, count);
    if (ranges === 1) arrays(mode, R.starts[0], R.counts[0]);
    else if (multi && ranges) multi.multiDrawArraysWEBGL(mode, R.starts, 0, R.counts, 0, ranges);
    else for (let k = 0; k < ranges; k++) arrays(mode, R.starts[k], R.counts[k]);
  };
}

export function cullByRuns(root) {
  const shared = new Map();
  let meshes = 0;
  const instanced = [];
  root.traverse((m) => {
    if (m.isInstancedMesh) instanced.push(m);
    if (!eligible(m)) return;
    let R = shared.get(m.geometry);
    if (!R) shared.set(m.geometry, R = buildRuns(m.geometry));
    if (R.n < 2) return;
    m.runs = R; meshes++;
    const { onBeforeRender, onAfterRender, onBeforeShadow, onAfterShadow } = m;
    m.onBeforeRender = function (r, scene, camera, ...rest) { onBeforeRender.call(this, r, scene, camera, ...rest); select(this, camera); };
    m.onAfterRender = function (...args) { release(); onAfterRender.apply(this, args); };
    m.onBeforeShadow = function (r, object, camera, shadowCamera, ...rest) { onBeforeShadow.call(this, r, object, camera, shadowCamera, ...rest); select(this, shadowCamera); };
    m.onAfterShadow = function (...args) { release(); onAfterShadow.apply(this, args); };
  });
  for (const m of instanced) splitInstances(m);
  return meshes;
}

// Scenery that moves (flags, the big wheel, pit crews) is posed once a frame, before anything is
// drawn. three.js recomputed all of its matrices again for every mirror, reflection face and the
// main view. nextFrame() lets the next pass do it; the others in that frame reuse the result.
let stamp = 0;
export const nextFrame = () => { stamp++; };
export function updateOncePerFrame(root) {
  const update = root.updateMatrixWorld;
  let done = -1;
  root.updateMatrixWorld = function (force) {
    if (!force && done === stamp) return;
    done = stamp;
    update.call(this, force);
  };
}
