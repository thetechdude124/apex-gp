import { COMPOUNDS, warmGrip } from './physics.js';

// The field is already on the pit straight. Spacing is in metres, speed in m/s.
// Wear, temperature, battery charge and damage are fractions of the normal race values.
export const MOMENTS = [
  {
    id: 'softs', name: 'Podium on Softs', difficulty: 'Easy',
    track: 'vallmar', vehicle: 'formB', time: 'day', weather: 'dry',
    left: 2, start: 5, target: 3, cars: 7, pace: 24, spacing: 25, speed: 59,
    player: { compound: 'S', wear: .05 }, rivals: { compound: 'H', wear: .78 },
    brief: 'Your softs are fresh. The four cars ahead are nursing old hards. Use the tow down the pit straight and brake late into Turn 1.',
  },
  {
    id: 'charge', name: 'Midnight Charge', difficulty: 'Easy',
    track: 'dunes', vehicle: 'proto1', time: 'night', weather: 'dry',
    left: 1, start: 4, target: 2, cars: 6, pace: 36, spacing: 30, speed: 62,
    player: { compound: 'M', wear: .42, charge: 1 }, rivals: { compound: 'M', wear: .42, charge: .05 },
    brief: 'You saved a full battery for the last lap. The others have just 5% left. Deploy your boost out of the slow corners before they recharge.',
  },
  {
    id: 'rain-call', name: 'The Rain Call', difficulty: 'Easy',
    track: 'hallberg', vehicle: 'ashford', time: 'overcast', weather: 'wet',
    left: 2, start: 9, target: 3, cars: 9, pace: 62, spacing: 31, speed: 49,
    player: { compound: 'W', wear: .07 }, rivals: { compound: 'M', wear: .36 },
    brief: 'An early stop dropped you to last. Now the forest is soaked and you’re the only one on wets. Pull out of the spray before the cars on slicks brake.',
  },
  {
    id: 'cold', name: 'Cold Comfort', difficulty: 'Medium',
    track: 'styria', vehicle: 'falke', time: 'sunset', weather: 'dry',
    left: 2, start: 2, target: 2, cars: 6, pace: 44, spacing: 16, speed: 49,
    player: { compound: 'H', wear: .01, warm: .06 }, rivals: { compound: 'S', wear: .3 },
    brief: 'Your hards have gone cold. The pack behind you is on warm softs. Protect the inside at the uphill hairpin while your tyres come up to temperature.',
  },
  {
    id: 'penalty', name: 'Three Seconds Clear', difficulty: 'Medium',
    track: 'valles', vehicle: 'formA', time: 'day', weather: 'dry',
    left: 3, start: 3, target: 1, cars: 7, pace: 56, spacing: 36, speed: 68,
    player: { compound: 'S', wear: .12, penalty: 3 }, rivals: { compound: 'M', wear: .67 },
    brief: 'A track limits penalty adds three seconds at the flag. Use your softer tyres to get past both leaders, then build a gap of more than three seconds.',
  },
  {
    id: 'nose', name: 'Bent Nose', difficulty: 'Medium',
    track: 'santerno', vehicle: 'proto2', time: 'day', weather: 'dry',
    left: 2, start: 3, target: 3, cars: 7, pace: 51, spacing: 26, speed: 56,
    player: { compound: 'M', wear: .4, damage: .75 }, rivals: { compound: 'M', wear: .4 },
    brief: 'A hit to the nose cost you 23% of your downforce. Brake early for the chicanes. Another hard impact could end your race.',
  },
  {
    id: 'climb', name: 'One More Climb', difficulty: 'Hard',
    track: 'ardennes', vehicle: 'mercedes', time: 'overcast', weather: 'wet',
    left: 1, start: 2, target: 2, cars: 6, pace: 49, spacing: 15, speed: 41,
    player: { compound: 'W', wear: .84 }, rivals: { compound: 'W', wear: .23 },
    brief: 'Seven kilometres of rain and just 16% left on your wets. The chase pack has 77%. Keep off the slippery kerbs over the crest.',
  },
  {
    id: 'sunbreak', name: 'Sunbreak', difficulty: 'Hard',
    track: 'aerodrome', vehicle: 'marlow', time: 'overcast', weather: 'drying',
    left: 3, start: 6, target: 1, cars: 7, pace: 69, spacing: 17, speed: 40,
    player: { compound: 'M', wear: .12 }, rivals: { compound: 'W', wear: .38 },
    brief: 'The rain is easing. You gambled on slicks while everyone else stayed on wets. Survive the first sector, then attack as the track dries.',
  },
  {
    id: 'cloudburst', name: 'Cloudburst', difficulty: 'Hard',
    track: 'vallmar', vehicle: 'volante', time: 'overcast', weather: 'raining',
    left: 1, start: 1, target: 1, cars: 6, pace: 43, spacing: 45, speed: 55,
    player: { compound: 'S', wear: .25 }, rivals: { compound: 'W', wear: .04 },
    brief: 'Rain is falling on the last lap. You stayed out on slicks to take the lead. Pull away now, then brake earlier as the water builds. No tyre changes.',
  },
  {
    id: 'train', name: 'Break the Train', difficulty: 'Expert',
    track: 'styria', vehicle: 'formA', time: 'day', weather: 'dry', downforce: 'low',
    left: 4, start: 8, target: 1, cars: 8, pace: 65, spacing: 15, speed: 58,
    player: { compound: 'M', wear: .12, charge: .2 }, rivals: { compound: 'M', wear: .72, charge: .8 },
    brief: 'You have the low-drag wing but only a quarter of your rivals’ charge. Stay within a second through the three DRS zones and save boost for the leader.',
  },
  {
    id: 'school-run', name: 'First Race', difficulty: 'Easy',
    track: 'meadow', vehicle: 'formB', time: 'day', weather: 'dry',
    left: 2, start: 4, target: 1, cars: 6, pace: 22, spacing: 20, speed: 45,
    player: { compound: 'S', wear: .05 }, rivals: { compound: 'H', wear: .72 },
    brief: 'Wide runoff and just two heavy stops. Your fresh softs have far more grip than the hards ahead — brake at the red gantries and carry speed through the sweepers.',
  },
  {
    id: 'temple', name: 'Temple of Speed', difficulty: 'Medium',
    track: 'monza', vehicle: 'proto1', time: 'sunset', weather: 'dry', downforce: 'low',
    left: 2, start: 5, target: 1, cars: 7, pace: 58, spacing: 30, speed: 68,
    player: { compound: 'S', wear: .1, charge: 1 }, rivals: { compound: 'M', wear: .68, charge: .2 },
    brief: 'Low drag and a full hybrid pack at Poplar Park. Draft down the straights, survive the first chicane and deploy out of Ascari.',
  },
  {
    id: 'brickyard', name: 'Slipstream Shootout', difficulty: 'Medium',
    track: 'indianapolis', vehicle: 'formA', time: 'day', weather: 'dry', downforce: 'low',
    left: 3, start: 5, target: 1, cars: 7, pace: 55, spacing: 28, speed: 74,
    player: { compound: 'S', wear: .08, charge: .9 }, rivals: { compound: 'M', wear: .55, charge: .3 },
    brief: 'Three flat-out laps of Tinderbox Oval. Stay tucked in the tow down the chutes and time your pass out of Turn 4 to the bricks.',
  },
  {
    id: 'dawn-banks', name: 'Night on the Banks', difficulty: 'Hard',
    track: 'daytona', vehicle: 'proto2', time: 'night', weather: 'dry',
    left: 2, start: 5, target: 1, cars: 7, pace: 62, spacing: 24, speed: 62,
    player: { compound: 'S', wear: .06 }, rivals: { compound: 'M', wear: .72 },
    brief: 'Under the floodlights at Pelican Banks. Your fresh softs bite through the infield horseshoe — stay clean through the bus stop and draft on the tri-oval.',
  },
  {
    id: 'harbour-wall', name: 'Between the Barriers', difficulty: 'Expert',
    track: 'monaco', vehicle: 'formA', time: 'day', weather: 'dry',
    left: 2, start: 4, target: 1, cars: 6, pace: 68, spacing: 16, speed: 44,
    player: { compound: 'S', wear: .08, charge: 1 }, rivals: { compound: 'H', wear: .76, charge: .15 },
    brief: 'Two laps of Cobalt Harbour with fresh softs and a full battery. Thread the hairpin cleanly and strike out of the tunnel into the harbour chicane.',
  },
  {
    id: 'figure-eight', name: 'Through the Esses', difficulty: 'Hard',
    track: 'suzuka', vehicle: 'formA', time: 'day', weather: 'dry',
    left: 2, start: 5, target: 1, cars: 7, pace: 64, spacing: 24, speed: 60,
    player: { compound: 'S', wear: .08, charge: .9 }, rivals: { compound: 'M', wear: .68, charge: .25 },
    brief: 'Fresh softs on Kitsune Crossing. Carry rhythm through the climbing esses, stay flat over the crossover into 130R and strike under brakes for the final chicane.',
  },
];

