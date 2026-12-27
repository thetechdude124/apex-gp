import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { AIDriver } from '../src/sim/ai.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { OnlineTrial, ghostFrames } from '../src/net/leaderboard.js';
import { rules } from '../tools/leaderboard/build.mjs';
import { createWorker, validLap } from '../tools/leaderboard/worker.js';

const hallberg = buildTrack(TRACKS.find(t => t.id === 'hallberg'));
const data = rules([hallberg]);
const grid = [{ isPlayer: true, vehicle: 'formA', compound: 'S' }];
const idle = { throttle: 0, brake: 0, steer: 0 };
const pages = 'https://thetechdude124.github.io';
const crazyGames = 'https://kerbstone-gp.game-files.crazygames.com';

// Drive a real lap with the test driver, switching back to manual for the recorder.
async function run(T, weather, vehicle, dt) {
  const race = new Race(T, { mode: 'trial', weather, grid: [{ ...grid[0], vehicle }] });
  const p = race.player;
  p.ai = new AIDriver(p, race, { skill: .97, consistency: 1 });
  let result;
  const rec = new OnlineTrial(race, 'Alex', () => {}, async (board, action, body) => {
    if (action === 'start') return { ticket: 'test' };
    result = body;
    return { improved: false };
  });
  for (let k = 0; k < 300 / dt && p.lap < 2; k++) {
    p.autopilot = true;
    race.update(dt, idle);
    p.autopilot = false;
    rec.update();
  }
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(result, T.id + ' ' + weather + ' ' + vehicle + ' missing trace');
  return result;
}

let lap;
test.before(async t => {
  t.mock.method(Math, 'random', () => .5);
  lap = await run(hallberg, 'dry', 'formA', 1 / 60);
});

test('complete dry and wet laps pass circuit, speed and sector checks at different frame rates', async t => {
  t.mock.method(Math, 'random', () => .5);
  const all = process.env.ALL_CIRCUITS ? TRACKS.map(t => buildTrack(t)) : [hallberg];
  for (const T of all) {
    const { cars, circuits } = rules([T]);
    for (const weather of ['dry', 'wet']) for (const id of (process.env.ALL_CIRCUITS ? Object.keys(cars) : ['formA', 'falke'])) {
      const time = T.id === 'hallberg' && id === 'formA' && weather === 'dry' ?
        lap : await run(T, weather, id, weather === 'dry' ? 1 / 60 : .05);
      const circuit = circuits[T.id], car = cars[id];
      assert.ok(validLap(time, circuit, car, circuit.minimum[car.classId + '/' + weather]), [T.id, id, weather, time.ms].join(' '));
    }
  }
});

test('Daytona checks the recorded height against the actual lane on the banking', async t => {
  t.mock.method(Math, 'random', () => .5);
  const T = buildTrack(TRACKS.find(t => t.id === 'daytona'));
  const { circuits: { daytona }, cars } = rules([T]);
  const time = await run(T, 'dry', 'proto1', 1 / 60);
  const check = () => validLap(time, daytona, cars.proto1, daytona.minimum['proto1/dry']);
  assert.ok(check());
  // Also drive the same lap high on the outside of the first speedway
  // turn, blending back in well before the approach to the chicane.
  for (const row of time.trace) {
    const s = row[5] / 100;
    if (s < 2450 || s > 3150) continue;
    const u = Math.min(1, (s - 2450) / 250, (3150 - s) / 250);
    const blend = u * u * (3 - 2 * u);
    const p = T.pit.pos(s, -6.4);
    for (const [k, value] of [[1, p.x], [2, p.y], [4, p.h]]) row[k] += Math.round((100 * value - row[k]) * blend);
  }
  assert.ok(check());
  const sample = time.trace.find(row => row[5] > 275000);
  sample[4] = Math.round(T.h[Math.round(2750 / T.ds)] * 100);
  assert.ok(!check());
});

