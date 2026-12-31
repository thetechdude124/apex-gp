import test from 'node:test';
import assert from 'node:assert/strict';
import { gameContext } from '../src/render/context.js';
import { draw } from '../src/render/overhead.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';
import { Race } from '../src/sim/race.js';
import { createCanvasContext } from './canvas-mock.mjs';

test('prefer WebGL 2, retry without a GPU preference, then use Canvas 2D', () => {
  const attempts = ['high-performance', 'default', '2d'];
  for (const [i, success] of attempts.entries()) {
    const calls = [], context = {};
    const result = gameContext({
      getContext(type, options) {
        assert.ok(['webgl2', '2d'].includes(type));
        const attempt = type === 'webgl2' ? options.powerPreference ?? 'default' : type;
        calls.push(attempt);
        return attempt === success ? context : null;
      },
    });
    assert.deepEqual(calls, attempts.slice(0, i + 1));
    assert.equal(result[success === '2d' ? 'flat' : 'gl'], context);
  }
});

test('the overhead view draws a moving field, racing line and pit route on every circuit', () => {
  for (const def of TRACKS) {
    const T = buildTrack(def);
    const race = new Race(T, { mode: 'race', laps: 3, grid: [
      { isPlayer: true, team: 'A', color: '#123456' }, { team: 'B', color: '#abcdef', vehicle: 'falke' },
    ] });
    const c = createCanvasContext({ width: 1280, height: 720 });
    const colours = new Set();
    const rect = c.fillRect;
    c.fillRect = (...args) => { colours.add(c.fillStyle); rect(...args); };
    const stroke = c.stroke;
    c.stroke = () => { colours.add(c.strokeStyle); stroke(); };
    race.place(race.player, T.length - 4, 0, 40);
    draw(c, race, race.player, { line: true });
    draw(c, race, race.player, { wideView: true, guidePit: true });
    for (const colour of ['#123456', '#abcdef', '#44caff', '#ffde48']) assert.ok(colours.has(colour), def.id + ' ' + colour);
    assert.ok(['#ff4d45', '#ffdc43', '#59ff94'].some(colour => colours.has(colour)), def.id);
  }
});
