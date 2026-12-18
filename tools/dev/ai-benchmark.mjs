// Run with node tools/dev/ai-benchmark.mjs [pace|duels|grid|risk]. Use the
// same script on both revisions. Each scenario starts from a fixed seed.
// Output is JSON Lines. Times are seconds, distances metres. For example,
// TRACK=vallmar,ardennes DIFF=110 node tools/dev/ai-benchmark.mjs duels
// Grid times measure simulation alone. Run those separately on an idle host.
import { Race } from '../../src/sim/race.js';
import { aiParams } from '../../src/sim/difficulty.js';
import { makeField, byClass } from '../../src/sim/grid.js';
import { buildTrack } from '../../src/sim/trackgen.js';
import { TRACKS } from '../../src/sim/tracks.js';

const idle = { throttle: 0, brake: 0, steer: 0 };
function seed(n) {
  Math.random = () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
}
function driver(vehicle, level, short = 'MAR') {
  // Hold talent, compound, reaction and aggression constant. Only the
  // driver's identity varies in the temperament comparisons.
  return { vehicle, short, ...aiParams(level, 5, 0, () => .5) };
}
function log(row) { console.log(JSON.stringify(row, (_, v) => typeof v === 'number' ? +v.toFixed(3) : v)); }
const sum = values => values.reduce((a, b) => a + b, 0);
const excursion = (T, e) => Math.abs(e.d) - (T.limitAt?.(e.idx, e.d) ?? T.halfWidth?.[e.idx] ?? T.width / 2);
const only = process.argv[2];
const run = name => !only || only === name;

function pace(T, diff, vehicle) {
  seed(123);
  const grid = [{ ...driver(vehicle, diff), compound: 'S' }];
  const r = new Race(T, { mode: 'trial', qualifying: true, laps: 99, rollBack: 280, rollV: 55, grid });
  const [e] = r.entries;
  let wide = -Infinity;
  for (let i = 0; i < 260 * 30 && e.lastLap == null; i++) {
    r.update(1 / 30, idle);
    wide = Math.max(wide, excursion(T, e));
  }
  log({ test: 'pace', track: T.def.id, diff, vehicle, lap: e.lastLap, clean: !!e.lastLapValid && !e.impact && !r.recoveries, wide });
}

// Reproduce a matched-speed tow with both cars already rolling on the ideal
// line. No steering, speed or position overrides after initial placement.
function duel(T, diff, vehicle, s, short) {
  seed(253 + s);
  const same = vehicle === 'formA';
  const grid = [driver(same ? vehicle : 'falke', same ? diff - 7 : diff, 'LEM'), driver(vehicle, diff, short)];
  const r = new Race(T, { mode: 'race', laps: 5, grid });
  r.time = 60; r.raceStart = 0; r.racing = true; r.state = 'racing';
  const [a, b] = r.entries;
  const j = Math.floor(s / T.ds);
  // Fixed reference independent of the AI tuning on the revision under test.
  const speed = r.profileFor(diff === 110 ? 1 : .75, diff === 110 ? .96 : .64, 1, a.body.p).I.v;
  const v = Math.min(65, speed[j] * .92, speed[j + 7] * .92);
  for (const e of [a, b]) {
    e.lap = 2;
    const i = j + (e === a ? 7 : 0);
    const yaw = Math.atan2(T.rl.alpha[i + 1] - T.rl.alpha[i - 1], 2 * T.ds);
    r.place(e, T.ds * i, T.rl.alpha[i], v, yaw);
    e.ai.startEnd = e.ai.u = e.ai.uTarget = 0;
  }
  // First longitudinal overlap and full clearance within 20s. Observe
  // up to two further seconds for contact when the cars merge again.
  let clear = null, overlap = null, alongside = 0, stuck = 0, braking = 0;
  for (let i = 1; i <= 30 * 20; i++) {
    r.update(1 / 30, idle);
    const gap = a.dist - b.dist;
    if (b.ai.dive && b.input.brake > .1) braking += 1 / 30;
    if (gap > 5 && gap < 25) stuck += 1 / 30;
    if (Math.abs(gap) < 5) { overlap ??= i / 30; alongside += 1 / 30; }
    if (gap < -7) clear ??= i / 30;
    if (clear && i / 30 >= clear + 2) break;
  }
  log({ test: 'duel', track: T.def.id, diff, vehicle, s, short, clear, overlap, alongside, stuck, braking,
    impact: Math.max(a.impact, b.impact), limits: a.limits + b.limits, recoveries: r.recoveries || 0 });
}

