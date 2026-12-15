import { COMPOUNDS } from '../../../sim/physics.js';
import { overPitLimit } from '../../../sim/pit.js';
import { clamp } from '../surfaces.js';

// Quantise to the precision on the panel. Only changes to visible digits or
// lights should trigger a texture upload. Replays carry controls but no timing.
export function readings(race, entry, replay = false) {
  const b = entry.body, speed = b.speed(), rpm = b.rpm / b.p.rpmMax;
  const limit = race.pitLimit && (entry.pit?.limiter ??
    (!overPitLimit(race.T.pit, speed) && race.pitEntryDistance(entry) != null));
  const reference = entry.bestTrace?.[Math.floor(entry.idx / 10)];
  const timed = entry.lapStart != null;
  const delta = timed && reference ? race.time - entry.lapStart - reference : null;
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
      : timed && !entry.lapValid ? 'INVALID' : delta == null ? '' : (delta >= 0 ? '+' : '') + delta.toFixed(2),
  };
}

export const sample = {
  gear: 4, speed: 183, rpm: 7320, leds: 12, shift: false, throttle: 18, brake: 0,
  session: 'P4   L3', compound: 'M', tyre: '96%', status: '-0.12',
};

// The top row is a smoked shift-light strip. The two vertical strips between
// the digits read brake pressure (left) and throttle (right), bottom to top.
export function drawInstruments(g, data) {
  const {gear, speed, rpm, leds, shift, throttle, brake, session, compound, tyre, status} = data;
  const text = (value, x, y, size, width, ink = '#ffffff') => {
    g.font = 'bold ' + size + 'px Arial, sans-serif';
    g.fillStyle = ink;
    g.fillText(value, x, y, width);
  };
  g.textAlign = 'center';
  g.fillStyle = '#05090e';
  g.fillRect(0, 0, 640, 256);
  for (let i = 0; i < 15; i++) {
    const color = shift ? '#6196ff' : i < 5 ? '#22ff94' : i < 9 ? '#ffcd24' : i < 13 ? '#ff303e' : '#629cff';
    const lit = shift || i < leds;
    g.beginPath();
    g.roundRect(10 + i * 42, 6, 32, 22, 7);
    g.shadowColor = color;
    g.shadowBlur = lit ? 13 : 0;
    g.fillStyle = lit ? color : '#26313e';
    g.fill();
    g.shadowBlur = 0;
    if (lit) {
      g.fillStyle = '#ffffff99';
      g.fillRect(16 + i * 42, 9, 20, 4);
    }
  }
  g.fillStyle = shift ? '#0c45ad' : '#101d2f';
  g.fillRect(245, 39, 150, 211);
  g.fillStyle = '#112131';
  g.fillRect(4, 193, 227, 57);
  g.fillRect(409, 193, 227, 57);
  const pedal = (x, value, ink) => {
    g.fillStyle = '#243346';
    g.fillRect(x, 40, 16, 144);
    g.fillStyle = ink;
    g.fillRect(x, 184 - value * 7.2, 16, value * 7.2);
  };
  pedal(215, brake, '#ff2741');
  pedal(409, throttle, '#00ef83');
  text('KM/H', 106, 77, 34, 185, '#9ac6ec');
  text(speed, 106, 173, 112, 198);
  text(gear, 320, 221, 215, 142, shift ? '#ffffff' : '#ffed32');
  text('RPM', 535, 77, 34, 182, '#9ac6ec');
  text(rpm, 535, 166, 87, 192);
  text(session, 117, 236, 42, 212);
  const warning = status === 'INVALID' || status.startsWith('PIT');
  if (warning) {
    g.fillStyle = '#ffbd13';
    g.fillRect(409, 193, 227, 57);
  }
  text(status || (compound + '  ' + tyre), 522, 237, 44, 212, warning ? '#081321'
    : !status ? COMPOUNDS[compound].color : status[0] === '-' ? '#32f994' : '#ff6357');
}
