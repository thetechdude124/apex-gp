import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { buildTrack } from '../src/sim/trackgen.js';
import { monaco } from '../src/sim/track_monaco.js';

registerThree();
const THREE = await import('three');
const { casinoSquare } = await import('../src/render/monaco/square.js');
const { gardens } = await import('../src/render/monaco/landmarks.js');

test('Hotel, Casino Square and hairpin planters stay behind the Armco', () => {
  const T = buildTrack(monaco, { lines: false });
  const root = new THREE.Group();
  globalThis.document = mockDocument();
  try {
    casinoSquare(root, true);
    gardens(root, T);
  } finally {
    delete globalThis.document;
  }
  // Textured bays wrap the curved hotel facade. The two diagonals must
  // share a midpoint or the windows collapse into stretched triangles.
  const bays = root.children.find(m => m.material.emissiveMap);
  const pos = bays.geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 4) {
    for (let j = 0; j < 3; ++j) {
      const c = k => pos.getComponent(i + k, j);
      assert.ok(Math.abs(c(0) + c(2) - c(1) - c(3)) < .0003, 'warped facade at vertex ' + i);
    }
  }
  // A transparent tree card spans the entire width of the crown even at
  // ground level. Test the physical parts of the garden and the buildings.
  const structures = root.children.filter(m => !m.material.map?.userData.apexTreeKind);
  const probe = new THREE.Raycaster();
  for (let i = Math.round(680 / T.ds); i * T.ds < 1360; i += 2) {
    const x = T.x[i] - T.wallR[i] * T.nx[i], y = T.y[i] - T.wallR[i] * T.ny[i];
    probe.ray.origin.set(x, T.h[i] + 1.05, -y);
    probe.ray.direction.set(T.nx[i], 0, -T.ny[i]);
    probe.far = T.wallL[i] + T.wallR[i];
    const hit = probe.intersectObjects(structures)[0];
    assert.ok(!hit, `${hit?.object.name} projects onto the road at ${i * T.ds} m`);
  }
  // The Casino, Café and Rotunda should remain visible above the nearby
  // stands. Check the roof surfaces independently of the track clearance.
  probe.ray.direction.set(0, -1, 0);
  probe.far = 50;
  for (const [x, y] of [[598, 956], [639, 1002], [623, 1093]]) {
    probe.ray.origin.set(x, 100, -y);
    const roof = probe.intersectObjects(structures)[0];
    assert.ok(roof && roof.point.y > 57, 'missing elevation at ' + [x, y]);
  }
});
