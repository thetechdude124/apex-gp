// What the page loads and what the guide tells the player, checked against the code it describes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const page = read('index.html'), main = read('src/main.js'), race = read('src/sim/race.js'), pit = read('src/sim/pit.js');

test('nothing stands between the page and the game: the finals break gate is gone', async () => {
  assert.ok(!/finals/i.test(page), 'index.html');
  assert.ok(!/finals/i.test(main), 'src/main.js');
  // a browser with the old page cached still imports the module by name: it resolves at once, without the network
  const fetched = [];
  globalThis.fetch = (...a) => { fetched.push(a); return new Promise(() => {}); };
  const { finalsBreak } = await import('../src/finals-break.js');
  assert.equal(await Promise.race([finalsBreak.then(() => 'open'), new Promise((r) => setTimeout(r, 50, 'locked'))]), 'open');
  assert.equal(fetched.length, 0);
  assert.ok(!/fetch|Date\.parse|getElementById/.test(read('src/finals-break.js')));
});

test('the guide states the penalties the simulation applies', async () => {
  globalThis.document = { getElementById: () => null };
  const src = read('src/tutorial.js');
  // track limits
  const limits = race.match(/e\.limits % (\d) === 0\) \{ e\.penalty \+= (\d+);/);
  assert.ok(limits, 'the track limits rule has moved: update this test');
  assert.deepEqual([limits[1], limits[2]], ['4', '3']);
  assert.match(src, /three warnings, then a 3 second penalty/);
  assert.ok(!/5 second penalty/.test(src));
  // the pit lane speed limit carries no penalty
  assert.match(race, /No speeding penalty/);
  assert.ok(!/costs three seconds|Crossing the line faster/i.test(src));
  assert.match(src, /no penalty for arriving fast/i);
  assert.match(src, /limiter brakes the car for the entry line itself/); // (race.pitApproachInput: assist on or off)
  assert.match(read('README.md'), /limiter brakes the car for the entry line itself/);
  // a held throttle launches by itself
  assert.match(race, /const HELD_LAUNCH = [\d.]+;/);
  assert.ok(!/release and press again/i.test(src));
  assert.ok(!/Release the throttle, then press/i.test(read('src/hud.js')));
  // the other numbers in the guide
  assert.match(pit, /export const JUMP_WAIT = 1\.5;/); assert.match(src, /early launch costs 1\.5 seconds/);
  assert.match(race, /e\.penalty \+= 20; e\.noStop = true/); assert.match(src, /Missing a required stop costs 20 seconds/);
});

test('test hooks are for local pages and automated runs only', () => {
  // window.__apex: one assignment, behind the guard
  const hooks = main.match(/^.*window\.__apex = .*$/gm);
  assert.equal(hooks.length, 1);
  assert.match(hooks[0], /^if \(LOCAL \|\| AUTO\.has\('auto'\)\) window\.__apex = /);
  assert.match(main, /const LOCAL = \['localhost', '127\.0\.0\.1', '\[::1\]'\]\.includes\(location\.hostname\);/);
  // the AI never takes a car in an online race for an ordinary player
  assert.match(main, /if \(LOCAL && AUTO\.get\('autopilot'\)\) setTimeout\(\(\) => window\.__apex\.autopilot\(\), 300\);/);
  assert.match(main, /autopilot\(\) \{ if \(settings\?\.net && !LOCAL\) return;/);
  // the offline ?autopilot hook stays inside the ?auto block, which never runs with a room in the link
  const auto = main.slice(main.indexOf("if (q.get('auto') && !q.get('host') && !q.get('room'))"));
  assert.ok(auto.includes("if (q.get('autopilot'))"));
  assert.equal(main.split("q.get('autopilot')").length, 2);
  // a link cannot rename the player, open a room or join one without a click
  for (const hook of ["AUTO.get('name')", "AUTO.get('host')) {", "AUTO.get('autojoin')"]) assert.ok(main.includes('LOCAL && ' + hook), hook);
});

test('pit instructions in the main loop follow the rule of the race', () => {
  assert.match(main, /\(\(race\.pitRule === 'required' && player\.stops === 0\) \|\| wrong\)/);
  assert.ok(!/race\.pitRule !== 'off' && race\.racing && \(player\.stops === 0 \|\| wrong\)/.test(main));
});
