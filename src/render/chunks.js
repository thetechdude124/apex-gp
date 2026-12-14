// Scenery is built one material at a time for a whole circuit, so most of its meshes span the
// entire site and frustum culling never rejects any of them: every frame (and every shadow,
// mirror and reflection pass) drew the full circuit. chunkForCulling cuts each of those meshes
// into a grid of pieces that share its vertex buffers and material. Nothing changes on screen,
// but only the pieces a camera can see are sent to the GPU.
//
// The original mesh stays in the scene as the parent of its pieces (so code that hides it or
// swaps flags on its material still works) and is moved to a layer no camera renders.
import * as THREE from 'three';

const HIDDEN_LAYER = 31;

function eligible(m, minSpan, minTris) {
  if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.isBatchedMesh || !m.frustumCulled) return false;
  if (m.userData.noChunk || m.userData.chunked || m.parent?.userData.chunked || Array.isArray(m.material)) return false;
  const g = m.geometry, pos = g?.attributes?.position;
  if (!pos || pos.usage !== THREE.StaticDrawUsage || (g.index && g.index.usage !== THREE.StaticDrawUsage)) return false;
  if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity || Object.keys(g.morphAttributes).length) return false;
  if ((g.index ? g.index.count : pos.count) / 3 < minTris) return false;
  if (!g.boundingBox) g.computeBoundingBox();
  const b = g.boundingBox;
  return Math.max(b.max.x - b.min.x, b.max.z - b.min.z) >= minSpan;
}

function split(mesh, trisPerPiece, minCell) {
  const g = mesh.geometry, pos = g.attributes.position, b = g.boundingBox;
  const src = g.index ? g.index.array : null, n = (src ? src.length : pos.count) / 3;
  const spanX = b.max.x - b.min.x + 1e-3, spanZ = b.max.z - b.min.z + 1e-3;
  const cell = Math.max(minCell, Math.sqrt((spanX * spanZ) / Math.max(2, n / trisPerPiece)));
  const nx = Math.max(1, Math.ceil(spanX / cell)), nz = Math.max(1, Math.ceil(spanZ / cell));
  if (nx * nz < 2) return 0;
  const stride = pos.isInterleavedBufferAttribute ? pos.data.stride : 3, off = pos.isInterleavedBufferAttribute ? pos.offset : 0;
  const arr = pos.isInterleavedBufferAttribute ? pos.data.array : pos.array;
  // pass 1: the cell of each triangle (by its centre)
  const cellOf = new Uint16Array(n), count = new Uint32Array(nx * nz);
  for (let t = 0; t < n; t++) {
    const a = (src ? src[t * 3] : t * 3) * stride + off, c = (src ? src[t * 3 + 1] : t * 3 + 1) * stride + off, d = (src ? src[t * 3 + 2] : t * 3 + 2) * stride + off;
    const cx = (arr[a] + arr[c] + arr[d]) / 3, cz = (arr[a + 2] + arr[c + 2] + arr[d + 2]) / 3;
    const k = Math.min(nx - 1, Math.floor((cx - b.min.x) / cell)) + nx * Math.min(nz - 1, Math.floor((cz - b.min.z) / cell));
    cellOf[t] = k; count[k]++;
  }
  let used = 0;
  for (let k = 0; k < count.length; k++) if (count[k]) used++;
  if (used < 2) return 0;
  // pass 2: one index buffer and one bounding box per cell
  const Index = pos.count > 65535 ? Uint32Array : Uint16Array;
  const lists = Array.from(count, (c) => (c ? new Index(c * 3) : null)), fill = new Uint32Array(count.length);
  const boxes = Array.from(count, (c) => (c ? new THREE.Box3() : null)), v = new THREE.Vector3();
  for (let t = 0; t < n; t++) {
    const k = cellOf[t], L = lists[k], box = boxes[k];
    for (let j = 0; j < 3; j++) {
      const i = src ? src[t * 3 + j] : t * 3 + j, p = i * stride + off;
      L[fill[k]++] = i;
      box.expandByPoint(v.set(arr[p], arr[p + 1], arr[p + 2]));
    }
  }
  for (let k = 0; k < lists.length; k++) {
    if (!lists[k]) continue;
    const part = new THREE.BufferGeometry();
    for (const name in g.attributes) part.setAttribute(name, g.attributes[name]);
    part.setIndex(new THREE.BufferAttribute(lists[k], 1));
    part.boundingBox = boxes[k];
    part.boundingSphere = boxes[k].getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(part, mesh.material);
    m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; m.renderOrder = mesh.renderOrder;
    m.customDepthMaterial = mesh.customDepthMaterial; m.customDistanceMaterial = mesh.customDistanceMaterial;
    m.onBeforeRender = mesh.onBeforeRender; m.onAfterRender = mesh.onAfterRender;
    m.userData = mesh.userData; // shared on purpose: flags set on the original later reach its pieces
    m.matrixAutoUpdate = false; // (identity under the original; the parent's world matrix is its own)
    mesh.add(m);
  }
  mesh.userData.chunked = true;
  mesh.layers.set(HIDDEN_LAYER);
  return used;
}

// trisPerPiece: aim for pieces of about this many triangles (smaller meshes get fewer, larger
// pieces, so the number of draw calls stays in hand). minCell: no piece smaller than this, metres.
export function chunkForCulling(root, { minSpan = 220, minTris = 1200, trisPerPiece = 2500, minCell = 90, only = null } = {}) {
  const todo = [];
  root.traverse((m) => { if ((!only || only(m)) && eligible(m, minSpan, minTris)) todo.push(m); });
  let meshes = 0, pieces = 0;
  for (const m of todo) { const k = split(m, trisPerPiece, minCell); if (k) { meshes++; pieces += k; } }
  return { meshes, pieces };
}

// test hook: draw the chunked meshes whole again (on = false), or in pieces. (Pieces share their
// parent's userData, so a piece is told apart by having a chunked parent.)
export function setChunking(root, on) {
  root.traverse((m) => {
    if (!m.userData.chunked) return;
    const piece = !!m.parent?.userData.chunked && m.parent.isMesh && m.parent.geometry !== m.geometry && m.children.length === 0;
    m.layers.set(piece === on ? 0 : HIDDEN_LAYER);
  });
}
