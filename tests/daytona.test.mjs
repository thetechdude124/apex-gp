import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { pitProjection, boxError } from '../src/sim/pit.js';
import { TRACKS } from '../src/sim/tracks.js';

const T = buildTrack(TRACKS.find(t => t.id === 'daytona')), P = T.pit;
const at = s => Math.round(s / T.ds);
const near = (a, b, eps = .001) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('Daytona follows the sports car infield and all four changes of direction at Le Mans', () => {
  near(T.length, 5729, .1);
  const apex = [460, 680, 945, 1440, 1755, 2140, 2730, 3820, 3880, 3950, 4010, 4700];
  assert.deepEqual(apex.map(s => Math.sign(T.kappa[at(s)])), [1, 1, -1, 1, -1, 1, 1, 1, -1, -1, 1, 1]);
  assert.deepEqual(T.sectors, [0, at(1120), at(3260)]);
  assert.deepEqual(T.drs, [{ detect: at(3010), start: at(3240), end: at(3650) }]);
  for (const [s, bank] of [[0, 18], [945, 0], [2730, 31], [3500, 2], [3950, 0], [4700, 31]]) {
    const i = at(s);
    near(T.camber[i] * 180 / Math.PI, -bank);
    near(T.h[i] + T.bankHeight(i, T.halfWidth[i] + 2), 0);
  }
  for (let i = 0; i < T.N; i++) {
    const j = (i + 1) % T.N;
    assert.ok(Math.abs(T.camber[i] - T.camber[j]) < .009);
    assert.ok(T.wallL[i] > T.halfWidth[i] && T.wallR[i] > T.halfWidth[i]);
    assert.ok(Math.abs(T.rl.alpha[i]) < T.halfWidth[i]);
  }
});

test('the road-course collision boundary meets the continuous oval wall at both forks', () => {
  const O = T.oval;
  for (const [from, to, delta] of [[280, 370, 0], [2281, 2340, 1692]]) {
    for (let i = at(from); i <= at(to); i++) {
      const s = i * T.ds, wall = P.pos(s, -T.wallR[i]);
      let error = Infinity;
      for (let r = s - delta - 20; r < s - delta + 20; r += .25) {
        const p = O.pit.pos(r, -9.35);
        error = Math.min(error, Math.hypot(wall.x - p.x, wall.y - p.y, wall.h - p.h));
      }
      assert.ok(error < .25, `gap of ${error} m at ${s} m`);
    }
  }
});

test('the ten service boxes share a level, straight lane inside the curved tri-oval', () => {
  assert.equal(P.boxes.length, 10);
  near(P.speed * 3.6, 60);
  let x = Infinity;
  for (const box of P.boxes) {
    const pad = P.lanePos(box, P.boxAt(box) - P.lat(box));
    near(pad.y, -78.5);
    near(pad.h, 0);
    assert.ok(x - pad.x > 30);
    x = pad.x;
    const q = pitProjection(P, { X: pad.x, Y: pad.y }, box - 1);
    near(q.r, box);
    near(q.lat, P.boxAt(box));
    near(Math.cos(q.psi), -1);
    near(boxError(P, { ...q, box }), 0);
  }
  const line = P.exitLine();
  for (let r = P.nose0; r <= P.nose1; r++) {
    const p = P.lanePos(r), next = P.lanePos(r + 1), i = p.i;
    assert.ok(Math.hypot(next.x - p.x, next.y - p.y) < 1.2);
    near(p.h, 0);
    assert.ok(P.trackFaceAt(r) > T.halfWidth[i] + 1);
    assert.ok(P.lat(r) > P.dividerAt(r) + P.wallHalf + 3);
    assert.ok(T.wallL[i] > P.lat(r) + 3);
    if (r > P.lim1) near(line.alpha[i], P.lat(i * T.ds));
  }
});

test('the apron, infield and chicane use their own tyre surfaces and limit rules', () => {
  const race = new Race(T, { mode: 'trial', grid: [{ isPlayer: true }] });
  const S = race.surf;
  assert.equal(race.surfaceAt(0, 12), S.runoff);
  assert.equal(race.surfaceAt(0, 35), S.grass);
  assert.equal(race.surfaceAt(0, P.lat(0)), S.runoff);
  assert.equal(race.surfaceAt(at(940), -7.4), S.kerb);
  assert.equal(race.surfaceAt(at(940), -11), S.grass);
  assert.equal(race.surfaceAt(at(3880), -7), S.kerbHigh);
  assert.ok(T.contactHeight(T, at(3880), 0, -7) > .06);
  assert.equal(T.contactHeight(T, at(3880), 0, -4), 0);
  assert.ok(P.apronZone[at(T.length - 310)]);
  assert.ok(!P.apronZone[at(470)] && !P.apronZone[at(680)]);
});
