import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { ardennes } from '../src/sim/track_ardennes.js';
import { buildTrack } from '../src/sim/trackgen.js';

register('./three-loader.mjs', import.meta.url);
const THREE = await import('three');
const { buildBarriers } = await import('../src/render/barriers.js');
const { getVenue } = await import('../src/render/grandstand.js');
const { buildArdennesRoad } = await import('../src/render/ardennes/road.js');

// The builders draw procedural textures. Only the geometry needs to be real here.
const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
const ctx = new Proxy({
  createImageData: pixels,
  getImageData: (x, y, w, h) => pixels(w, h),
  measureText: () => ({ width: 1 }),
}, { get: (obj, key) => obj[key] ?? (() => ctx) });
test.before(() => { globalThis.document = { createElement: () => ({ getContext: () => ctx }) }; });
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
