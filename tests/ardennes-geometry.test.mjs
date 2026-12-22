import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { ardennes } from '../src/sim/track_ardennes.js';
import { buildTrack } from '../src/sim/trackgen.js';

registerThree();
const THREE = await import('three');
const { buildBarriers } = await import('../src/render/barriers.js');
const { buildBrakingBoards } = await import('../src/render/brakingBoards.js');
const { getVenue } = await import('../src/render/grandstand.js');
const { buildArdennesRoad } = await import('../src/render/ardennes/road.js');

// The builders draw procedural textures. Only the geometry needs to be real here.

test.before(() => { globalThis.document = mockDocument(); });
test.after(() => { delete globalThis.document; });

// Sections share attributes, so check vertex usage across all their index buffers.
function checkSections(root) {
  const used = new Map(), p = new THREE.Vector3();
  let triangles = 0;
  for (const { geometry: g } of root.children) {
    const pos = g.attributes.position;
    if (!used.has(pos)) used.set(pos, new Uint8Array(pos.count));
    const seen = used.get(pos);
    if (!g.boundingSphere) g.computeBoundingSphere();
    for (const i of g.index.array) {
      seen[i] = 1;
      p.fromBufferAttribute(pos, i);
      assert.ok(g.boundingSphere.distanceToPoint(p) < 1e-5, 'culling sphere must contain every drawn vertex');
    }
    triangles += g.index.count / 3;
  }
  for (const seen of used.values()) assert.ok(seen.every(Boolean), 'unused vertex');
  return triangles;
}

const track = buildTrack(ardennes);
for (const T of [track, track.forGrid(['falke'])]) {
  const long = T.ardennes.exit.long, layout = long ? 'endurance' : 'GP';
  test(`Ardennes ${layout} brake boards face approaching cars and count down outside the kerbs`, t => {
    const root = new THREE.Group(), { mats } = getVenue(root);
    // Read the number actually printed on each material's canvas.
    t.mock.method(document, 'createElement', () => ({
      getContext() { return { fillRect() {}, strokeRect() {}, fillText: n => { this.metres = Number(n); } }; },
    }));
    buildBrakingBoards(root, T, mats, long);
    const faces = root.children.filter(m => m.material.map);
    assert.deepEqual(faces.map(m => m.material.map.image.metres), [50, 100, 150, 200]);
    assert.deepEqual(T.def.brakingBoards.map(b => b.turn), [1, 5, 8, 9, 10, 12, 14, 18]);
    for (const { material, geometry } of faces) {
      if (long) assert.equal(material.emissiveMap, material.map);
      const n = material.map.image.metres, zones = T.def.brakingBoards.filter(b => b.max >= n);
      const { position, normal } = geometry.attributes;
      assert.equal(position.count, zones.length * 4);
      zones.forEach(({ at, side, turn }, k) => {
        const s = at - n, i = s / T.ds, label = 'T' + turn + ' at ' + n;
        const bottomLeft = new THREE.Vector3().fromBufferAttribute(position, 4 * k);
        const bottomRight = new THREE.Vector3().fromBufferAttribute(position, 4 * k + 1);
        const topRight = new THREE.Vector3().fromBufferAttribute(position, 4 * k + 2);
        assert.ok(Math.abs(bottomLeft.distanceTo(bottomRight) - 1.52) < .001, label + ' width');
        assert.ok(Math.abs(bottomRight.distanceTo(topRight) - 1.28) < .001, label + ' height');
        const centre = bottomLeft.lerp(topRight, .5);
        const dx = centre.x - T.x[i], dy = -centre.z - T.y[i];
        const d = dx * T.nx[i] + dy * T.ny[i];
        assert.ok(Math.abs(dx * T.tx[i] + dy * T.ty[i]) < .001, label);
        assert.ok(side * d > T.halfWidth[i] + 2 && side * d < T.edges[side].wall[i] - 1, label);
        assert.ok(!T.pit.zone[i] || side !== T.pit.side, label);
        const ground = T.pit.pos(s, d).h + T.contactHeight(T, i, 0, d);
        assert.ok(Math.abs(centre.y - ground - 1.4) < .001, label);
        const p = T.pit.pos(s - 40, 0), view = new THREE.Vector3(p.x, centre.y, -p.y).sub(centre).normalize();
        assert.ok(view.dot(new THREE.Vector3().fromBufferAttribute(normal, 4 * k)) > .99, label);
      });
    }
  });

  // Face counts from the original unpartitioned survey, including the pit openings.
  test(`Ardennes ${layout} barriers retain all faces and share the venue textures`, () => {
    const root = new THREE.Group();
    buildBarriers(root, T);
    assert.equal(checkSections(root), long ? 359652 : 359628);
    const { pitFenceMap } = root.userData;
    const { mats } = getVenue(root);
    assert.ok(pitFenceMap && root.children.some(m => m.material.map === pitFenceMap));
    assert.ok(root.children.some(m => m.material.map === mats.banner.map));
    for (const m of root.children) if (!m.material.map) assert.ok(!m.geometry.attributes.uv);
  });

  test(`Ardennes ${layout} shoulder and pit sections keep every face with 16-bit indices`, () => {
    const root = new THREE.Group(), map = new THREE.Texture();
    const surfaces = buildArdennesRoad(root, T, { map, normal: map, rough: map }, { grass: [60, 90, 50], dry: 0.2 });
    assert.equal(checkSections(root), long ? 273512 : 273446);
    for (const { geometry: g, material } of root.children) {
      assert.ok(g.index.array instanceof Uint16Array);
      // The stripe shader still needs UVs, even with vertex colours.
      assert.equal(g.hasAttribute('uv'), material !== surfaces.kerb);
      assert.equal(g.hasAttribute('color'), material.vertexColors);
    }
  });
}
