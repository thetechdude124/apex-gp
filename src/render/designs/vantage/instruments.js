import { COMPOUNDS } from '../../../sim/physics.js';
import { readings } from '../cockpit/readings.js';

// The two GTs use the same telemetry and pit logic. The Vantage has a
// dedicated lap clock and tyre cell, even while a warning covers the delta.
function lapClock(seconds) {
  const tenths = Math.max(0, Math.floor(seconds * 10));
  return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2, '0') + '.' + tenths % 10;
}

export function telemetry(race, entry, replay = false) {
  const d = readings(race, entry, replay);
  d.clock = replay ? '' : entry.lapStart == null ? 'OUT' : lapClock(race.time - entry.lapStart);
  // Replays store pedal positions, gear and compound but no lap clock or wear.
  if (!replay && !d.status.startsWith('PIT')) {
    if (race.scOut && race.racing) d.status = race.sc?.phase === 'restart' ? 'RESTART' : 'SAFETY CAR';
    else if (entry.body.tyreWear >= .8) d.status = 'TYRES';
    else if (entry.dmg > .5) d.status = 'DAMAGE';
    else if (race.wetness > .5 && d.compound !== 'W') d.status = 'WET TRACK';
    else if (entry.body.warm < .65) d.status = 'COLD TYRES';
  }
  return d;
}

export const sample = {
  speed: 188, gear: 4, rpm: 6380, shift: false, leds: 12, throttle: 18, brake: 0,
  session: 'P2   L4', clock: '1:12.4', status: '-0.12', compound: 'M', tyre: '96%',
};

// A single backlit face. The separate shift strip is visible above the
// wheel rim. Keep all values on fixed baselines so the panel never reflows.
export function paint(g, d) {
  const box = (x,y,w,h,ink) => {
    g.fillStyle = ink;
    g.fillRect(x,y,w,h);
  };
  const text = (word,x,y,size,width,ink='#f4faff') => {
    g.font = 'bold ' + size + 'px Arial, sans-serif';
    g.fillStyle = ink;
    g.fillText(word,x,y,width);
  };
  const mint = '#71ead8', lime = '#daff37';
  g.textAlign = 'center';
  box(0,0,672,304,'#04090e');
  for (let i=0; i<15; i++) {
    const ink = d.shift ? '#72b5ff' : i<5 ? '#00f798' : i<10 ? '#ffc331' : '#ff3143';
    const lit = d.shift || i < d.leds, x = 12 + 44*i;
    if (lit) {
      g.beginPath();
      g.roundRect(x-3,3,38,28,9);
      g.fillStyle = ink + '48';
      g.fill();
    }
    g.beginPath();
    g.roundRect(x,6,32,22,7);
    g.fillStyle = lit ? ink : '#1c2a34';
    g.fill();
    if (lit) box(x+5,9,22,4,'#ffffff99');
  }
  box(258,39,156,192,d.shift ? '#095ad6' : '#063936');
  text(d.gear,336,203,192,146,d.shift ? '#fff' : lime);
  const pedal = (x,level,ink) => {
    box(x,41,20,187,'#23313c');
    box(x,228-9.35*level,20,9.35*level,ink);
  };
  pedal(226,d.brake,'#ff3045');
  pedal(426,d.throttle,'#19f890');
  text('KM/H',110,72,36,167,mint);
  text(d.speed,110,165,117,202);
  text('RPM',562,72,36,167,mint);
  text(d.rpm,562,159,91,207);
  text(d.session,110,219,44,203);
  text(d.compound + (d.tyre ? '  ' + d.tyre : ''),562,219,47,207,COMPOUNDS[d.compound].color);
  box(4,239,664,61,'#103033');
  if (d.clock) {
    text('LAP',55,282,34,86,mint);
    text(d.clock,211,287,51,204);
  } else text('ONBOARD',159,286,45,278,mint);
  const delta = /^[+-]/.test(d.status);
  if (d.status && !delta) {
    box(336,239,332,61,'#ffb82f');
    text(d.status,502,285,45,309,'#081019');
  } else if (delta) {
    text('Δ',388,284,40,58,mint);
    text(d.status,546,287,51,213,d.status[0]==='-' ? '#37ff95' : '#ff6960');
  } else text('ALDERROOK GALE',504,282,36,301,mint);
}
