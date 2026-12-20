import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAMPIONSHIPS, POINTS, RIVALS, championship, cleanCareer, newSeason, unlocked, standings, scoreRound, careerSettings } from '../src/sim/career.js';
import { makeField } from '../src/sim/grid.js';
import { TRACKS } from '../src/sim/tracks.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { TIMES_OF_DAY, WEATHER } from '../src/sim/conditions.js';
import { NIGHTMARE } from '../src/sim/difficulty.js';

const base = { team: 3, grid: 'quali', tyres: 'M', pits: 'required', laps: 9, diff: 30, vehicle: 'formA', mixed: true, track: 'vallmar' };
const field = (c, season) => makeField(careerSettings(base, c, season));
const order = (c, season, place) => {
  const cars = field(c, season).map((e) => ({ short: e.short }));
  cars.splice(place - 1, 0, { short: 'YOU', isPlayer: true });
  return cars;
};

test('every championship uses real circuits, cars and conditions, and gets harder', () => {
  for (const c of CHAMPIONSHIPS) {
    assert.ok(VEHICLES[c.vehicle], c.vehicle);
    for (const [track, time, weather] of c.rounds) {
      assert.ok(TRACKS.some((t) => t.id === track), track);
      assert.ok(TIMES_OF_DAY.includes(time) && WEATHER.includes(weather), `${c.id} ${time} ${weather}`);
    }
  }
  const levels = CHAMPIONSHIPS.map((c) => c.diff);
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
  assert.equal(levels.at(-1), NIGHTMARE);
});

test('a round is a single-class Grand Prix in the championship car with the season team', () => {
  const c = championship('gt'), s = careerSettings(base, c, { ...newSeason(6), round: 2 });
  assert.deepEqual([s.mode, s.track, s.vehicle, s.team, s.mixed, s.opps, s.diff, s.laps], ['race', 'dunes', 'falke', 6, false, RIVALS, 55, 4]);
  assert.equal(s.pits, 'off');
  assert.equal(careerSettings(base, championship('gp'), newSeason(0)).pits, 'required');
  assert.equal(makeField(s).length, RIVALS);
  assert.equal(careerSettings({ ...base, grid: 'custom' }, c, newSeason(0)).grid, 'random');
});

test('points follow the classification and retirements score nothing', () => {
  const c = championship('cadet');
  let season = newSeason(3);
  const first = order(c, season, 2);
  first[0].dnf = true; // the car ahead retires: the player is the first classified finisher
  let out = scoreRound(c, season, first);
  assert.deepEqual([out.gained, out.place, out.done], [25, 1, false]);
  assert.equal(out.season.pts[first[0].short], undefined);
  assert.equal(out.season.pts[first[2].short], 18);
  season = out.season;
  const second = order(c, season, 1);
  second[0].dsq = true;
  out = scoreRound(c, season, second);
  assert.deepEqual([out.gained, out.place, out.season.you, out.season.round], [0, 0, 25, 2]);
  assert.deepEqual(out.season.places, [1, 0]);
});

test('a season ends after its last round, and a top three opens the next championship', () => {
  const c = championship('cadet');
  let career = {};
  assert.ok(unlocked(career, 'cadet') && !unlocked(career, 'gt'));
  let season = newSeason(3), out;
  for (let i = 0; i < c.rounds.length; i++) { out = scoreRound(c, season, order(c, season, 1)); season = out.season; }
  assert.deepEqual([out.done, out.finalPlace, season.final, season.you], [true, 1, 1, 25 * c.rounds.length]);
  career = { cadet: season };
  assert.ok(unlocked(career, 'gt') && !unlocked(career, 'proto'));
  assert.deepEqual(scoreRound(c, season, order(c, season, 1)).season, season, 'a finished season cannot be scored again');
  const table = standings(season, { name: 'A', team: 'T', color: '#fff' });
  assert.equal(table.length, RIVALS + 1);
  assert.ok(table[0].isPlayer && table.every((r, i) => r.pos === i + 1));
  // last in every round: locked out, and a rerun keeps the better result
  let poor = newSeason(3);
  for (let i = 0; i < c.rounds.length; i++) poor = scoreRound(c, poor, order(c, poor, RIVALS + 1)).season;
  assert.ok(poor.final > 3 && !unlocked({ cadet: poor }, 'gt'));
  let rerun = newSeason(3, 1);
  for (let i = 0; i < c.rounds.length; i++) rerun = scoreRound(c, rerun, order(c, rerun, RIVALS + 1)).season;
  assert.equal(rerun.final, 1);
});

test('progress read from storage is rebuilt from what a season could hold', () => {
  assert.deepEqual(cleanCareer('x'), {});
  assert.deepEqual(cleanCareer({ nope: {}, cadet: 4 }), {});
  const s = cleanCareer({ cadet: { round: 99, team: -1, you: 1e9, pts: { VAR: 18, '<b>': 5, ARA: -3 }, places: 'x', final: 0 } }).cadet;
  assert.deepEqual(s, { round: 0, team: 0, you: 0, pts: { VAR: 18 }, places: [], final: null });
  assert.equal(POINTS.length, 10);
});
