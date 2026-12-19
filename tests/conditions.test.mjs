import test from 'node:test';
import assert from 'node:assert/strict';
import { conditionsFor, forecastFor, initialConditions, advanceConditions, period, TIMES_OF_DAY, WEATHER } from '../src/sim/conditions.js';
import { Race } from '../src/sim/race.js';
import { SURF, SURF_WET } from '../src/sim/physics.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { takeSnapshot, restoreSnapshot } from '../src/sim/snapshot.js';
import { cleanCfg } from '../src/net/session.js';
import { registerThree } from './three-loader.mjs';

registerThree();
const { skyAt } = await import('../src/render/sky.js');

const track = buildTrack(TRACKS[0]);
const event = {
  laps: 10, time: 'sunset', timeSteps: [{ lap: 4 }, { lap: 7 }, { lap: 10 }],
  weather: 'sunny', weatherSteps: [{ lap: 4, weather: 'rainy' }, { lap: 7, weather: 'partly' }],
};
function raceFor(options = {}) {
  const race = new Race(track, { ...event, seed: 876, grid: [{ isPlayer: true }], ...options });
  race.order = race.entries;
  race.racing = true;
  return race;
}

test('all 24 starting combinations are independent on every circuit', () => {
  assert.deepEqual(TIMES_OF_DAY, ['sunrise', 'morning', 'midday', 'afternoon', 'sunset', 'night']);
  assert.deepEqual(WEATHER, ['sunny', 'partly', 'cloudy', 'rainy']);
  for (const def of TRACKS) for (const time of TIMES_OF_DAY) for (const weather of WEATHER) {
    const f = forecastFor({ def, length: 5000 }, { time, weather });
    const state = initialConditions(f);
    assert.equal(period(state.dayPhase), time);
    assert.equal(state.sky, weather);
    assert.equal(state.wetness, Number(weather === 'rainy'));
    assert.equal(state.rain, state.wetness);
    assert.equal(f.hasNight, time === 'night');
    assert.equal(f.canRain, weather === 'rainy');
    assert.equal(f.plan, weather === 'rainy' ? 'wet' : 'dry');
  }
});

test('time steps only advance once, wrap through sunrise, and cannot crowd a short race', () => {
  const def = track.def;
  const rows = [{ lap: 1 }, { lap: 3 }, { lap: 4, time: 'night' }, { lap: 5 }, { lap: 7 }, { lap: 10 }];
  for (const laps of [1, 2, 3, 4, 6, 7, 10]) {
    const setup = conditionsFor(def, { ...event, laps, timeSteps: rows });
    assert.deepEqual(setup.timeSteps, event.timeSteps.filter(r => r.lap <= laps));
    assert.deepEqual(setup.weatherSteps, event.weatherSteps.filter(r => r.lap <= laps));
  }
  const race = raceFor({ timeSteps: rows });
  for (const [i, target] of ['night', 'sunrise', 'morning'].entries()) {
    const { at, seconds } = race.forecast.timeSteps[i];
    race.player.dist = (1 + at + .001) * track.length;
    race.weatherUpdate(seconds / 2);
    assert.ok(Math.abs(race.dayPhase - (4.5 + i)) < .001);
    race.weatherUpdate(seconds / 2);
    assert.equal(period(race.dayPhase), target);
  }
  const trial = raceFor({ mode: 'trial' });
  assert.equal(trial.forecast.timeSteps.length + trial.forecast.weatherSteps.length, 0);
});

test('the host and clients draw the same plan, with bounded timing variation and independent random choices', () => {
  const s = { ...event, time: 'random', weather: 'random', weatherSteps: [{ lap: 5, weather: 'random' }, { lap: 8, weather: 'random' }] };
  const outcomes = new Set(), wet = [], dry = [];
  let early = false, late = false;
  for (let i = 1; i <= 512; i++) {
    const seed = i * 53471;
    const f = forecastFor(track, { ...s, seed });
    assert.deepEqual(forecastFor(track, { ...cleanCfg(s), seed }), f);
    const alternating = forecastFor(track, { ...s, seed, weatherSteps: [
      { lap: 4, weather: 'rainy' }, { lap: 7, weather: 'random' }, { lap: 10, weather: 'sunny' },
    ] });
    assert.notEqual(alternating.start, 'rainy');
    assert.equal(alternating.weatherSteps.length, 3);
    assert.ok(['partly', 'cloudy'].includes(alternating.weatherSteps[1].weather));
    outcomes.add([f.phase, f.start].join('-'));
    let last = f.start;
    for (const w of f.weatherSteps) {
      assert.notEqual(w.weather, last);
      if (w.weather === 'rainy') wet.push(w.waterSeconds);
      if (last === 'rainy') dry.push(w.waterSeconds);
      last = w.weather;
    }
    early ||= f.weatherSteps[0].at < 4;
    late ||= f.weatherSteps[0].at > 4;
    for (const list of [f.weatherSteps, f.timeSteps]) list.forEach((step, index) => {
      assert.ok(step.at - (list[index - 1]?.at ?? 0) >= 3 - 1e-9);
      assert.ok(step.seconds >= 60 && step.seconds <= 120);
    });
  }
  assert.equal(outcomes.size, 24);
  assert.ok(early && late);
  for (const seconds of [wet, dry]) {
    assert.ok(Math.min(...seconds) >= 120 && Math.max(...seconds) <= 180);
    assert.ok(Math.abs(seconds.reduce((a, b) => a + b) / seconds.length - 150) < 5);
  }
  assert.equal(forecastFor({ def: {}, length: 4300 }, s).span, 3);
  assert.equal(forecastFor({ def: {}, length: 7000 }, s).span, 2);
});

