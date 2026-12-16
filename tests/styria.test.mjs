import test from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { deterrent, kerbVertex, ridgeOffset } from '../src/sim/styria_surface.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { Race } from '../src/sim/race.js';
import { AIDriver } from '../src/sim/ai.js';
import { VEHICLES } from '../src/sim/vehicles.js';

const T = buildTrack(TRACKS.find(t => t.id === 'styria'));
const at = metres => Math.round(metres / T.ds);
const close = (actual, expected, tol = 1e-5) =>
  assert.ok(Math.abs(actual - expected) < tol, `expected ${expected}, got ${actual}`);

test('Styria road, shoulder and collision strips remain ordered through the entire lap', () => {
  for (const side of [1, -1]) {
    const { paved, strip, apron, gravel, wall, distance } = T.edges[side];
    assert.equal(wall, side > 0 ? T.wallL : T.wallR);
    for (let i = 0; i < T.N; i++) {
      const w = T.halfWidth[i], j = (i + 1) % T.N;
      assert.ok(w >= 6 && w <= 6.5 && w - Math.abs(T.rl.alpha[i]) >= 1.6);
      assert.ok(w < paved[i] && paved[i] <= strip[i] && strip[i] <= apron[i]);
      assert.ok(apron[i] <= gravel[i] && gravel[i] - wall[i] < 1e-5);
      if (j) assert.ok(distance[j] > distance[i]);
      const dx = T.x[j] - T.x[i] + side * (wall[j] * T.nx[j] - wall[i] * T.nx[i]);
      const dy = T.y[j] - T.y[i] + side * (wall[j] * T.ny[j] - wall[i] * T.ny[i]);
      assert.ok(dx * T.tx[i] + dy * T.ty[i] > 0, `wall folds at ${i * T.ds} m`);
    }
  }
  assert.ok(T.camber[at(2084)] > 0.04 && T.camber[at(2610)] < -0.04);
  close(Math.max(...T.grade), 0.12, 0.002);
  close(Math.min(...T.grade), -0.093, 0.002);
  // The pit path joins the banked road without a step at either end.
  for (const s of [T.pit.e0, T.pit.e1]) {
    const a = T.pit.lanePos(s), b = T.pit.pos(s, -T.pit.lat(s));
    close(a.x, b.x, 0.001); close(a.y, b.y, 0.001); close(a.h, b.h, 0.01);
  }
  for (const [s, lat, gap] of [[3760, 4.5, 1], [4020, -5.2, 0]]) {
    const i = at(s), p = T.pit.pos(i * T.ds, -T.wallR[i]);
    let nearest = Infinity;
    for (let k = 0; k <= 4000; k++) {
      const q = T.pit.bypass.sample(k / 4000, lat);
      nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.y - q.y));
    }
    assert.equal(T.pit.entryGap[i], gap, `fence opening at ${s} m`);
    assert.ok(nearest < 0.05, `divider offset at ${s} m`);
  }
});

test('the Styria meadow is open only on the inside of Turns 6 and 7', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true }] });
  const e = race.player;
  function correction(s, side) {
    const i = at(s);
    race.place(e, i * T.ds, side * T.edges[side].wall[i]);
    const { X, Y } = e.body;
    race.walls(e, e.pr, 0);
    return Math.hypot(e.body.X - X, e.body.Y - Y);
  }
  for (const s of [2430, 2552, 2584, 2740, 2900, 2992]) {
    assert.equal(correction(s, 1), 0, 'infield at ' + s);
    assert.ok(correction(s, -1) > .9, 'outside barrier at ' + s);
  }
  for (const s of [2396, 3000]) assert.ok(correction(s, 1) > .9, 'gravel bed at ' + s);
});

test('the full pit-entry road clears both ends of the main circuit fence', () => {
  const { entryGap, bypass: bp, pos } = T.pit;
  const lane = Array.from({ length: bp.M * 4 + 1 }, (_, n) => bp.sample(n / (bp.M * 4)));
  for (let i = at(3700); i < at(4070); i++) {
    if (entryGap[i]) continue;
    const a = pos(i * T.ds, -T.wallR[i]), b = pos((i + 1) * T.ds, -T.wallR[i + 1]);
    const dx = b.x - a.x, dy = b.y - a.y;
    for (const p of lane) {
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
      const clearance = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
      assert.ok(clearance > bp.halfW + 0.6, `fence in entry at ${i * T.ds} m`);
    }
  }
  assert.equal(entryGap[at(3760)], 1);
  assert.equal(entryGap[at(3800)], 0);
  assert.equal(entryGap[at(3980)], 0);
});

