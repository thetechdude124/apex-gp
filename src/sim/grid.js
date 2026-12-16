import { VEHICLES, rivalVehicle } from './vehicles.js';
import { TEAMS } from '../teams.js';
import { aiParams } from './difficulty.js';

export const GRID_SIZE = TEAMS.reduce((n, team) => n + team.drivers.length, 0);
const classOrder = ['formA', 'proto1', 'formB', 'proto2', 'gtc'];
const rank = id => classOrder.indexOf(VEHICLES[id].classId);
export const GRID_MODELS = Object.keys(VEHICLES).sort((a, b) => rank(a) - rank(b));

// Stable sorting keeps the order earned (or drawn) within each class.
export const byClass = (a, b) => rank(a.vehicle) - rank(b.vehicle);

export function qualifyingGrid(board, player, time) {
  const { vehicle, name, short, team, color } = player;
  return [...board, { vehicle, name, short, team, color, time, isPlayer: true }]
    .sort((a, b) => byClass(a, b) || (a.time ?? Infinity) - (b.time ?? Infinity));
}

export function modelCounts(vehicles) {
  const counts = {};
  for (const id of vehicles) counts[id] = (counts[id] || 0) + 1;
  return counts;
}

// A missing mix means automatic selection. An empty mix means no rivals.
export function rivalModels({ vehicle, mixed, opps, rivalCounts }) {
  if (!mixed || !rivalCounts) {
    return Array.from({ length: Math.min(opps, GRID_SIZE - 1) }, (_, i) => rivalVehicle(i, vehicle, mixed));
  }
  const cars = [];
  for (const id of GRID_MODELS) {
    const count = Math.min(Math.floor(rivalCounts[id] ?? 0), GRID_SIZE - 1 - cars.length);
    for (let i = 0; i < count; i++) cars.push(id);
  }
  return cars;
}

export function roomRivals(config, hostCar, drivers) {
  if (config.ai === 'none') return [];
  return rivalModels({ vehicle: hostCar, mixed: config.fieldType === 'mixed', opps: GRID_SIZE - drivers,
    rivalCounts: config.ai === 'custom' ? config.rivalCounts : null });
}

export function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}

// Draw the drivers once for qualifying, the race and any restart.
export function makeField(s) {
  const models = rivalModels(s);
  // Don't assign the strongest drivers to the first model in the editor.
  if (s.mixed && s.rivalCounts) shuffle(models);
  const ai = [];
  TEAMS.forEach((t) => t.drivers.forEach(([name, short, num], di) => {
    if (t === TEAMS[s.team] && di === 1) return; // player replaces the team's second driver
    ai.push({ name, short, number: num, team: t.name, color: t.color, color2: t.color2, teamObj: t,
      ...aiParams(s.diff, t.pace, di), compound: ['S', 'S', 'M', 'M', 'M', 'H'][Math.floor(Math.random() * 6)] });
  }));
  // Sample across the rankings so a short grid still spans the chosen difficulty.
  ai.sort((a, b) => b.level - a.level);
  return models.map((vehicle, i) => ({
    ...ai[Math.floor((i + 0.5) * ai.length / models.length)], vehicle,
  }));
}

// Overall positions available to the player, inclusive and one-based.
export function classSlots(vehicle, rivals) {
  const playerRank = rank(vehicle);
  let first = 1, last = 1;
  for (const id of rivals) {
    const rivalRank = rank(id);
    if (rivalRank < playerRank) first++;
    if (rivalRank <= playerRank) last++;
  }
  return { first, last };
}

export function buildGrid(s, me) {
  if (s.mode === 'trial') return [me];
  if (s.qualiResult) {
    // The qualifying results screen already shows the final starting order.
    const byName = new Map(s.field.map(a => [a.name, a]));
    return s.qualiResult.map(r => r.isPlayer ? me : byName.get(r.name));
  }
  const grid = s.field.slice();
  if (s.mixed) grid.sort(byClass);
  const { first, last } = classSlots(me.vehicle, grid.map(g => g.vehicle));
  const position = s.grid === 'custom' ? s.gridPosition
    : s.grid === 'pole' ? first : s.grid === 'back' ? last
    : s.grid === 'mid' ? (s.mixed ? Math.floor((first + last) / 2) : 10)
    : first + Math.floor(Math.random() * (last - first + 1));
  grid.splice(Math.max(first, Math.min(last, position)) - 1, 0, me);
  return grid;
}