test('distance mode uses the full two or three laps even on a slow lap, including in a room', () => {
  const options = { ...event, byLap: true, weatherSteps: [{ lap: 4, weather: 'cloudy' }] };
  for (const [length, span] of [[4890, 3], [7004, 2]]) {
    const forecast = forecastFor({ def: {}, length }, { ...cleanCfg(options), seed: 189 });
    const state = { forecast, ...initialConditions(forecast) };
    const clock = forecast.timeSteps[0], weather = forecast.weatherSteps[0];
    advanceConditions(state, 200, clock.at + span / 2);
    assert.equal(state.dayPhase, 4.5);
    assert.ok(state.clouds > 0 && state.clouds < .84);
    advanceConditions(state, 100, Math.max(clock.at, weather.at) + span + .001);
    assert.equal(state.timeIndex, 1);
    assert.equal(state.weatherIndex, 1);
    assert.equal(state.dayPhase, 5);
    assert.equal(state.sky, 'cloudy');
  }
});

test('backing up across a trigger does not stop or reverse a transition', () => {
  const race = raceFor();
  race.player.dist = 4.31 * track.length;
  race.weatherUpdate(20);
  const { dayPhase, rain } = race;
  race.player.dist = 3.99 * track.length;
  race.weatherUpdate(20);
  assert.ok(race.dayPhase > dayPhase);
  assert.ok(race.rain > rain);
});

test('every pair of distinct weather types works in either direction, including dry sky changes', () => {
  for (const weather of WEATHER) for (const to of WEATHER) {
    if (weather === to) continue;
    const race = raceFor({ timeSteps: [], weather, weatherSteps: [{ lap: 4, weather: to }] });
    race.player.dist = 4.4 * track.length;
    race.weatherUpdate(200);
    assert.equal(race.sky, to);
    assert.equal(race.dayPhase, 4);
    assert.equal(race.wetness, Number(to === 'rainy'));
    assert.equal(race.pitRule, [weather, to].includes('rainy') ? 'optional' : 'off');
  }
});

test('water builds gradually, changes tyre and kerb grip continuously, then lingers after clearing', () => {
  const race = raceFor();
  const [on, off] = race.forecast.weatherSteps;
  race.player.dist = 3.99 * track.length;
  race.weatherUpdate(230);
  assert.equal(race.rain, 0);
  assert.equal(race.surf, SURF);
  race.player.dist = 4.4 * track.length;
  race.weatherUpdate(12);
  assert.ok(race.rain > 0 && race.rain < .12 && race.wetness < .04);
  assert.equal(race.wantWets(), false);
  const snapshot = takeSnapshot(race);
  const middle = on.waterSeconds * .5 - 12;
  race.weatherUpdate(middle);
  const atHalf = [race.wetness, race.clouds, race.dayPhase, race.rain];
  assert.equal(race.wetness, .5);
  assert.equal(race.wrongTyres(race.player), false);
  assert.ok(race.surf.kerb.mu < SURF.kerb.mu && race.surf.kerb.mu > SURF_WET.kerb.mu);
  assert.ok(race.tyreFit('M') < 1 && race.tyreFit('M') > .58);
  assert.ok(race.tyreFit('W') > 1 && race.tyreFit('W') < 1.18);
  restoreSnapshot(race, snapshot);
  race.weatherUpdate(middle);
  assert.deepEqual([race.wetness, race.clouds, race.dayPhase, race.rain], atHalf);
  race.weatherUpdate(on.waterSeconds / 2);
  assert.equal(race.wetness, 1);
  assert.equal(race.surf, SURF_WET);
  assert.equal(race.wrongTyres(race.player), true);
  race.player.body.compound = 'W';
  race.player.dist = 7.4 * track.length;
  race.weatherUpdate(off.seconds);
  assert.equal(race.rain, 0);
  assert.ok(race.wetness > 0 && race.wetness < 1);
  race.weatherUpdate(off.waterSeconds);
  assert.equal(race.surf, SURF);
  assert.equal(race.wrongTyres(race.player), true);
});

test('light levels, clouds and lamps stay continuous through dusk and dawn', () => {
  for (const clouds of [0, .42, .84, 1]) {
    const sample = dayPhase => skyAt({ dayPhase, clouds, rain: clouds === 1 ? 1 : 0, wetness: 0 });
    for (let phase = 1; phase <= 7; phase++) {
      const a = sample(phase - 1e-6), b = sample(phase);
      for (const k of ['sun', 'hemi', 'elev', 'az', 'lamps', 'disc', 'fogD', 'stars']) {
        assert.ok(Math.abs(a[k] - b[k]) < .005, k + ' phase ' + phase);
      }
      for (const k of ['zen', 'hor', 'fog', 'sunCol']) {
        assert.ok(a[k].every((v, i) => Math.abs(v - b[k][i]) < .001));
      }
    }
    assert.equal(sample(4).lamps, 0);
    assert.equal(sample(5).lamps, 1);
    assert.equal(sample(6).lamps, 0);
    assert.ok(sample(4.5).lamps > 0 && sample(5.5).lamps < 1);
    assert.ok(sample(5).zen[2] < sample(6).zen[2]);
  }
});
