import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { buildTrack } from '../src/sim/trackgen.js';
import { monaco } from '../src/sim/track_monaco.js';

registerThree();
const THREE = await import('three');
const { buildPerimeter, brakingBoards } = await import('../src/render/monaco/perimeter.js');
const { streetlights } = await import('../src/render/monaco/streetlights.js');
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
    g.fillText = (text, ...args) => { c.lettering = (c.lettering ?? '') + text; print(text, ...args); };
    return c;
  };
  buildPerimeter(root, T, true);
  streetlights(root, T, true);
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
      if (T.edges[side].escape[i]) continue; // checked on the independent outline below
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

test('the rail follows every runoff return and leaves the escape roads open to cars', () => {
  for (const { start, end, points, side, turn } of T.escapes) {
    // Check the original edge of the street. A continuous Armco, wire,
    // sponsor sheet or lamp passing through the opening would block a ray.
    let clear = 0;
    for (let i = start + 1; i < end; i += 3) {
      const d = side * T.edges[side].paved[i], v = point(i, 0, d);
      if (points.some(p => Math.hypot(v.x - p.x, v.z + p.y) < 2.6)) continue;
      for (const h of [.65, 1.7]) {
        const hit = firstHit(point(i, h, d - side), point(i, h, d + side));
        assert.ok(!hit, 'blocked T' + turn + ' at ' + i * T.ds);
      }
      clear++;
    }
    assert.ok(clear > 1, 'no open mouth at T' + turn);
    // Probe the incoming face of each change of material, the two
    // seams and regular samples right around the back of each bay.
    for (let k = 1; k < points.length; k++) {
      const a = points[k - 1], b = points[k];
      if (k > 1 && k < points.length - 1 && k % 4 && a.pad === b.pad) continue;
      const p = new THREE.Vector3(a.x + b.x, a.h + b.h + 1.3, -a.y - b.y).multiplyScalar(.5);
      const axis = new THREE.Vector3(b.y - a.y, 0, b.x - a.x).normalize();
      const hit = firstHit(p.clone().addScaledVector(axis, side * .6), p);
      assert.ok(hit && hit.point.distanceTo(p) < .095, 'return at T' + turn + ' panel ' + k);
    }
  }
});

test('marshal shelters, sign supports and lamp posts stay off the paved runoffs', () => {
  const equipment = root.children.filter(m =>
    m.material === root.userData.monacoRails.steel || m.material.isMeshLambertMaterial);
  for (const { turn, start, side, points, vertices } of T.escapes) {
    const box = new THREE.Box3().setFromPoints(vertices.map(p => new THREE.Vector3(p.x, p.h, -p.y)));
    box.max.y += 2.4;
    const p = new THREE.Vector3();
    for (const m of equipment) {
      const pos = m.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        if (!box.containsPoint(p.fromBufferAttribute(pos, k))) continue;
        const pr = { i: start, d: side * 30 };
        T.projectRunoff(pr, { X: p.x, Y: -p.z });
        if (pr.runoffH == null || p.y < pr.runoffH + .1 || p.y > pr.runoffH + 2.4) continue;
        // End plates on a crash cushion terminate on the impact face.
        assert.ok(points.some(q => Math.hypot(p.x - q.x, p.z + q.y) < .08),
          'equipment on pavement at T' + turn + ' (' + p.x + ', ' + -p.z + ')');
      }
    }
  }
});

test('the higher nets protect stands while the hotel island, quay and gallery remain visible', () => {
  const mesh = root.children.filter(m => m.material === root.userData.monacoRails.net);
  for (const [s, side, expected] of [
    [146, 1, 2], [446, 1, 1], [899, 1, 2], [1254, 1, 0], [1254, -1, 2],
    [1336, -1, 1], [1650, 1, 0], [1650, -1, 0], [1948, 1, 1], [2078, 1, 0],
    [2440, -1, 2], [2620, -1, 1], [2810, 1, 2],
  ]) {
    const i = at(s);
    for (const [level, h] of [[1, 2.1], [2, 3.4]]) {
      ray.set(point(i, h), new THREE.Vector3(T.nx[i] * side, 0, -T.ny[i] * side));
      const wall = side === 1 ? T.wallL[i] : T.wallR[i];
      ray.far = wall + 2;
      const [hit] = ray.intersectObjects(mesh);
      assert.equal(!!hit, level <= expected, 'net height at ' + [s, side, h]);
      if (hit && side === -1 && s === 1254) assert.ok(hit.distance > wall + 1.38, 'net inside tyre stack');
    }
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
      assert.ok(lo.y > T.h[i] + 1.3 && hi.y < T.h[i] + 3, label);
      assert.ok(hi.y - lo.y > 2 * Math.hypot(hi.x - lo.x, hi.z - lo.z), label + ' should be upright');
      assert.ok(i * T.ds < tunnel.entry || i * T.ds > tunnel.exit, label);
      const centre = lo.lerp(hi, .5);
      const d = side * ((centre.x - T.x[i]) * T.nx[i] - (centre.z + T.y[i]) * T.ny[i]);
      const wall = side > 0 ? T.wallL[i] : T.wallR[i];
      assert.ok(d > wall - .5 && d < wall - .32, label);
      const driver = point((i - at(30) + T.N) % T.N, 1.08);
      const front = new THREE.Vector3().fromBufferAttribute(normal, n * 4);
      assert.ok(front.dot(driver.clone().sub(centre).normalize()) > .96, label);
      assert.ok(firstHit(driver, centre)?.object === board, label + ' hidden');
    });
  }
});

test('Monaco marshal brackets carry live race flags without poles in the street', () => {
  const mounts = root.userData.flagMounts;
  assert.equal(mounts.length, 19);
  assert.equal(mounts.filter(m => m.i * T.ds > tunnel.entry && m.i * T.ds < tunnel.exit).length, 2);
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