test('the pit wall separates both routes as the bypass meets the apron', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true }] });
  const e = race.player, P = T.pit;
  for (let r = P.e1; r <= P.nose0; r++) {
    const centre = P.entryWall.offset(r);
    for (const side of [-1, 1]) {
      race.place(e, r, -centre + side * 0.1);
      race.walls(e, e.pr, 0);
      close(e.d, -centre + side * 1.28, 0.01);
    }
    race.place(e, r, -P.laneD);
    race.walls(e, e.pr, 0);
    close(e.d, -P.laneD, 0.01);
  }
});

test('both pit-entry stripes leave the track edge smoothly and meet the bypass after Turn 9', () => {
  const P = T.pit, { join, inner, outer } = P.entryGuide;
  assert.ok(T.length + outer.start <= 3710 && inner.start - outer.start >= 20);
  for (const [g, side] of [[outer, 1], [inner, -1]]) {
    const { start, end, line } = g;
    close(line(start), T.halfWidth[at(T.length + start)] - 0.1, 0.01);
    assert.ok(Math.abs(line(start + 1) - line(start)) < 0.01);
    const a = P.pos(end, -line(end)), b = P.bypass.sample(join / P.bypass.M, side * 3.45);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.h - b.h) < 0.01);
    const prev = P.pos(end - 1, -line(end - 1));
    assert.ok(Math.abs((a.x - prev.x) * b.nx + (a.y - prev.y) * b.ny) < 0.02);
    for (let r = start; r < end; r++) {
      assert.ok(line(r) < T.edges[-1].paved[at(T.length + r)]);
      assert.ok(line(r) <= line(r + 1));
    }
  }
  assert.ok(P.entryNose >= at(3800) && T.wallR[P.entryNose] > 16);
  for (let i = P.entryNose; i < at(3850); i++) {
    assert.ok(Math.abs(T.wallR[i + 1] - T.wallR[i]) < 0.13);
  }
});

test('pit assist picks up from the car at the fork and cannot pull a missed entry across the island', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true }] });
  const e = race.player, P = T.pit;
  const nose = P.pos(P.entryNose * T.ds, -T.wallR[P.entryNose]);
  for (const [s, d] of [[3710, 5.2], [3734, 6.7], [3744, 7.8], [3750, 8]]) {
    race.place(e, s, -d, 38);
    const { X, Y, psi } = e.body;
    race.enterPit(e, P.rel(s), d);
    assert.ok(e.pit);
    race.pitStep(e, 1 / 240);
    close(Math.hypot(e.body.X - X, e.body.Y - Y), 38 / 240, 0.01);
    assert.ok(Math.abs(e.body.psi - psi) < 0.06);
    for (let tick = 0; tick < 400 && e.pit.r < P.entryEnd + 30; tick++) {
      race.pitStep(e, 1 / 60);
      assert.ok(Math.hypot(e.body.X - nose.x, e.body.Y - nose.y) > 5);
    }
    assert.ok(e.pit.r >= P.entryEnd + 30);
    e.pit = null;
  }
  race.place(e, 3794, -10.5, 38);
  race.enterPit(e, P.rel(3794), 10.5);
  assert.equal(e.pit, null);
});

test('the Turn 1 merge follows the paved shoulder and both stripes meet the narrowing circuit', () => {
  const P = T.pit, { inner, outer, innerEnd, outerEnd } = P.exitRail;
  assert.ok(innerEnd < P.x1 && P.x1 < outerEnd);
  for (const [line, end] of [[inner, innerEnd], [outer, outerEnd]]) {
    close(line(end), T.halfWidth[at(end)] - 0.1, 0.001);
    assert.ok(Math.abs(line(end) - line(end - 1)) < 0.015);
  }
  for (let i = at(P.x0); i < at(outerEnd); i++) {
    const s = i * T.ds;
    assert.ok(outer(s) > inner(s));
    close(T.edges[-1].paved[i] - outer(s), 1.9, 0.01);
    if (s < innerEnd) assert.ok(inner(s) < P.lat(s) && P.lat(s) < outer(s));
  }
});

