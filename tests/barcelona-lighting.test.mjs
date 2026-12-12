import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSessionTime } from '../src/options.js';
import { barcelona } from '../src/sim/track_barcelona.js';
import { length, timing } from '../src/sim/barcelona/layout.js';
import { frame, offset, pitLane, verge } from '../src/sim/barcelona/surface.js';
import { lightPlan, beamMap, mapSpan, resolution } from '../src/render/barcelona/lightplan.js';

test('Montmeló defaults to day and keeps a selected night race under rain', () => {
  assert.deepEqual(barcelona.timeOptions.map(o => o.value), ['day', 'night']);
  assert.equal(resolveSessionTime(barcelona), 'day');
  const trackTimes = { montmelo: 'night' };
  for (const weather of ['dry', 'wet', 'raining', 'drying']) {
    assert.equal(resolveSessionTime(barcelona, { trackTimes, weather }), 'night');
  }
  assert.equal(resolveSessionTime(barcelona, { trackTimes, time: 'day' }), 'day');
});

test('night towers clear the circuit and the two DRS straights have paired banks', () => {
  const plan = lightPlan();
  for (const { s, side, height, d } of plan) {
    if (height) assert.ok(height > 12 && d > 12);
    else assert.ok(d > verge(s, side).wall + 1);
  }
  for (const { start, end } of timing.drs) {
    for (const side of [-1, 1]) {
      const posts = plan.filter(p => p.side === side && p.s >= start && p.s <= end);
      assert.ok(posts.length >= (end - start) / 35);
      let last = start;
      for (const p of posts) {
        assert.ok(p.s - last < 39);
        last = p.s;
      }
      assert.ok(end - last < 25);
    }
  }
});

test('both DRS zones get extra light, the grid is brightest and the lap has no unlit gaps', () => {
  const map = beamMap(lightPlan());
  const pixel = v => Math.floor((.5 + v / mapSpan) * resolution);
  function light(s, d) {
    const [x, , z] = offset(frame(s), d);
    const i = 4 * (pixel(x) + resolution * pixel(z));
    return map[i] + map[i + 1];
  }
  const total = [0, 0, 0], count = [0, 0, 0];
  for (let s = 0; s < length; s++) {
    const region = 1 + timing.drs.findIndex(zone => zone.start <= s && s < zone.end);
    for (const d of [-5, 0, 5]) {
      const strength = light(s, d);
      assert.ok(strength > 24, 'track dark at ' + s);
      total[region] += strength;
      count[region]++;
    }
    if (s >= timing.pit.entry && s <= timing.pit.exit) {
      assert.ok(light(s, pitLane(s)) > 20, 'pit lane dark at ' + s);
    }
  }
  const [normal, back, main] = total.map((sum, i) => sum / count[i]);
  assert.ok(back > normal * 1.45 && main > back * 1.1);
});
