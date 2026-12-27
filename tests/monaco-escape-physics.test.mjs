import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, SUBSTEP } from '../src/sim/race.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { monaco } from '../src/sim/track_monaco.js';

const T = buildTrack(monaco);
const straight = { steer: 0, throttle: .35, brake: 0 };

function panel(a, b, side) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, nx: -side * dy / len, ny: side * dx / len };
}

function running(mode = 'race') {
  const race = new Race(T, { mode, damage: 'on', grid: [{ isPlayer: true, vehicle: 'formA' }] });
  race.time = 60; race.raceStart = 0; race.racing = true; race.state = 'racing';
  const e = race.player;
  e.launchPending = false;
  e.lap = 2;
  return { race, e, b: e.body };
}

test('missing a corner carries the car into the escape road until its nose reaches a real cushion', () => {
  // Approach point, aim point and minimum excursion from the racing surface.
  for (const [turn, x, y, tx, ty, depth] of [
    [1, 115, 764, 98, 811, 40],
    [5, 710, 1237, 717.5, 1289, 45],
    [8, 818, 1236, 848, 1238, 11],
    [15, 196, 457, 195, 414, 17],
  ]) {
    const { race, e, b } = running();
    const bay = T.escapes.find(a => a.turn === turn);
    e.idx = bay.start;
    b.setPose(x, y, Math.atan2(ty - y, tx - x), 44);
    race.updateTrackPos(e);
    if (turn === 1) e.exitLane = true; // a car still being guided out of the pits
    for (let i = 0; i < 2 / SUBSTEP && !e.impact; i++) {
      const s = e.s, h = e.h;
      race.substep(SUBSTEP, straight);
      assert.ok(Math.abs(e.s - s) < 1 && Math.abs(e.h - h) < .035, 'T' + turn + ' projection');
    }
    const label = 'T' + turn;
    assert.ok(e.d * bay.side > depth && e.impact > 20 && e.dmg > 0, label);
    assert.ok(!e.lapValid && !e.pit && !race.recoveries, label);
    const noseX = b.X + 2.2 * Math.cos(b.psi), noseY = b.Y + 2.2 * Math.sin(b.psi);
    // The rounded nose must touch the visible wall, not the mouth of the bay.
    assert.ok(bay.points.some((a, i) => {
      if (!a.pad) return false;
      const p = bay.points[i + 1], dx = p.x - a.x, dy = p.y - a.y;
      const u = ((noseX - a.x) * dx + (noseY - a.y) * dy) / (dx * dx + dy * dy);
      return u >= 0 && u <= 1 && Math.abs(Math.hypot(noseX - a.x - dx * u, noseY - a.y - dy * u) - 1) < 1e-5;
    }), label);
  }
});

test('a nose pushed through a barrier is returned to the paved side without a second impact', () => {
  const { race, e, b } = running();
  const bay = T.escapes.find(a => a.turn === 5);
  const i = bay.points.findIndex(p => p.pad && p.x > 716 && p.x < 720 && p.y > 1288);
  const { x, y, nx, ny } = panel(bay.points[i], bay.points[i + 1], bay.side);
  b.setPose(x - 1.8 * nx, y - 1.8 * ny, Math.atan2(ny, nx), 0);
  b.vx = -2;
  e.idx = bay.start;
  const pr = race.updateTrackPos(e);
  race.walls(e, pr, b.psi - Math.atan2(pr.ty, pr.tx));
  assert.ok(Math.abs((x - b.X) * nx + (y - b.Y) * ny - 3.2) < 1e-6);
  assert.equal(e.impact, 0);
  assert.ok(Math.abs(b.vx + 2) < 1e-6);
});

test('straight runs past Nouvelle Chicane and Piscine rejoin smoothly but invalidate the timed lap', () => {
  for (const [turn, x, y, dx, dy, rejoin, depth] of [
    [10, 450, 804, -87, -18, 2180, 18],
    [15, 196, 457, -12, -58, 2755, 13],
  ]) {
    const { race, e, b } = running('trial');
    const bay = T.escapes.find(a => a.turn === turn);
    e.idx = bay.start;
    b.setPose(x, y, Math.atan2(dy, dx), 50);
    race.updateTrackPos(e);
    let deepest = 0;
    for (let i = 0; i < 3 / SUBSTEP && e.s < rejoin; i++) {
      const s = e.s, h = e.h;
      race.substep(SUBSTEP, straight);
      deepest = Math.max(deepest, e.d * bay.side);
      assert.ok(Math.abs(e.s - s) < 1 && Math.abs(e.h - h) < .02, 'jump at ' + s);
    }
    assert.ok(deepest > depth && e.s >= rejoin && Math.abs(e.d) < T.halfWidth[e.idx], 'T' + turn);
    assert.equal(e.impact, 0);
    assert.equal(e.lapValid, false);
  }
});

test('escape-road height and slopes follow the same paving triangles from either direction', () => {
  const { race, e, b } = running();
  for (const bay of T.escapes) {
    for (const tri of bay.triangles) {
      const [p, q, r] = tri.map(i => bay.vertices[i]);
      const mid = k => (p[k] + q[k] + r[k]) / 3;
      b.setPose(mid('x'), mid('y'), 0, 0);
      for (const hint of [bay.start, bay.end]) {
        e.idx = hint;
        race.updateTrackPos(e);
        const label = 'T' + bay.turn + ' face ' + tri;
        assert.ok(Math.abs(e.h - mid('h')) < 1e-6, label);
        const gx = e.grade * T.tx[e.idx] + Math.tan(e.camber) * T.nx[e.idx];
        const gy = e.grade * T.ty[e.idx] + Math.tan(e.camber) * T.ny[e.idx];
        for (const v of [p, q, r]) {
          const h = e.h + (v.x - b.X) * gx + (v.y - b.Y) * gy;
          assert.ok(Math.abs(h - v.h) < 1e-6, label);
        }
      }
    }
  }
});

test('the Armco adjoining each opening takes a normal impact and leaves no gap', () => {
  for (const { start, end, side, turn } of T.escapes) {
    const at = i => {
      const d = side * T.edges[side].wall[i];
      return { x: T.x[i] + d * T.nx[i], y: T.y[i] + d * T.ny[i] };
    };
    for (const i of [start - 2, end + 1]) {
      const { race, e, b } = running();
      const { x, y, nx, ny } = panel(at(i), at(i + 1), side);
      e.idx = i;
      b.setPose(x - 3 * nx, y - 3 * ny, Math.atan2(ny, nx), 18);
      const pr = race.updateTrackPos(e);
      race.walls(e, pr, b.psi - Math.atan2(pr.ty, pr.tx));
      const label = 'T' + turn + ' panel ' + i;
      assert.ok(Math.abs((x - b.X) * nx + (y - b.Y) * ny - 3.2) < 1e-6, label);
      assert.ok(e.impact > 17.9 && e.dmg > 0 && b.vx < 0, label);
    }
  }
});
