import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../src/teams.js';
import { VEHICLES, rivalVehicle } from '../src/sim/vehicles.js';
import { GRID_SIZE, GRID_MODELS, buildGrid, byClass, classSlots, gridStep, makeField, modelCounts, qualifyingGrid, rivalModels, roomRivals } from '../src/sim/grid.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { TRACKS } from '../src/sim/tracks.js';

const config = { mode: 'race', vehicle: 'proto1', mixed: true, team: 3, diff: 50, opps: 19 };
const player = { vehicle: config.vehicle, name: 'You', isPlayer: true };
const classes = entries => entries.map(e => VEHICLES[e.vehicle].classId);

test('custom counts choose individual models and sample distinct drivers, even on a full grid', () => {
  assert.deepEqual(new Set(GRID_MODELS), new Set(Object.keys(VEHICLES)));
  const rivalCounts = { formA: 3, proto1: 1, formB: 2, proto2: 1, ashford: 1, marlow: 4, mercedes: 12, falke: 12, volante: 3 };
  const field = makeField({ ...config, opps: 2, rivalCounts });
  assert.equal(field.length, GRID_SIZE - 1);
  assert.equal(new Set(field.map(e => e.name)).size, field.length);
  assert.deepEqual(modelCounts(field.map(e => e.vehicle)), rivalCounts);
  assert.deepEqual(makeField({ ...config, rivalCounts: {} }), []);
  assert.deepEqual(rivalModels({ ...config, rivalCounts: { formA: -2, proto2: 1.9, invalid: 6, falke: 0 } }), ['proto2']);
  assert.equal(rivalModels({ ...config, rivalCounts: { mercedes: 18, ashford: 1000 } }).length, GRID_SIZE - 1);
});

test('automatic grids retain the selected opponent total and single-class races ignore custom counts', () => {
  for (const vehicle of GRID_MODELS) {
    const s = { ...config, vehicle, opps: 7 };
    assert.deepEqual(rivalModels(s), Array.from({ length: 7 }, (_, i) => rivalVehicle(i, vehicle, true)));
    const field = makeField({ ...s, mixed: false, rivalCounts: { formA: 3, marlow: 4 } });
    assert.deepEqual(classes(field), Array(7).fill(VEHICLES[vehicle].classId));
    const me = { ...player, vehicle };
    const grid = buildGrid({ ...s, mixed: false, field, grid: 'custom', gridPosition: 5 }, me);
    assert.equal(grid[4], me);
    assert.deepEqual(grid.filter(e => e !== me), field);
    assert.deepEqual(buildGrid({ mode: 'trial' }, me), [me]);
  }
});

test('chosen and random positions stay inside the player class, including a class of one', () => {
  const ids = ['ashford', 'formB', 'proto1', 'formA', 'proto2', 'formA', 'proto1', 'mercedes'];
  const field = ids.map((vehicle, i) => ({ vehicle, name: String(i) }));
  const expected = ['formA', 'formA', 'proto1', 'proto1', 'proto1', 'formB', 'proto2', 'gtc', 'gtc'];
  assert.deepEqual(classSlots(player.vehicle, ids), { first: 3, last: 5 });
  assert.deepEqual(classSlots('falke', ids), { first: 7, last: 9 });
  assert.deepEqual(classSlots('formB', ['proto2', 'formA']), { first: 2, last: 2 });
  for (const [grid, gridPosition, pos] of [['pole', 0, 3], ['back', 0, 5], ['custom', 1, 3], ['custom', 4, 4], ['custom', 20, 5], ['random']]) {
    const result = buildGrid({ ...config, field, grid, gridPosition }, player);
    assert.deepEqual(classes(result), expected);
    if (pos) assert.equal(result[pos - 1], player);
    assert.deepEqual(result.slice(-2).map(e => e.vehicle), ['ashford', 'mercedes']);
  }
  assert.deepEqual(field.map(e => e.vehicle), ids);
});

test('qualifying uses lap times only within class and puts an invalid lap last in class', () => {
  const board = [
    { name: 'GT', vehicle: 'mercedes', time: 73 }, { name: 'P2', vehicle: 'proto2', time: 74 },
    { name: 'H1', vehicle: 'proto1', time: 86 }, { name: 'H2', vehicle: 'proto1', time: 80 },
    { name: 'F1', vehicle: 'formA', time: 91 }, { name: 'GT2', vehicle: 'falke', time: 72 },
  ];
  const field = board.map(({ name, vehicle }) => ({ name, vehicle }));
  for (const [time, position] of [[60, 2], [84, 3], [null, 4]]) {
    const qualiResult = qualifyingGrid(board, player, time);
    const grid = buildGrid({ ...config, field, qualiResult }, player);
    assert.deepEqual(grid.map(e => e.name), qualiResult.map(r => r.name));
    assert.deepEqual(grid.filter(e => !e.isPlayer).map(e => e.name), ['F1', 'H2', 'H1', 'P2', 'GT2', 'GT']);
    assert.equal(grid[position - 1], player);
    assert.ok(grid.every(e => e === player || field.includes(e)));
  }
});

