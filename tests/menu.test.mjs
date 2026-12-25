import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { cfg, shuffleTeam } from '../src/options.js';
import { TEAMS } from '../src/teams.js';
import { VEHICLES } from '../src/sim/vehicles.js';
import { carPaint, teamCardUrl } from '../src/carCard.js';

test('the team is drawn at random until the player picks one, and a shuffle always changes it', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const before = cfg.get('team');
    shuffleTeam();
    assert.notEqual(cfg.get('team'), before);
    seen.add(cfg.get('team'));
  }
  assert.equal(seen.size, TEAMS.length);
  cfg.set('team', 6);
  assert.equal(cfg.get('team'), 6);
});

test('every car has a menu picture in every team\'s colours, and wears them by default', () => {
  for (const id of Object.keys(VEHICLES)) TEAMS.forEach((team, i) => {
    assert.ok(existsSync(new URL(teamCardUrl(id, i))), `${id} ${team.name}`);
    const paint = carPaint(id, i);
    assert.equal(paint.source, 'team');
    assert.equal(paint.base, team.livery.base);
  });
});

test('showroom and personal colours replace the team\'s', () => {
  cfg.set('livery', 'showroom');
  assert.equal(carPaint('formA', 0).source, 'showroom');
  assert.equal(carPaint('formB', 0).source, 'team'); // (it has no showroom finishes)
  cfg.set('livery', 'custom'); cfg.set('color', '#ffffff'); cfg.set('color2', '#6b6b6b');
  const paint = carPaint('falke', 0);
  assert.equal(paint.base, '#ffffff');
  assert.equal(paint.field, '#22262b'); // dark enough for white text
  cfg.set('livery', 'team');
});

test('the launch timer starts afresh with the new race, not while the old one is still drawing', () => {
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  const body = main.slice(main.indexOf('function beginDriving(s) {'), main.indexOf('function startSession('));
  assert.match(body, /fifthLightShownAt = greenShownAt = throttleEdgeAt = pauseLaunchAt = null/);
});

test('qualifying is off until the player asks for it', () => {
  assert.equal(cfg.get('grid'), 'random');
});