test('reject implausible pace, false sectors, gaps, off-course poses, bad numbers and a partial lap', () => {
  const c = data.circuits.hallberg;
  const check = changes => validLap({ ...lap, ...changes }, c, data.cars.formA, c.minimum['formA/dry']);
  assert.equal(check({ ms: 1000, sectors: [300, 400, 300] }), false);
  const [a, b, d] = lap.sectors;
  assert.equal(check({ sectors: [a + 500, b - 500, d] }), false);
  assert.equal(check({ trace: lap.trace.slice(1) }), false);
  assert.equal(check({ trace: lap.trace.slice(0, -3) }), false);
  for (const patch of [{ 0: -1 }, { 1: NaN }, { 1: 2000000 }, { 4: 999999 }, { 5: 0 }]) {
    const trace = structuredClone(lap.trace);
    Object.assign(trace[100], patch);
    assert.equal(check({ trace }), false);
  }
});

test('invalid, offline, assisted or partial laps never upload', async () => {
  for (const cause of ['rewind','recovery','cut','pit','autopilot','offline','weather','limits','qualifying']) {
    const race = new Race(hallberg, { mode: 'trial', grid, qualifying: cause === 'qualifying',
      weather: cause === 'weather' ? 'raining' : 'dry', trackLimits: cause === 'limits' ? 'off' : 'on' });
    let uploads = 0;
    const rec = new OnlineTrial(race, 'Alex', () => {}, async (_, action) => {
      if (action === 'lap') uploads++;
      if (cause === 'offline') throw Error('offline');
      return { ticket: 'test' };
    });
    const p = race.player;
    race.time = p.lapStart = 1;
    rec.update();
    race.time = 55;
    if (cause === 'rewind') rec.cancel();
    if (cause === 'recovery') race.recover(p);
    if (cause === 'cut') p.lapValid = false;
    if (cause === 'pit') p.lapStart = null;
    if (cause === 'autopilot') p.autopilot = true;
    rec.update();
    p.autopilot = false;
    p.lapValid = true;
    p.lastLap = 90;
    p.lastLapValid = true;
    race.time = p.lapStart = 91;
    rec.update();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(uploads, 0, cause);
  }
});

// Small D1 adapter using SQLite itself for migrations, uniqueness, ordering and upserts.
function database() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../tools/leaderboard/drizzle/0000_times.sql', import.meta.url), 'utf8'));
  const prepare = query => ({ bind(...args) {
    const statement = db.prepare(query);
    return {
      run: () => statement.columns().length ? { results: statement.all(...args) } : { meta: statement.run(...args) },
      first: () => statement.get(...args),
    };
  } });
  return { db, DB: { prepare, batch: list => list.map(s => s.run()) } };
}

test('only the game origins and local development get leaderboard CORS access', async t => {
  const worker = createWorker(data), env = database();
  t.after(() => env.db.close());
  const url = 'https://example.test/v1/hallberg/formA/dry/read';
  const request = (origin, method) => {
    const headers = new Headers();
    if (origin !== undefined) headers.set('Origin', origin);
    if (method === 'OPTIONS') {
      headers.set('Access-Control-Request-Method', 'POST');
      headers.set('Access-Control-Request-Headers', 'Content-Type');
    }
    const body = method === 'POST' ? JSON.stringify({ key: 'b'.repeat(64) }) : undefined;
    return worker.fetch(new Request(url, { method, headers, body }), env);
  };
  for (const origin of [pages, crazyGames, 'http://127.0.0.1:8123', 'https://localhost:8123']) {
    const preflight = await request(origin, 'OPTIONS');
    assert.equal(preflight.status, 204, origin);
    assert.equal(preflight.headers.get('Access-Control-Allow-Methods'), 'POST');
    assert.equal(preflight.headers.get('Access-Control-Allow-Headers'), 'Content-Type');
    const read = await request(origin, 'POST');
    assert.equal(read.status, 200, origin);
    for (const response of [preflight, read]) {
      assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
      assert.equal(response.headers.get('Vary'), 'Origin');
      assert.equal(response.headers.has('Access-Control-Allow-Credentials'), false);
    }
  }
  for (const origin of [undefined, 'null', 'https://www.crazygames.com', 'https://sdk.crazygames.com',
    'https://other.game-files.crazygames.com', crazyGames + '.example.org', crazyGames + ':8443',
    crazyGames.replace('https:', 'http:'), pages + '.example.org']) {
    for (const method of ['OPTIONS', 'POST']) {
      const response = await request(origin, method);
      assert.equal(response.status, 403, origin);
      assert.equal(response.headers.has('Access-Control-Allow-Origin'), false);
    }
  }
});