export function objective(m) {
  return m.target === 1 ? 'Finish P1' : `Finish P${m.target} or better`;
}

// Take the driver's controls, appearance and aids from the menu. Never change its saved setup.
export function momentSettings(base, m) {
  return {
    ...base, moment: m, mode: 'race', track: m.track, vehicle: m.vehicle, time: m.time, weather: m.weather,
    grid: 'custom', gridPosition: m.start, mixed: false, opps: m.cars - 1, diff: m.pace,
    laps: 12, tyres: m.player.compound, downforce: m.downforce ?? 'balanced',
    limits: 'on', pits: 'off', pitLimit: 'on', safetyCar: 'off', damage: m.player.damage ? 'full' : 'on',
  };
}

// Called before constructing the AI so it starts on the racing line at the correct grip,
// without a standing-start reaction delay or the two-column run to the first corner.
export function placeMomentCar(race, e, m) {
  const T = race.T, b = e.body, spec = e.isPlayer ? m.player : m.rivals;
  b.compound = spec.compound;
  b.tyreWear = spec.wear;
  b.warm = spec.warm ?? 1;
  b.ers = (spec.charge ?? 1) * b.p.ersCap;
  b.gripMul = COMPOUNDS[b.compound].mu * warmGrip(b.warm) * race.tyreFit(b.compound);
  e.used = new Set([b.compound]);
  e.dmg = spec.damage ?? 0;
  e.penalty = spec.penalty ?? 0;
  e.launchPending = false;
  e.lap = race.laps - m.left + 1;
  e.gridS = 8 + (m.cars - e.pos) * m.spacing;
  const i = Math.round(e.gridS / T.ds);
  e.gridD = T.rl.alpha[i];
  const yaw = Math.atan2(T.rl.alpha[i + 1] - T.rl.alpha[i - 1], 2 * T.ds);
  race.place(e, e.gridS, e.gridD, m.speed, yaw);
  e.sectorStart = e.lapStart = -e.s / m.speed;
  e.lapTrace = new Float32Array(Math.ceil(T.N / 10));
  e.gap = (e.pos - 1) * m.spacing / m.speed;
}