test('an AI drive-through stays behind the divider past Turn 1 before merging', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true }] });
  const e = race.player, P = T.pit;
  for (let i = at(P.nose1); i < at(370); i++) {
    assert.ok(P.wall[i] && P.wallD - T.halfWidth[i] >= 4.4);
    assert.ok(P.lat(i * T.ds) - P.wallD >= 3.4 && T.wallR[i] - P.lat(i * T.ds) > 4);
  }
  assert.equal(P.wall[at(P.x0)], 0);
  e.autopilot = true;
  race.place(e, P.e0, -P.edgeD, 35);
  e.driveThroughDue = 1;
  race.enterPit(e, P.e0, P.edgeD);
  let passedApex = false;
  for (let step = 0; e.pit && step < 3600; step++) {
    const { r, lat } = e.pit;
    if (r > 322 && r < 370) {
      passedApex = true;
      assert.ok(lat > P.wallD + 3 && lat < T.wallR[at(r)] - 3);
    }
    race.pitStep(e, 1 / 60);
  }
  assert.ok(passedApex);
  assert.equal(e.pit, null);
  assert.equal(e.driveThroughDue, 0);
  assert.ok(e.idx >= at(P.x1) - 1 && e.idx <= at(P.x1) + 1);
});

test('Turn 4 has a continuous exit kerb and gravel across the former drainage gap', () => {
  const e = T.edges[1];
  for (let i = at(2238); i <= at(2262); i++) {
    assert.ok(e.rows[i] && e.taper[i] === 1);
    assert.equal(T.surfaceAt(T, SURF, i, T.halfWidth[i] + 1.7), SURF.kerbExit);
    assert.equal(T.surfaceAt(T, SURF, i, T.halfWidth[i] + 1.9), SURF.gravel);
  }
});

test('Styria 2024 limits, gravel beds and painted aprons have distinct dry and wet grip', () => {
  for (const weather of ['dry', 'wet']) {
    const race = new Race(T, { mode: 'trial', weather, grid: [{ isPlayer: true }] });
    const S = weather === 'wet' ? SURF_WET : SURF;
    for (const [s, side, width] of [[2160, 1, 1.8], [2710, -1, 1.8], [3750, 1, 1.5], [3940, 1, 1.5]]) {
      const i = at(s), w = (T.halfWidth[i] + T.halfWidth[i + 1]) / 2;
      const tyre = x => race.surfaceAt(i, side * (w + x), 0.5);
      assert.equal(tyre(-0.01), S.track);
      assert.equal(tyre(width - 0.01), S.kerbExit);
      assert.equal(tyre(width + 0.01), S.gravel);
      assert.equal(tyre(3.99), S.gravel);
      assert.equal(tyre(4.01), width === 1.5 ? S.runoff : S.gravel);
    }
    assert.equal(race.surfaceAt(at(3750), 32), S.gravel);
    assert.equal(race.surfaceAt(at(3940), 32), S.runoff);
    assert.equal(race.surfaceAt(at(540), 10), S.grass);
    assert.equal(race.surfaceAt(at(1338), T.halfWidth[at(1338)] + 1.9), S.sausage);
    for (const s of [322, 1268]) {
      const i = at(s);
      assert.equal(race.surfaceAt(i, -T.halfWidth[i] - 1.9), S.sausage);
      assert.equal(race.surfaceAt(i, -T.halfWidth[i] - 2.8), S.grass);
    }
    assert.equal(race.surfaceAt(at(322), -T.pit.exitLaneD), S.runoff);
  }
});

// Invert the interpolated normal at a mesh point. In a hairpin the
// midpoint of the rendered diagonal isn't the midpoint in road coordinates.
function checkContact(i, point) {
  let lo = 0, hi = 1;
  for (let n = 0; n < 32; n++) {
    const f = (lo + hi) / 2, blend = arr => (1 - f) * arr[i] + f * arr[i + 1];
    const dx = point.x - blend(T.x), dy = point.y - blend(T.y);
    if (dx * blend(T.tx) + dy * blend(T.ty) > 0) lo = f;
    else hi = f;
  }
  const f = (lo + hi) / 2, blend = arr => (1 - f) * arr[i] + f * arr[i + 1];
  const nx = blend(T.nx), ny = blend(T.ny);
  const d = ((point.x - blend(T.x)) * nx + (point.y - blend(T.y)) * ny) / (nx * nx + ny * ny);
  close(T.pit.pos((i + f) * T.ds, d).h + T.contactHeight(T, i, f, d), point.h);
}