test('public boards, single-use starts, rate limits, personal ranks and winning ghost', async t => {
  const env = database(), worker = createWorker(data);
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const call = async (action, key, body = {}, board = 'hallberg/formA/dry', origin = pages) => {
    const request = new Request('https://example.test/v1/' + board + '/' + action,
      { method: 'POST', headers: { Origin: origin }, body: JSON.stringify({ key, ...body }) });
    const response = await worker.fetch(request, env);
    if (response.status === 403) return 403;
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
    return response.json();
  };
  const a = 'a'.repeat(64), b = 'b'.repeat(64);
  assert.equal(await call('start', a, {}, undefined, 'https://bad.example'), 403);
  assert.equal((await call('read', a, {}, 'hallberg/unknown/wet')).error, 'board');
  assert.equal((await call('ghost', a)).error, 'empty');
  const { ticket } = await call('start', a, {}, undefined, crazyGames);
  const body = { ...lap, ticket, name: '<Alex>' };
  assert.equal((await call('lap', a, body)).error, 'start');
  now += body.ms;
  assert.equal((await call('lap', b, body)).error, 'start');
  assert.equal((await call('lap', a, body, 'hallberg/formA/wet')).error, 'start');
  assert.deepEqual(await call('lap', a, body, undefined, crazyGames), { improved: true, me: { rank: 1, ms: lap.ms } });
  assert.equal((await call('read', b)).rows[0].ms, lap.ms);
  assert.equal((await call('lap', a, body)).error, 'start');
  const submit = async (key, extra, offset) => {
    const { ticket } = await call('start', key);
    now += lap.ms + 500;
    const update = structuredClone(lap);
    update.ms += extra;
    update.sectors[2] += extra;
    update.trace[10][1] += offset;
    update.trace.at(-1)[0] += extra;
    return call('lap', key, { ...update, ticket });
  };
  assert.equal((await submit(b, 0, 0)).error, 'duplicate');
  assert.equal((await submit(a, 1, 1)).improved, false);
  assert.equal((await submit(b, 0, 2)).me.rank, 2);
  assert.equal((await submit(b, -1, 3)).me.rank, 1);
  assert.equal((await submit(a, -1, 3)).error, 'duplicate');
  const ghost = await call('ghost', a);
  assert.equal(ghost.ms, lap.ms - 1);
  assert.equal(ghostFrames(ghost)[10][1], (lap.trace[10][1] + 3) / 100);
  assert.equal(env.db.prepare('SELECT COUNT(*) n FROM times WHERE ghost IS NOT NULL').get().n, 1);
  const result = await call('read', a);
  assert.equal(result.rows[1].name, 'Alex');
  assert.equal(result.me.rank, 2);
  assert.equal(JSON.stringify(result).includes('driver'), false);
  assert.equal((await call('read', a, {}, 'hallberg/formA/wet')).rows.length, 0);
  const seed = env.db.prepare("INSERT INTO times VALUES ('hallberg/formA/dry',?,'Sam','formA','high',?,?,?,NULL)");
  for (let i = 0; i < 100; i++) seed.run('test' + i, lap.ms - 10, now, 'hash' + i);
  const ranked = await call('read', a);
  assert.equal(ranked.rows.length, 100);
  assert.equal(ranked.me.rank, 102);
  for (let i = 0; i < 5; i++) assert.ok((await call('start', a)).ticket);
  assert.equal((await call('start', a)).error, 'rate');
  env.db.close();
});
