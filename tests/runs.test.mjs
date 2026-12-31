import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';

registerThree();
const THREE = await import('three');
const { culled, cullByRuns, installRuns, nextFrame, updateOncePerFrame } = await import('../src/render/runs.js');

function stripMesh(count, span) {
  const pos = new Float32Array(count * 3 * 3);
  const idx = new Uint32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = (i / count) * span;
    const o = i * 9;
    pos.set([x, 0, 0, x + 0.5, 0, 0, x, 1, 0], o);
    idx.set([i * 3, i * 3 + 1, i * 3 + 2], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial());
}

test('cullByRuns builds runs for large meshes, skips small ones, and culls out-of-view ranges', () => {
  const root = new THREE.Group();
  const big = stripMesh(1200, 400);
  const small = stripMesh(100, 10);
  root.add(big, small);
  root.updateMatrixWorld(true);

  const count = cullByRuns(root);
  assert.equal(count, 1);
  assert.ok(big.runs && big.runs.n >= 2);
  assert.equal(small.runs, undefined);

  // Camera far behind the mesh looking away -> frustum rejects big entirely
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 1, 100);
  cam.position.set(0, 5, -50);
  cam.lookAt(0, 5, -150);
  cam.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  );
  assert.equal(frustum.intersectsObject(big), false);

  // Camera looking only at the start of the strip (x ~ 0..40) -> partial cull
  cam.position.set(10, 5, 20);
  cam.lookAt(10, 0, 0);
  cam.updateMatrixWorld(true);
  frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  assert.equal(frustum.intersectsObject(big), true);

  culled.triangles = 0;
  big.onBeforeRender(null, null, cam);
  assert.ok(culled.triangles > 500, `expected > 500 culled tris, got ${culled.triangles}`);
  big.onAfterRender();
});

test('splitInstances splits ordered InstancedMesh and preserves layers and name, but skips scrambled instances', () => {
  const box = new THREE.BoxGeometry(1, 1, 1); // 12 tris per instance
  const mat = new THREE.MeshStandardMaterial();
  const n = 1000; // 12,000 tris >= 2 * 5000

  const ordered = new THREE.InstancedMesh(box, mat, n);
  ordered.name = 'Ordered Trees';
  ordered.layers.set(2);
  ordered.castShadow = true;
  ordered.renderOrder = 4;
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) ordered.setMatrixAt(i, m.makeTranslation(i * 0.5, 0, 0));

  const scrambled = new THREE.InstancedMesh(box, mat, n);
  scrambled.name = 'Scrambled';
  for (let i = 0; i < n; i++) scrambled.setMatrixAt(i, m.makeTranslation(((i * 97) % n) * 0.5, 0, 0));

  const root = new THREE.Group();
  root.add(ordered, scrambled);
  root.updateMatrixWorld(true);
  cullByRuns(root);

  assert.ok(ordered.pieces && ordered.children.length >= 2, 'ordered mesh is split into pieces');
  for (const piece of ordered.children) {
    assert.equal(piece.layers.mask, ordered.layers.mask, 'piece inherits layers.mask');
    assert.equal(piece.name, 'Ordered Trees', 'piece inherits name');
    assert.equal(piece.castShadow, true);
    assert.equal(piece.renderOrder, 4);
  }
  assert.equal(scrambled.pieces, undefined, 'scrambled mesh is not split');
  assert.equal(scrambled.children.length, 0);
  box.dispose(); mat.dispose();
});

test('installRuns wraps drawElements/drawArrays once and updateOncePerFrame deduplicates per-frame updates', () => {
  let elemCalls = 0, arrCalls = 0;
  const gl = {
    getExtension: () => null,
    drawElements() { elemCalls++; },
    drawArrays() { arrCalls++; },
  };
  const renderer = { getContext: () => gl };
  installRuns(renderer);
  const wrapped = gl.drawElements;
  installRuns(renderer); // idempotent
  assert.equal(gl.drawElements, wrapped);
  gl.drawElements(4, 3, 5123, 0);
  gl.drawArrays(4, 0, 3);
  assert.equal(elemCalls, 1);
  assert.equal(arrCalls, 1);

  const root = new THREE.Group();
  let updates = 0;
  const orig = root.updateMatrixWorld.bind(root);
  root.updateMatrixWorld = (force) => { updates++; orig(force); };
  updateOncePerFrame(root);

  nextFrame();
  root.updateMatrixWorld();
  root.updateMatrixWorld();
  assert.equal(updates, 1, 'second call in same frame skipped');
  root.updateMatrixWorld(true);
  assert.equal(updates, 2, 'forced update still runs');
  nextFrame();
  root.updateMatrixWorld();
  assert.equal(updates, 3, 'runs again after nextFrame()');
});
