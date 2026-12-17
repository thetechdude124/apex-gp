import { overPitLimit } from '../../../sim/pit.js';
import { lapDelta } from '../../../lapDelta.js';
import { clamp } from '../surfaces.js';

// Quantise to the precision on the panel. Only changes to visible digits or
// lights should trigger a texture upload. Replays carry controls but no timing.
export function readings(race, entry, replay = false) {
  const b = entry.body, speed = b.speed(), rpm = b.rpm / b.p.rpmMax;
  const limit = race.pitLimit && (entry.pit?.limiter ??
    (!overPitLimit(race.T.pit, speed) && race.pitEntryDistance(entry) != null));
  const position = race.mode === 'race' ? 'P' + entry.pos : race.quali ? 'Q' : 'TT';
  const lap = race.mode === 'race' ? Math.min(race.laps, Math.max(1, entry.lap)) : entry.lap;
  return {
    gear: b.gear === -1 ? 'R' : b.gear || 'N',
    speed: Math.round(speed * 3.6), rpm: 10 * Math.round(b.rpm / 10),
    leds: Math.round(15 * clamp((rpm - .55) / .41)),
    shift: rpm >= .95 && b.gear > 0 && b.gear < b.p.gears.length,
    throttle: Math.round(clamp(entry.input?.throttle || 0) * 20),
    brake: Math.round(clamp(entry.input?.brake || 0) * 20),
    session: replay ? 'REPLAY' : position + (lap > 0 ? '   L' + lap : '   OUT'),
    compound: replay ? entry.replayCompound ?? b.compound : b.compound,
    tyre: replay ? '' : Math.round(100 * clamp(1 - b.tyreWear)) + '%',
    status: replay ? '' : limit ? 'PIT ' + Math.round(race.T.pit.speed * 3.6)
      : entry.lapStart != null && !entry.lapValid ? 'INVALID' : lapDelta(race, entry),
  };
}

// Displays repaint at instrument cadence, always catching a shift immediately.
// Engine speed can change every frame, and each repaint uploads a canvas and a full mip chain.
export function cadence(rate = 30) {
  let next = 0, gear;
  return (dt, g) => {
    next -= dt;
    if (dt > 0 && next > 0 && gear === g) return false; // (a zero time step is a paused or replay frame: always repaint, the caller skips unchanged text)
    next = Math.min(1 / rate, Math.max(0, next + 1 / rate));
    gear = g;
    return true;
  };
}