test('rooms count human drivers separately and group all drivers after the draw', () => {
  const room = { fieldType: 'mixed', ai: 'custom', rivalCounts: { formA: 2, formB: 1, volante: 1 } };
  const rivals = roomRivals(room, 'ashford', 2);
  const grid = [{ vehicle: 'ashford' }, { vehicle: 'proto1' }, ...rivals.map(vehicle => ({ vehicle }))];
  assert.deepEqual(classes(grid.sort(byClass)), ['formA', 'formA', 'proto1', 'formB', 'gtc', 'gtc']);
  assert.equal(roomRivals({ ...room, ai: 'full' }, 'ashford', 5).length, GRID_SIZE - 5);
  assert.deepEqual(roomRivals({ ...room, ai: 'none' }, 'ashford', 2), []);
  assert.deepEqual(roomRivals({ ...room, fieldType: 'single' }, 'formB', 3), Array(19).fill('formB'));
});

test('single-class and mixed grids default to 19 and 29 AI with an optional 40-car field', () => {
  assert.equal(GRID_SIZE, 40);
  for (const mixed of [false, true]) {
    const s = { ...config, mixed, opps: undefined };
    const standard = makeField(s);
    assert.equal(standard.length, mixed ? 29 : 19);
    assert.equal(new Set(standard.map(e => e.team)).size, 10);
    for (const n of [0, 7, 19, 24, 29, 39, 40, 100]) {
      const field = makeField({ ...s, opps: n });
      assert.equal(field.length, Math.min(39, n));
      const [name, short, number] = TEAMS[s.team].drivers[1];
      const me = { ...player, name, short, number };
      const grid = buildGrid({ ...s, field, grid: 'mid' }, me);
      if (!mixed) assert.equal(grid.indexOf(me), Math.floor(field.length / 2));
      for (const key of ['name', 'short', 'number']) assert.equal(new Set(grid.map(e => e[key])).size, grid.length);
      const qualiResult = qualifyingGrid(field.map((e, i) => ({ ...e, time: 100 - i })), me, null);
      const race = buildGrid({ ...s, field, qualiResult }, me);
      assert.deepEqual(new Set(race), new Set(grid));
    }
  }
});

test('auto rooms use the class default, leave room for friends and offer a full grid', () => {
  for (const [fieldType, total] of [['single', 19], ['mixed', 29]]) {
    for (const players of [1, 2, 12]) {
      const room = { fieldType, ai: 'auto' };
      assert.equal(roomRivals(room, 'formA', players).length, Math.min(total, 40 - players));
      assert.deepEqual(roomRivals({ fieldType }, 'formA', players), roomRivals(room, 'formA', players));
      assert.equal(roomRivals({ ...room, ai: 'full' }, 'formA', players).length, 40 - players);
    }
  }
});

test('gridStep keeps 8 m spacing up to 20 cars and fits 40 cars on every starting grid', () => {
  assert.equal(gridStep(1), 8);
  assert.equal(gridStep(20), 8);
  assert.ok(gridStep(30) < 8 && gridStep(30) > gridStep(40));
  assert.ok(gridStep(40) >= 4.5);
  assert.ok(12 + 39 * gridStep(40) <= 188.01);
  for (const def of TRACKS) {
    const T = buildTrack(def), step = gridStep(40);
    let reference = Math.atan2(T.ty[0], T.tx[0]);
    for (let k = 0; k < 40; k++) {
      const i = Math.round((T.length - (12 + k * step)) / T.ds) % T.N;
      assert.ok(Math.abs(T.kappa[i]) < 1 / 400, `${def.id} P${k + 1} curved`);
      const yaw = Math.atan2(T.ty[i], T.tx[i]);
      let dy = Math.abs(yaw - reference);
      if (dy > Math.PI) dy = 2 * Math.PI - dy;
      // Daytona starts on the curved tri-oval. Check heading changes
      // between adjacent slots there and against the stripe on straights.
      if (def.id === 'daytona') {
        assert.ok(dy < (k ? .015 : .03), `Daytona P${k + 1} yaw ${dy}`);
        reference = yaw;
      } else assert.ok(dy < .05, `${def.id} P${k + 1} yaw ${dy}`);
    }
  }
});
