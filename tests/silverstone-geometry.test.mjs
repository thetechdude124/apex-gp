import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';

register('./three-loader.mjs', import.meta.url);
const { profileStrip, ribbon } = await import('../src/render/ribbons.js');
const { Batch } = await import('../src/render/batch.js');
const THREE = await import('three');
const T = buildTrack(TRACKS.find(t => t.id === 'silverstone'));

// Expanding both index buffers lets us compare every rendered triangle,
// including its winding, smoothed normals and texture seams.
function checkCompact(build) {
  const full = build(false), compact = build(true);
  const count = compact.attributes.position.count;
  assert.ok(compact.index.count > 0);
  assert.ok(count < full.attributes.position.count);
  assert.equal(new Set(compact.index.array).size, count);
  assert.equal(compact.index.count, full.index.count);
  const before = full.toNonIndexed().attributes, after = compact.toNonIndexed().attributes;
  for (const key of Object.keys(before)) assert.deepEqual(after[key].array, before[key].array, key);
}

test('Silverstone gravel fans keep both taper rows and the original surface normals', () => {
  for (const side of [1, -1]) {
    const { paved, gravel } = T.edges[side];
    checkCompact(compact => ribbon(T, {
      compact, cols: 6, uScale: side,
      d0: i => side * paved[i], d1: i => side * gravel[i],
      mask: i => gravel[i] - paved[i] > 0.001,
      y: (i, t) => -0.01 - 0.02 * Math.sin(t * Math.PI),
    }));
  }
});

test('untextured Silverstone cables preserve the fence geometry across both pit openings', () => {
  const side = T.pit.side, mask = i => !T.pit.entryGap[i] && !T.edges[side].open[i];
  const spans = T.pit.entryGap.reduce((n, _, i) => n + Number(mask(i)), 0);
  for (const y of [4.64, 3.88, 2.48]) {
    const x = y > 4 ? -0.21 : 0.44;
    const profile = [[x, y - 0.014, 0], [x, y + 0.014, 1]];
    const options = { side, d: i => side * T.edges[side].wall[i], mask, profile };
    const full = profileStrip(T, { ...options, uLen: 4 }).toNonIndexed();
    const bare = profileStrip(T, { ...options, compact: true, uv: false });
    assert.equal(bare.attributes.uv, undefined);
    assert.equal(bare.index.count, spans * 6);
    const actual = bare.toNonIndexed();
    for (const name of ['position', 'normal']) {
      assert.deepEqual(actual.attributes[name].array, full.attributes[name].array);
    }
  }
});

test('mixed venue batches retain texture coordinates on the textured parts only', () => {
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true });
  steel.userData.noUV = true;
  const sign = new THREE.MeshStandardMaterial({ vertexColors: true, map: new THREE.Texture() });
  const batch = new Batch();
  for (const mat of [steel, sign]) batch.box(mat, 1, 2, 3, 0, 0, 0);
  const [plain, textured] = batch.flush(new THREE.Group());
  assert.equal(plain.geometry.attributes.uv, undefined);
  assert.equal(textured.geometry.attributes.uv.count, textured.geometry.attributes.position.count);
  assert.deepEqual(plain.geometry.attributes.position.array, textured.geometry.attributes.position.array);
});

test('Silverstone shortcut is paved across the whole fast lane with no wall or paint crossing it', async () => {
  const { buildSilverstonePit } = await import('../src/render/silverstone/pit.js');
  const root = new THREE.Group(), P = T.pit;
  const asphalt = new THREE.MeshBasicMaterial(), concrete = new THREE.MeshBasicMaterial();
  const lane = buildSilverstonePit(root, T, asphalt, concrete, new THREE.MeshBasicMaterial());
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  for (const offset of [-2.8, 0, 2.8]) {
    for (let r = P.entryEnd + 1; r < P.e1; r += 1.5) {
      const p = P.lanePos(r, offset);
      ray.ray.origin.set(p.x, p.h + 3, -p.y);
      const [hit] = ray.intersectObjects(root.children);
      assert.equal(hit?.object, lane, 'obstruction or gap at ' + r);
      assert.ok(Math.abs(hit.point.y - p.h) < .04, 'vertical step at ' + r);
    }
  }
});

test('pit grass meets the road on each side from the fork to the Wing', async () => {
  const { buildSilverstonePit } = await import('../src/render/silverstone/pit.js');
  const root = new THREE.Group(), bp = T.pit.bypass;
  const asphalt = new THREE.MeshBasicMaterial(), grass = new THREE.MeshBasicMaterial();
  buildSilverstonePit(root, T, asphalt, new THREE.MeshBasicMaterial(), grass);
  const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0));
  // Probe just inside and outside the joint, including the tight bend.
  for (let k = 0; k < bp.rows.length - 1; k++) {
    const a = bp.rows[k], b = bp.rows[k + 1];
    for (const side of [-1, 1]) {
      if (side === -1 && k >= bp.wallStart) continue;
      const edge = side === -1 ? 'left' : 'right';
      // The two roads are less than 45 cm apart at the tip.
      for (const offset of k === 0 ? [-.06, .06] : [-.06, .06, .45]) {
        const d = p => p[edge] + side * offset;
        const x = p => p.x - p.nx * d(p), y = p => p.y - p.ny * d(p);
        const h = (a.h + b.h) / 2 - .007;
        ray.ray.origin.set((x(a) + x(b)) / 2, h + 2, -(y(a) + y(b)) / 2);
        const [hit] = ray.intersectObjects(root.children);
        const where = edge + ' edge at ' + a.s;
        assert.ok(hit?.object.material === (offset < 0 ? asphalt : grass), where);
        assert.ok(Math.abs(hit.point.y - h) < .01, 'step at ' + where);
      }
    }
  }
});

test('Silverstone trees stay beyond the outer fences around Copse Wood, Hangar and Stowe', async () => {
  const { silverstoneScenery: sc } = await import('../src/render/silverstone/venue.js');
  const spots = { oak: [], beech: [] };
  assert.equal(sc.count, 0);
  sc.treeBelts(T, spots, () => ({ h: 0, dist: 100, wl: 0 }), () => false);
  const trees = [...spots.oak, ...spots.beech];
  assert.ok(trees.length > 0 && trees.length < 500);
  for (const [x, , z] of trees) {
    let nearest = 0, best = Infinity;
    for (let i = 0; i < T.N; i++) {
      const d2 = (x - T.x[i]) ** 2 + (-z - T.y[i]) ** 2;
      if (d2 < best) { best = d2; nearest = i; }
    }
    assert.ok(nearest * T.ds > 2900 && nearest * T.ds < 5250);
    assert.ok(Math.sqrt(best) > T.wallL[nearest] + 8);
  }
});
