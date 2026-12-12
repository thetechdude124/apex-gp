import { CarBody, COMPOUNDS } from './physics.js';
import { hallbergVariants } from './track_hallberg.js';

// Friday through Sunday in New York. The layouts stay available after the test.
const opens = Date.parse('2026-12-11T00:00:00-05:00');
const closes = Date.parse('2026-12-14T00:00:00-05:00');

export function hallbergPracticeEnabled(race, now = Date.now()) {
  return now >= opens && now < closes && race.mode === 'trial' && !race.quali && !race.clock
    && race.entries.length === 1 && !!race.player && hallbergVariants.some(t => t.id === race.T.id);
}

// Both starts are on straight road. The first leaves Turns 4, 5 and 6 and
// the detection line ahead. The second starts at the actual S3 timing line.
export function startHallbergRun(race, sector3 = false) {
  const { T, player: e } = race;
  const i = sector3 ? T.sectors[2] : Math.round(1250 / T.ds);
  const { p, manual, diff, compound } = e.body;
  Object.assign(e.body, new CarBody(p), { manual, diff, compound, gripMul: COMPOUNDS[compound].mu });

  // Treat the partial lap as an out lap. Keep completed lap records, but
  // discard the interrupted trace, checkpoint times and any DRS eligibility.
  if (e.lapStart != null) e.lap = Math.max(0, e.lap - 1);
  e.lapStart = null;
  e.lapTrace = null;
  e.curSectors = [];
  e.sectorIdx = 0;
  e.lapValid = true;
  e.limitCool = e.ghost = e.gap = 0;
  e.drsAvail = false;
  e.drsArmedFor = -1;
  e.drsNote = null;
  e.input = null;
  e.surfF = e.surfR = race.surf.track;
  race.leaderCP.clear();
  race.shiftUp = race.shiftDown = false;
  race.place(e, i * T.ds, T.rl.alpha[i], sector3 ? 55 : 40);
  race.update(0, { throttle: 0, brake: 0, steer: 0 });
  e.hallbergRun = { waiting: true, sector3, start: race.time };
}

// The out lap never creates a lap time or a ghost. Show a sector split so
// drivers can compare the new section before starting a full flying lap.
export function updateHallbergRun(race) {
  const e = race.player, run = e.hallbergRun;
  if (!run) return;
  if (e.lapStart != null) {
    if (run.sector3 && e.lapStart > run.start) e.lastSectors = [null, null, e.lapStart - run.start];
    e.hallbergRun = null;
  } else if (!run.sector3 && e.idx >= race.T.sectors[2]) {
    run.sector3 = true;
    run.start = race.time;
  }
}