export function resumeMoment(race, m) {
  const { T, entries, cpEvery } = race, leader = entries[0];
  race.state = 'racing';
  race.racing = race.drsEnabled = true;
  // Approximate the elapsed race at 45 m/s. Keep the recording clock at
  // zero while putting the start-line AI and damage grace periods in the past.
  race.raceStart = leader.lapStart - (leader.lap - 1) * T.length / 45;
  // Backfill the checkpoints already passed so the gaps don't jump to zero
  // as the rest of the field reaches them.
  for (let i = 0; i <= leader.idx; i += cpEvery) {
    race.leaderCP.set(leader.lap * 1000 + i / cpEvery, leader.lapStart + i * T.ds / m.speed);
  }
  if (m.weather === 'raining' || m.weather === 'drying') race.warned = race.changing = true;
  if (m.weather === 'raining') race.rain = 1; // rain has just started on still-dry tarmac
  race.update(0, {});
  for (const e of entries) {
    const zone = race.drsZoneStart(e.idx);
    if (e.body.p.drsCd && zone >= 0 && e.pos > 1 && e.interval < 1) {
      e.drsAvail = true;
      e.drsArmedFor = zone;
    }
  }
}

// Once the adjusted finish time has passed, nobody still out can beat it.
// A retirement or disqualification also sets finishedAt, but never earns a result.
export function momentResult(race) {
  const m = race.opts.moment, p = race.player;
  if (!m) return null;
  if (p.dnf || p.dsq) return { success: false, finish: p.dsq ? 'DSQ' : 'DNF' };
  if (p.finCross == null || (race.time < p.finishedAt && race.state !== 'finished')) return null;
  return { success: p.pos <= m.target, finish: 'P' + p.pos };
}
