// Career: a ladder of championships. Each is a run of Grand Prix rounds in one car at one
// rival level, scored 25-18-15-12-10-8-6-4-2-1. A top-three finish in the final table opens
// the next championship. Everything here is plain data and arithmetic so it can be tested
// without a page; the progress it is handed comes from browser storage and is not trusted.
import { TEAMS } from '../teams.js';
import { NIGHTMARE } from './difficulty.js';

export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const RIVALS = 19;

// rounds: [track, time of day, weather]
export const CHAMPIONSHIPS = [
  { id: 'cadet', name: 'Cadet Cup', level: 'Easy', diff: 30, vehicle: 'formB', laps: 3,
    blurb: 'Your first season. A light junior single-seater on the five friendliest circuits, opening at Meadow Loop.',
    rounds: [['meadow', 'midday', 'sunny'], ['vallmar', 'midday', 'sunny'], ['styria', 'morning', 'sunny'], ['dunes', 'afternoon', 'sunny'], ['valles', 'midday', 'partly']] },
  { id: 'gt', name: 'GT Trophy', level: 'Medium', diff: 55, vehicle: 'falke', laps: 4,
    blurb: 'Heavy GT cars that punish late braking. Six rounds, from Poplar Park to the forest and airfield.',
    rounds: [['styria', 'midday', 'sunny'], ['hallberg', 'morning', 'partly'], ['dunes', 'sunset', 'sunny'], ['monza', 'afternoon', 'sunny'], ['aerodrome', 'afternoon', 'cloudy'], ['ardennes', 'midday', 'partly']] },
  { id: 'proto', name: 'Prototype Series', level: 'Hard', diff: 80, vehicle: 'proto1', laps: 5,
    blurb: 'Hybrid prototypes over seven rounds, including a night race at Pelican Banks, the oval, and a wet classic.',
    rounds: [['daytona', 'night', 'sunny'], ['vallmar', 'sunset', 'sunny'], ['indianapolis', 'afternoon', 'sunny'], ['santerno', 'afternoon', 'partly'], ['dunes', 'night', 'sunny'], ['ardennes', 'midday', 'rainy'], ['hallberg', 'afternoon', 'cloudy']] },
  { id: 'gp', name: 'Grand Prix World Championship', level: 'Expert', diff: 100, vehicle: 'formA', laps: 5,
    blurb: 'The top class at every racing circuit on the calendar. Thirteen rounds against the full Expert field.',
    rounds: [['vallmar', 'midday', 'sunny'], ['styria', 'afternoon', 'partly'], ['valles', 'midday', 'sunny'], ['dunes', 'night', 'sunny'], ['hallberg', 'morning', 'cloudy'], ['monza', 'afternoon', 'sunny'], ['daytona', 'sunset', 'partly'], ['indianapolis', 'midday', 'sunny'], ['santerno', 'afternoon', 'sunny'], ['aerodrome', 'midday', 'rainy'], ['ardennes', 'sunset', 'partly'], ['suzuka', 'afternoon', 'partly'], ['monaco', 'afternoon', 'sunny']] },
  { id: 'nightmare', name: 'Nightmare Masters', level: 'Nightmare', diff: NIGHTMARE, vehicle: 'formA', laps: 5,
    blurb: 'For champions only. The five hardest circuits — ending at Kitsune Crossing and Cobalt Harbour — and the fastest rivals in the game.',
    rounds: [['aerodrome', 'afternoon', 'sunny'], ['santerno', 'sunset', 'partly'], ['ardennes', 'midday', 'cloudy'], ['suzuka', 'afternoon', 'partly'], ['monaco', 'afternoon', 'sunny']] },
];
export const championship = (id) => CHAMPIONSHIPS.find((c) => c.id === id);

const SHORTS = new Map(TEAMS.flatMap((t) => t.drivers.map(([name, short]) => [short, { name, short, team: t.name, color: t.color }])));