function gridRun(T, diff, size, mixed, seconds) {
  const gridSeed = Number(process.env.SEED ?? 23);
  seed(gridSeed);
  const grid = makeField({ vehicle: 'formA', diff, team: 0, opps: size - 1, mixed });
  grid.push(driver('formA', diff, 'DUA'));
  if (mixed) grid.sort(byClass);
  const weather = process.env.WEATHER || 'dry', damage = process.env.DAMAGE || 'off';
  const r = new Race(T, { mode: 'race', laps: 5, grid, weather, damage });
  r.start();
  while (!r.racing) r.update(1 / 30, idle);
  const start = performance.now();
  for (let i = 0; i < seconds * 30; i++) r.update(1 / 30, idle);
  const msPer60Hz = (performance.now() - start) / (60 * seconds);
  const es = r.entries;
  log({ test: 'grid', track: T.def.id, diff, size, mixed, seconds, gridSeed, weather, damage, msPer60Hz,
    changes: sum(es.map(e => e.overtakes)), touched: es.filter(e => e.impact > 0).length,
    contact: es.filter(e => e.contact).length, maxImpact: Math.max(...es.map(e => e.impact)),
    limits: sum(es.map(e => e.limits)), recoveries: r.recoveries || 0, minDistance: Math.min(...es.map(e => e.dist - e.gridS)) });
}

// Pushing a lap in clear air. Ignore the standing start. Count running wide
// separately from an official warning (e.g. gravel already costs time).
function riskRun(T, vehicle, short) {
  seed(317);
  const grid = [driver(vehicle, 110, short)];
  const r = new Race(T, { mode: 'race', laps: 6, grid, trackLimits: 'on' });
  const [e] = r.entries;
  r.start();
  let lap = 0, wide = -Infinity, limits = 0;
  for (let i = 0; !e.finishedAt && i < 30 * 1200; i++) {
    r.update(1 / 30, idle);
    if (e.lap !== lap) {
      if (lap >= 2) log({ test: 'risk', track: T.def.id, vehicle, short, lap, time: e.lastLap, wide,
        limits: e.limits - limits, impact: e.impact, recoveries: r.recoveries || 0 });
      lap = e.lap; limits = e.limits; wide = -Infinity;
    }
    wide = Math.max(wide, excursion(T, e));
  }
}

for (const def of TRACKS) {
  if (process.env.TRACK && !process.env.TRACK.split(',').includes(def.id)) continue;
  const T = buildTrack(def);
  if (run('risk') && ['vallmar', 'ardennes', 'dunes', 'valles'].includes(def.id)) {
    for (const vehicle of ['formA', 'proto1', 'falke']) {
      for (const short of ['VAR', 'MAR', 'ARA']) riskRun(T, vehicle, short);
    }
  }
  for (const diff of process.env.DIFF ? [Number(process.env.DIFF)] : [50, 110]) {
    if (run('pace')) for (const car of ['formA', 'formB', 'proto1', 'proto2', 'falke']) pace(T, diff, car);
    if (run('duels') && ['vallmar', 'ardennes', 'dunes', 'styria'].includes(def.id)) {
      for (const s of [50, 360, 1200, 2010, 2890, 3800]) {
        for (const car of ['proto1', 'proto2', 'formA']) duel(T, diff, car, s, 'MAR');
        for (const short of ['VAR', 'ARA']) duel(T, diff, 'formA', s, short);
      }
    }
    if (run('grid') && (process.env.TRACK || def.id === 'vallmar')) {
      for (const size of process.env.SIZE ? [Number(process.env.SIZE)] : [20, 30, 40]) {
        gridRun(T, diff, size, size !== 20, Number(process.env.DURATION ?? 60));
      }
    }
  }
}
