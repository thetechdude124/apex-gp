import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { buildTrack } from '../src/sim/trackgen.js';
import { monaco } from '../src/sim/track_monaco.js';

registerThree();
const THREE = await import('three');
const { buildPerimeter, brakingBoards } = await import('../src/render/monaco/perimeter.js');
const { buildFlagPanels } = await import('../src/render/flags.js');
const { tunnel } = await import('../src/render/monaco/tunnel.js');
const T = buildTrack(monaco, { lines: false }), root = new THREE.Group();
const at = s => Math.round(s / T.ds) % T.N;
const point = (i, h, d = 0) => new THREE.Vector3(T.x[i] + T.nx[i] * d, T.h[i] + h, -T.y[i] - T.ny[i] * d);
const ray = new THREE.Raycaster();
function firstHit(from, to) {
  ray.set(from, to.clone().sub(from).normalize());
  ray.far = from.distanceTo(to) + .12;
  return ray.intersectObjects(root.children, false)[0];
}

test.before(() => {
  globalThis.document = mockDocument();
  // Read what was actually printed on the faces of the signs.
  const create = document.createElement;
  document.createElement = tag => {
    const c = create(tag), g = c.getContext('2d'), print = g.fillText;
    g.fillText = (text, ...args) => { c.lettering = text; print(text, ...args); };
    return c;
  };
  buildPerimeter(root, T, true);
});
test.after(() => { delete globalThis.document; });

test('Monaco guardrails and cushions follow the impact faces and leave the pit joins open', () => {
  // Probe halfway along wall sections including the recovery bays, the
  // inside and outside of the hotel hairpin and both sides of the tunnel.
  for (const s of [105, 201, 395, 611, 775, 917, 1124, 1247, 1260, 1432, 1660,
    1870, 1890, 2092, 2111, 2145, 2382, 2520, 2571, 2704, 2733, 2906, 2933, 3001, 3192]) {
    const i = at(s), j = (i + 1) % T.N;
    for (const side of [1, -1]) {
      if (side === T.pit.side && T.pit.entryGap[i]) continue;
      const d = side === 1 ? T.wallL : T.wallR;
      const mid = k => point(k, .65, side * d[k]);
      const from = point(i, .65).lerp(point(j, .65), .5), to = mid(i).lerp(mid(j), .5);
      const hit = firstHit(from, to);
      assert.ok(hit && hit.point.distanceTo(to) < .095, 'barrier mismatch at ' + s + ' side ' + side);
    }
  }
  for (const s of [T.pit.e0 + 5, T.pit.entryEnd - 4, T.pit.x0 + 4, T.pit.x1 - 5]) {
    const i = at(T.length + s);
    assert.ok(T.pit.entryGap[i]);
    assert.equal(firstHit(point(i, .7), point(i, .7, -T.wallR[i])), undefined, 'barrier across pits at ' + s);
  }
});

test('Monaco countdowns face the approach, clear the cars and are visible from the cockpit', () => {
  const boards = root.children.filter(m => m.material.emissiveMap);
  assert.deepEqual(boards.map(m => m.material.map.image.lettering), ['50', '100', '150', '200', 'DRS']);
  assert.deepEqual(brakingBoards.map(b => b.turn), [1, 3, 5, 6, 8, 10, 12, 13, 15, 17]);
  for (const board of boards) {
    const text = board.material.map.image.lettering;
    const sites = text === 'DRS' ? T.drs.map(({ start }) => [start, 1])
      : brakingBoards.filter(b => b.max >= Number(text)).map(b => [at(b.at - Number(text)), b.side]);
    const { position, normal } = board.geometry.attributes;
    assert.equal(position.count, 4 * sites.length);
    sites.forEach(([i, side], n) => {
      const label = text + ' at ' + Math.round(i * T.ds);
      const lo = new THREE.Vector3().fromBufferAttribute(position, n * 4);
      const hi = new THREE.Vector3().fromBufferAttribute(position, n * 4 + 2);
      assert.ok(lo.y > T.h[i] + 2.25 && hi.y < T.h[i] + 3.8, label);
      assert.ok(i * T.ds < tunnel.entry || i * T.ds > tunnel.exit, label);
      const centre = lo.lerp(hi, .5);
      const d = side * ((centre.x - T.x[i]) * T.nx[i] - (centre.z + T.y[i]) * T.ny[i]);
      const wall = side > 0 ? T.wallL[i] : T.wallR[i];
      assert.ok(d > wall - 1 && d < wall - .7, label);
      const driver = point((i - at(30) + T.N) % T.N, 1.08);
      const front = new THREE.Vector3().fromBufferAttribute(normal, n * 4);
      assert.ok(front.dot(driver.clone().sub(centre).normalize()) > .96, label);
      assert.ok(firstHit(driver, centre)?.object === board, label + ' hidden');
    });
  }
});

test('Monaco marshal brackets carry live race flags without poles in the street', () => {
  const mounts = root.userData.flagMounts;
  assert.ok(mounts.length > 12);
  const { update, dispose } = buildFlagPanels(root, T);
  const panels = root.children.slice(-mounts.length);
  update({ mode: 'race', flagAt: i => i === mounts[0].i ? 'green' : 'yellow' }, 0);
  panels.forEach((g, k) => {
    assert.equal(g.children.length, 2);
    assert.ok(g.position.y > T.h[mounts[k].i] + 3);
    assert.equal(g.children[1].material.color.getHex(), k ? 0xffc400 : 0x10e060);
  });
  dispose();
});
