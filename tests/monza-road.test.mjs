import test from 'node:test';
import assert from 'node:assert/strict';
import { registerThree } from './three-loader.mjs';
import { mockDocument } from './canvas-mock.mjs';
import { monza } from '../src/sim/track_monza.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { Race } from '../src/sim/race.js';

registerThree();
const { Group, Mesh, MeshStandardMaterial, Texture, Raycaster } = await import('three');
const { ribbon } = await import('../src/render/ribbons.js');
const { buildMonzaRoad } = await import('../src/render/monza/road.js');
const T = buildTrack(monza);
const at = m => Math.round(m / T.ds);

test('Monza has continuous verges and keeps the full casting on pavement at both ends', () => {
  for (const side of [-1, 1]) {
    const { wall, paved, gravel, kerb, shiftX, shiftY } = T.edges[side];
    const point = i => [T.x[i] + side * wall[i] * T.nx[i] + shiftX[i],
      T.y[i] + side * wall[i] * T.ny[i] + shiftY[i]];
    for (let i = 0; i < T.N; i++) {
      const j = (i + 1) % T.N, [x, y] = point(i), [u, v] = point(j);
      assert.ok((u - x) * T.tx[i] + (v - y) * T.ty[i] > 0, 'reversed wall at ' + i * T.ds);
      assert.ok(T.halfWidth[i] < paved[i] && paved[i] <= gravel[i] && gravel[i] <= wall[i]);
      if (!kerb[i]) continue;
      const width = T.kerbProfiles[kerb[i]].section.at(-1)[0];
      assert.ok(paved[i] >= T.halfWidth[i] + width && paved[j] >= T.halfWidth[j] + width);
    }
  }
});

test('wet and dry wheels find the kerbs and the grass, tarmac and gravel beyond them', () => {
  for (const S of [SURF, SURF_WET]) {
    const sample = (s, offset) => T.surfaceAt(T, S, at(s), Math.sign(offset) * T.halfWidth[at(s)] + offset, 0);
    assert.equal(sample(550, .5), S.kerbFlat);
    assert.equal(sample(622, -1.6), S.sausage);
    assert.equal(sample(660, 1.6), S.sausage);
    assert.equal(sample(720, -1.8), S.kerbExit);
    assert.equal(sample(1260, -2), S.grass);
    assert.equal(sample(1834, 1.6), S.sausage);
    assert.equal(sample(1872, -1.6), S.sausage);
    assert.equal(sample(2240, -.7), S.kerb);
    assert.equal(sample(3643, 1.2), S.kerbHigh);
    assert.equal(sample(4870, 10), S.runoff);
    for (const [s, side] of [[710, -1], [1930, 1], [2250, 1], [2580, 1], [3662, -1], [4880, 1]]) {
      const i = at(s), a = T.edges[side].paved, d = (a[i] + a[i + 1]) / 2;
      assert.equal(T.surfaceAt(T, S, i, side * (d - .01), .5), S.runoff);
      assert.equal(T.surfaceAt(T, S, i, side * (d + .01), .5), S.gravel);
    }
  }
});

test('the yellow anti-cuts push back on a climbing wheel and release it over the crown', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle: 'formA' }] });
  const e = race.player;
  e.frac = .5;
  for (const [s, side] of [[622, -1], [660, 1], [1834, 1], [1872, -1]]) {
    const i = at(s), w = (T.halfWidth[i] + T.halfWidth[i + 1]) / 2;
    const axle = x => race.axleSurface(e, 'bF', i, side * (w + x - .8));
    const uphill = axle(1.45);
    assert.ok(uphill.kerbSlope * side > .1 && uphill.roll * side > 0);
    assert.equal(axle(2.05).kerbSlope, 0);
  }
});

test('Monza renders the same kerb ridges and escape road heights the wheels encounter', t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  const road = ribbon(T, { d0: i => -T.halfWidth[i], d1: i => T.halfWidth[i] });
  const root = new Group(), track = new Mesh(road, new MeshStandardMaterial());
  const mats = buildMonzaRoad(root, T, { map: new Texture(), normal: new Texture() }, track,
    { grass: [76, 103, 45], dry: [148, 144, 92] });
  const ray = new Raycaster();
  ray.ray.direction.set(0, -1, 0);
  function height(x, y, material) {
    ray.ray.origin.set(x, 30, -y);
    const hits = ray.intersectObjects(root.children.filter(m => m.material === material));
    assert.ok(hits.length, 'missing geometry at ' + [x, y]);
    return hits[0].point.y;
  }
  for (const [s, side] of [[622, -1], [660, 1], [1834, 1], [1872, -1]]) {
    const i = at(s), d = side * (T.halfWidth[i] + 1.69);
    const world = T.pit.pos(i * T.ds, d);
    const ridge = T.contactHeight(T, i, 0, d);
    assert.ok(Math.abs(ridge - .159) < .00001);
    assert.ok(Math.abs(height(world.x, world.y, mats.sausage) - world.h - d * Math.sin(T.camber[i]) - ridge) < .001);
  }
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true, team: 'Apex', vehicle: 'formA' }] });
  const e = race.player;
  for (const [s, side] of [[626, 1], [658, 1], [693, 1], [1854, -1], [1880, -1], [1912, -1]]) {
    const i = at(s), fan = T.edges[side].fan;
    const a = fan[i][1], b = fan[i][2], c = fan[i + 1][1];
    e.body.X = (a.x + b.x + c.x) / 3;
    e.body.Y = (a.y + b.y + c.y) / 3;
    e.idx = i;
    race.updateTrackPos(e);
    assert.equal(race.surfaceAt(e.idx, e.d, e.frac), SURF.runoff);
    assert.ok(Math.abs(height(e.body.X, e.body.Y, mats.run) + .002 - e.h) < .001, 'escape at ' + s);
  }
});
