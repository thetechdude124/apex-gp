import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { buildTrack } from '../src/sim/trackgen.js';
import { monaco } from '../src/sim/track_monaco.js';
import { coast, pontoons } from '../src/render/monaco/coast.js';

registerThree();
const THREE = await import('three');
const { buildHarbour } = await import('../src/render/monaco/harbour.js');
const root = new THREE.Group(), T = buildTrack(monaco, { lines: false });

test.before(() => {
  globalThis.document = mockDocument();
  try { buildHarbour(root, T, true); } finally { delete globalThis.document; }
  root.updateMatrixWorld();
});

test('Port Hercule berths keep the hulls afloat and off the quays', () => {
  const p = new THREE.Vector3(), m = new THREE.Matrix4();
  const shore = [...coast, [2300, -800]];
  const fingers = Object.values(pontoons).map(([a, b, c, d, w]) => {
    const l = Math.hypot(c - a, d - b), u = (c - a) / l, v = (d - b) / l;
    return (x, y) => {
      const t = (x - a) * u + (y - b) * v;
      return t > 0 && t < l && Math.abs((x - a) * v - (y - b) * u) < w / 2;
    };
  });
  function afloat(x, y) {
    let inside = false;
    for (let i = 0; i < shore.length; i++) {
      const [a, b] = shore[i], [c, d] = shore[(i + 1) % shore.length];
      if ((y < b) !== (y < d) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
    }
    return inside && !fingers.some(onPier => onPier(x, y));
  }
  let count = 0;
  for (const mesh of root.children.filter(o => o.isInstancedMesh)) {
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      // Test the actual submerged sections, including the pointed bows.
      let keel = 0;
      for (let k = 0; k < pos.count; k++) {
        if (pos.getY(k) >= 0) continue;
        p.fromBufferAttribute(pos, k).applyMatrix4(m);
        keel = Math.min(keel, p.y);
        assert.ok(afloat(p.x, -p.z), 'grounding at ' + [p.x, -p.z]);
      }
      assert.ok(keel < 0);
      count++;
    }
  }
  assert.ok(count > 150);
});

test('Quays, pool and viewing platforms leave the road and pit fast lane clear', () => {
  const ray = new THREE.Raycaster();
  const check = (x, y, h, nx, ny, left, right, label) => {
    ray.ray.origin.set(x - nx * right, h + .9, -y + ny * right);
    ray.ray.direction.set(nx, 0, -ny);
    ray.far = left + right;
    const hit = ray.intersectObjects(root.children)[0];
    assert.ok(!hit, label + ' obstructed at ' + hit?.point.toArray());
  };
  for (let i = Math.round(1910 / T.ds); i * T.ds < 2960; i += 3) {
    check(T.x[i], T.y[i], T.h[i], T.nx[i], T.ny[i], T.wallL[i], T.wallR[i], 'track at ' + i * T.ds);
  }
  for (let r = T.pit.lim0; r <= T.pit.lim1; r += 4) {
    const p = T.pit.lanePos(r), q = T.pit.lanePos(r + 1);
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    check(p.x, p.y, p.h, (p.y - q.y) / d, (q.x - p.x) / d, 3, 3, 'pit lane at ' + r);
  }
});