// Progress as it should be, whatever storage held: { [id]: { round, team, you, pts: {SHORT: n}, places: [n], final } }
// `round` is the next round to drive (rounds.length once the season is over); `final` is the
// best finishing place in the table so far, kept across replays of a season.
export function cleanCareer(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const c of CHAMPIONSHIPS) {
    const s = raw[c.id];
    if (!s || typeof s !== 'object') continue;
    const int = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
    const round = int(s.round, 0, c.rounds.length, 0);
    const pts = {};
    if (s.pts && typeof s.pts === 'object') for (const [k, v] of Object.entries(s.pts)) if (SHORTS.has(k) && Number.isInteger(v) && v >= 0 && v <= 25 * c.rounds.length) pts[k] = v;
    out[c.id] = {
      round, team: int(s.team, 0, TEAMS.length - 1, 0), you: int(s.you, 0, 25 * c.rounds.length, 0), pts,
      places: Array.isArray(s.places) ? s.places.slice(0, round).map((p) => int(p, 0, 99, 0)) : [],
      final: int(s.final, 1, 99, null),
    };
  }
  return out;
}

export const newSeason = (team, final = null) => ({ round: 0, team, you: 0, pts: {}, places: [], final });

// A championship opens once the one before it has been finished in the top three.
export function unlocked(career, id) {
  const i = CHAMPIONSHIPS.findIndex((c) => c.id === id);
  if (i <= 0) return i === 0;
  const before = career[CHAMPIONSHIPS[i - 1].id];
  return before?.final != null && before.final <= 3;
}

// The table: every rival that has scored, the season's other rivals at zero, and the player.
export function standings(season, player = { name: 'You', team: '', color: '#ffffff' }) {
  const mate = TEAMS[season.team]?.drivers[1]?.[1]; // (the player drives this seat)
  const rows = [];
  for (const t of TEAMS) for (const [name, short] of t.drivers.slice(0, 2)) {
    if (short === mate) continue;
    rows.push({ name, short, team: t.name, color: t.color, pts: season.pts[short] ?? 0 });
  }
  rows.push({ name: player.name, short: player.short ?? 'YOU', team: player.team, color: player.color, pts: season.you, isPlayer: true });
  // Equal on points: the player is listed first, so a tie at the top is a title.
  rows.sort((a, b) => b.pts - a.pts || (b.isPlayer ? 1 : 0) - (a.isPlayer ? 1 : 0));
  rows.forEach((r, i) => { r.pos = i + 1; });
  return rows;
}

// Score one finished round. `order` is the classification, first to last:
// [{ short, isPlayer, dnf, dsq }]. Returns the new season and what the player took from it.
export function scoreRound(c, season, order) {
  if (season.round >= c.rounds.length) return { season, gained: 0, place: 0, done: true };
  const next = { ...season, pts: { ...season.pts }, places: season.places.slice() };
  let rank = 0, gained = 0, place = 0;
  for (const e of order) {
    const classified = !e.dsq && !e.dnf;
    const p = classified ? POINTS[rank] ?? 0 : 0;
    if (classified) rank++;
    if (e.isPlayer) { gained = p; place = classified ? rank : 0; next.you += p; }
    else if (SHORTS.has(e.short) && p) next.pts[e.short] = (next.pts[e.short] ?? 0) + p;
  }
  next.places.push(place);
  next.round = season.round + 1;
  const done = next.round >= c.rounds.length;
  let finalPlace = null;
  if (done) {
    finalPlace = standings(next).find((r) => r.isPlayer).pos;
    next.final = Math.min(finalPlace, season.final ?? 99);
  }
  return { season: next, gained, place, done, finalPlace };
}

// One round as a Grand Prix. The driver's aids, livery and pit rules come from the menu;
// the car, circuit, rivals, distance and conditions belong to the championship.
export function careerSettings(base, c, season) {
  const round = Math.min(season.round, c.rounds.length - 1);
  const [track, time, weather] = c.rounds[round];
  return {
    ...base, career: { id: c.id, round }, moment: undefined, mode: 'race', track, vehicle: c.vehicle, team: season.team,
    mixed: false, opps: RIVALS, rivalCounts: null, diff: c.diff, laps: c.laps,
    time, weather, byLap: false, timeSteps: [], weatherSteps: [],
    pits: c.laps >= 5 ? base.pits : 'off', safetyCar: 'off',
    grid: base.grid === 'custom' ? 'random' : base.grid,
    field: undefined, forecast: undefined, qualiResult: undefined,
  };
}