test('Styria yellow kerbs roll down and narrow at the ends, with contact at the panel joints', () => {
  for (const [side, start, apex] of [[-1, 314, 322], [-1, 1258, 1268], [1, 336, 374], [1, 1284, 1338]]) {
    const e = T.edges[side], i = at(start), rows = e.ridges[i];
    const crown = deterrent.findIndex(([x]) => x === 1.9);
    assert.ok(rows[0].span < 0.1 && rows[0].heights[crown] === 0);
    assert.equal(T.surfaceAt(T, SURF, i, side * (T.halfWidth[i] + 1.64)), SURF.runoff);
    assert.ok(T.contactHeight(T, at(apex), 0, side * (T.halfWidth[at(apex)] + 1.9)) > 0.12);
    let end = i, joints = 0;
    while (e.ridges[end]) {
      for (const row of e.ridges[end]) {
        if (row.m > 1 && Math.abs(row.m / row.pitch - Math.round(row.m / row.pitch)) < 1e-6
          && row.heights[crown] > 0) {
          joints++;
          assert.ok(row.heights[crown] < 0.125);
        }
        const x = ridgeOffset(row, deterrent[crown][0]);
        const w = T.halfWidth[end] * (1 - row.f) + T.halfWidth[end + 1] * row.f;
        if (row.heights[crown] > 0) close(T.contactHeight(T, end, row.f, side * (w + x)), row.heights[crown], 0.0005);
      }
      end++;
    }
    assert.ok(joints >= 3);
    const tail = e.ridges[end - 1].at(-1);
    assert.ok(tail.span < 0.1 && tail.heights[crown] === 0);
  }
});

test('Styria tyres follow both triangle diagonals, the yellow crown and recessed gravel', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true }] });
  for (const [s, side] of [[1268, -1], [2590, 1]]) {
    const i = at(s), rows = T.edges[side].rows[i];
    close(Math.max(...rows.map(r => r.heights[3])), 0.098);
    close(Math.min(...rows.map(r => r.heights[3])), 0.071);
    const vertex = (row, col) =>
      kerbVertex(T, i, side, col === 2 ? 0.62 : 1.23, row.f, row.heights[col]);
    for (const row of rows) checkContact(i, vertex(row, 3));
    const a = vertex(rows[1], side > 0 ? 3 : 2), b = vertex(rows[2], side > 0 ? 2 : 3);
    checkContact(i, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, h: (a.h + b.h) / 2 });
    race.player.frac = 0.5;
    const axle = race.axleSurface(race.player, 'bF', i, side * (T.halfWidth[i] + 0.4));
    assert.ok(axle.kerb && axle.roll * side > 0 && axle.h > 0.03);
  }
  const exit = at(374), gravel = at(3750);
  close(T.contactHeight(T, exit, 0, T.halfWidth[exit] + 1.9), 0.13);
  assert.ok(T.contactHeight(T, gravel, 0, T.halfWidth[gravel] + 2.75) < -0.03);
});

test('every Styria class completes two timed laps in both dry and wet conditions', () => {
  const random = Math.random;
  let seed = 433;
  Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  try {
    for (const vehicle of Object.keys(VEHICLES)) for (const weather of ['dry', 'wet']) {
      const race = new Race(T, { mode: 'race', laps: 2, damage: 'off', pits: 'off', weather,
        grid: [{ name: 'Test', isPlayer: true, team: 'Apex', vehicle }] });
      const p = race.player, label = `${vehicle} ${weather}`;
      p.ai = new AIDriver(p, race, { skill: 0.99, aggression: 0.6, consistency: 1 });
      p.autopilot = true;
      race.start();
      let clearance = Infinity;
      for (let tick = 0; tick < 18000 && p.finishedAt == null; tick++) {
        race.update(1 / 60, { throttle: 0, brake: 0, steer: 0 });
        const wall = p.d > 0 ? T.wallL : T.wallR;
        clearance = Math.min(clearance, wall[p.idx] - Math.abs(p.d));
      }
      assert.ok(p.finishedAt != null && !p.dnf && p.lap === 3 && p.bestLap > 0, label);
      assert.ok(p.lastSectors.length === 3 && p.lastSectors.every(t => t > 0), label);
      assert.ok(clearance > 1.5, label);
    }
  } finally {
    Math.random = random;
  }
});
