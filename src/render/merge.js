// Scenery is built object by object (a stand here, a marshal post there), and each object is a
// few meshes that all use the same handful of shared materials. Measured on the grid, the frame
// cost followed the number of draw calls, not the number of triangles or pixels: so the static
// meshes of a circuit that share a material are joined into one mesh per material here, once,
// when the circuit is built. A circuit goes from about 600 scenery draw calls to about 150, in
// the main view and again in every shadow, mirror and reflection pass.
//
// Only meshes that cannot change are joined: visible, opaque, one material, static buffers, no
// children. The originals stay in the scene graph (moved to a layer no camera renders) so that
// anything holding a reference to one still has a valid object; mergeCheck() reports any that
// were moved or hidden afterwards, which would mean it should have been left out (userData.noMerge).
import * as THREE from 'three';

const HIDDEN_LAYER = 31;
const EMPTY = new THREE.BufferGeometry();
const shown = (o, root) => { for (let p = o; p && p !== root.parent; p = p.parent) if (!p.visible) return false; return true; };

function eligible(m, root) {
  if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.isBatchedMesh || !m.frustumCulled || m.children.length) return false;
  if (m.userData.noMerge || m.userData.chunked || Array.isArray(m.material) || m.material.transparent) return false;
  if (m.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || m.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return false;
  const g = m.geometry;
  if (!g?.attributes?.position || g.drawRange.start !== 0 || g.drawRange.count !== Infinity || Object.keys(g.morphAttributes).length) return false;
  for (const name in g.attributes) { const a = g.attributes[name]; if (a.isInterleavedBufferAttribute || a.usage !== THREE.StaticDrawUsage) return false; }
  return shown(m, root);
}

function keyOf(m) {
  const g = m.geometry;
  const attrs = Object.keys(g.attributes).sort().map((n) => { const a = g.attributes[n]; return `${n}:${a.itemSize}:${a.array.constructor.name}:${a.normalized ? 1 : 0}`; }).join(',');
  return [m.material.id, m.castShadow ? 1 : 0, m.receiveShadow ? 1 : 0, m.renderOrder, attrs, m.customDepthMaterial?.id ?? '', JSON.stringify(m.userData)].join('|');
}

function join(list, root, inv) {
  const first = list[0], names = Object.keys(first.geometry.attributes);
  let verts = 0, idx = 0;
  for (const m of list) { const g = m.geometry; verts += g.attributes.position.count; idx += g.index ? g.index.count : g.attributes.position.count; }
  const out = {};
  for (const n of names) { const a = first.geometry.attributes[n]; out[n] = new a.array.constructor(verts * a.itemSize); }
  const index = new (verts > 65535 ? Uint32Array : Uint16Array)(idx);
  const mat = new THREE.Matrix4(), nrm = new THREE.Matrix3(), v = new THREE.Vector3();
  let vo = 0, io = 0;
  for (const m of list) {
    const g = m.geometry, count = g.attributes.position.count;
    mat.multiplyMatrices(inv, m.matrixWorld); nrm.getNormalMatrix(mat);
    const flip = mat.determinant() < 0;
    for (const n of names) {
      const a = g.attributes[n], dst = out[n], size = a.itemSize, src = a.array;
      if (n === 'position' || n === 'normal' || n === 'tangent') {
        for (let i = 0; i < count; i++) {
          v.set(src[i * size], src[i * size + 1], src[i * size + 2]);
          if (n === 'position') v.applyMatrix4(mat); else if (n === 'normal') v.applyMatrix3(nrm).normalize(); else v.transformDirection(mat);
          const o = (vo + i) * size;
          dst[o] = v.x; dst[o + 1] = v.y; dst[o + 2] = v.z;
          if (size === 4) dst[o + 3] = flip ? -src[i * size + 3] : src[i * size + 3];
        }
      } else dst.set(src.subarray(0, count * size), vo * size);
    }
    const src = g.index ? g.index.array : null, n = src ? src.length : count;
    for (let i = 0; i < n; i += 3) {
      const a = (src ? src[i] : i) + vo, b = (src ? src[i + 1] : i + 1) + vo, c = (src ? src[i + 2] : i + 2) + vo;
      index[io++] = a; index[io++] = flip ? c : b; index[io++] = flip ? b : c;
    }
    vo += count;
  }
  const geo = new THREE.BufferGeometry();
  for (const n of names) { const a = first.geometry.attributes[n]; geo.setAttribute(n, new THREE.BufferAttribute(out[n], a.itemSize, a.normalized)); }
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, first.material);
  mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; mesh.renderOrder = first.renderOrder;
  mesh.customDepthMaterial = first.customDepthMaterial;
  mesh.userData = { ...first.userData, merged: list.length };
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// Returns { meshes, into } and keeps what mergeCheck needs on root.userData.merge.
export function mergeStatic(root, { free = true } = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), groups = new Map();
  root.traverse((m) => { if (eligible(m, root)) { const k = keyOf(m); (groups.get(k) || groups.set(k, []).get(k)).push(m); } });
  const sources = [], merged = [];
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const mesh = join(list, root, inv);
    merged.push(mesh);
    for (const m of list) {
      sources.push({ m, world: m.matrixWorld.clone(), geometry: free ? null : m.geometry });
      m.layers.set(HIDDEN_LAYER);
      if (free) m.geometry = EMPTY; // (never drawn again: its buffers would only take memory)
    }
  }
  for (const mesh of merged) root.add(mesh);
  root.userData.merge = { sources, merged };
  return { meshes: sources.length, into: merged.length };
}

// test hooks -------------------------------------------------------------------------------
// the originals that were moved or hidden since the merge (there should be none)
export function mergeCheck(root) {
  const s = root.userData.merge?.sources || [], bad = [];
  for (const { m, world } of s) {
    const moved = m.matrixWorld.elements.some((e, i) => Math.abs(e - world.elements[i]) > 1e-4);
    if (moved || !shown(m, root)) bad.push(`${moved ? 'moved' : 'hidden'}: ${m.name || m.parent?.name || m.parent?.parent?.name || '(unnamed)'} material ${m.material.name || m.material.id}`);
  }
  return bad;
}
// draw the originals (on = false) or the merged meshes; needs mergeStatic(root, { free: false })
export function setMerged(root, on) {
  const d = root.userData.merge;
  if (!d) return;
  for (const s of d.sources) if (s.geometry) s.m.layers.set(on ? HIDDEN_LAYER : 0);
  for (const m of d.merged) m.visible = on;
}
