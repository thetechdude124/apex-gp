import { COMPOUNDS } from '../../../sim/physics.js';
import { readings } from '../cockpit/readings.js';
import { clamp } from '../surfaces.js';

const amber = '#ffa318', white = '#f6fbff', blue = '#2398ff';
const clock = time => {
  if (!Number.isFinite(time) || time < 0) return '--:--.-';
  const tenths = Math.floor(time * 10);
  return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2, '0') + '.' + tenths % 10;
};

// The simulation supplies an axle lock flag and a single set wear value.
// Don't invent four corner pressures or show the current stint in a replay.
export function evoReadings(race, entry, replay = false) {
  const d = readings(race, entry, replay);
  const b = entry.body, rev = b.rpm / b.p.rpmMax;
  const timed = !replay && entry.lapStart != null;
  const flag = replay ? null : race.flagAt?.(entry.idx, entry);
  const pit = d.status.startsWith('PIT');
  const delta = /^[+-]/.test(d.status);
  const warning = replay ? '' : entry.dsq ? 'DSQ' : entry.dnf ? 'RETIRED'
    : pit ? d.status : entry.driveThroughDue ? 'DRIVE THRU'
    : flag === 'sc' ? 'SAFETY CAR' : flag === 'yellow' ? 'YELLOW'
    : d.status === 'INVALID' ? 'INVALID' : entry.dmg > .15 ? 'DAMAGE'
    : b.tyreWear >= .85 ? 'TYRES' : '';
  return {
    ...d, leds: Math.round(10 * clamp((rev - .64) / .31)),
    redline: d.shift && rev >= .98,
    time: replay ? 'REPLAY' : timed ? clock(race.time - entry.lapStart) : 'OUT LAP',
    split: delta ? d.status : !replay && entry.lastLap ? clock(entry.lastLap) : '--.--',
    delta, warning, abs: !replay && !!entry.assists?.abs, tc: !replay && !!entry.assists?.tc,
    lock: !replay && !!b.lockF, slip: !replay && !!b.spinR,
  };
}

export const sample = {
  gear: 4, speed: 183, rpm: 7290, leds: 9, shift: false,
  throttle: 18, brake: 0, session: 'P4   L3', compound: 'M', tyre: '96%',
  time: '1:18.6', abs: true, tc: true, delta: true, split: '-0.12', warning: '',
};

// Driver's Bosch display. Layout follows the tall central gear column,
// with the lap clock to the left and the tyre panel on the right.
export function drawEvo(g, d) {
  const rect = (x,y,w,h,c) => {
    g.fillStyle = c;
    g.fillRect(x,y,w,h);
  };
  function text(value, x, y, size, width, ink = white, italic = false) {
    g.fillStyle = ink;
    g.font = (italic ? 'italic 900 ' : 'bold ') + size + 'px Arial, sans-serif';
    g.fillText(value,x,y,width);
  }
  function lamp(x,y,w,h,ink,on) {
    if (on) {
      g.shadowBlur = 12; g.shadowColor = ink;
    }
    rect(x,y,w,h,on ? ink : '#232932');
    g.shadowBlur = 0;
    if (on) rect(x+3,y+2,w-6,3,'#ffffff9c');
  }
  g.textAlign = 'center';
  rect(0,0,640,320,'#07090c');
  for (let i=0; i<10; i++) {
    const x = 92 + i*46 + (i<2 ? -15 : i>7 ? 15 : 0);
    const color = d.shift ? d.redline && (i%2===0) === (i<5) ? '#ff2937' : blue
      : i<5 ? '#0ef991' : i<8 ? amber : '#ff413c';
    lamp(x,8+Math.round((i-4.5)**2*.27),40,15,color,d.shift || i<d.leds);
  }
  for (let i=0; i<5; i++) {
    const on = i<2 ? d.lock : i===4 ? d.slip : !!d.warning;
    for (const x of [3,616]) lamp(x,75+40*i,21,14,i===4 ? blue : '#ffcf17',on);
  }
  rect(32,34,576,280,'#101015');
  rect(38,68,192,3,amber); rect(410,68,192,3,amber);
  text('Sablewick',124,61,28,166,white,true);
  text('Sablewick Swift',487,61,25,114,white,true);
  text('GT',572,61,24,53,amber,true);
  text(d.rpm,316,83,51,144);
  text('RPM',404,61,17,34,amber);
  text(d.gear,320,232,179,134,amber);
  text(d.speed,320,302,75,150);
  text('KM/H',458,300,23,60,amber);
  const pedal = (x,v,ink) => {
    rect(x,109,16,195,'#36363f');
    rect(x,304-v*9.75,16,v*9.75,ink);
    text(x<320 ? 'B' : 'T',x+8,104,23,19,ink);
  };
  pedal(216,d.brake,'#ff253b'); pedal(408,d.throttle,'#16f77b');
  text('LAP TIME',124,107,26,163,amber);
  text(d.time,124,157,49,166);
  text(d.delta ? 'DELTA' : 'LAST LAP',124,192,26,164,amber);
  text(d.split,124,240,49,164,d.delta ? (d.split[0]==='-' ? '#44fe99' : '#ff6051') : white);
  text(d.session,124,296,39,161);
  text('TYRE LIFE',516,107,26,155,amber);
  text(d.compound,457,164,52,42,COMPOUNDS[d.compound]?.color || white);
  text(d.tyre || '—',539,164,47,116);
  const life = parseInt(d.tyre,10);
  for (let j=0; j<10; j++) {
    rect(435+j*17,179,13,19,j < Math.ceil(life/10) ? life<16 ? '#ff364a' : '#28cde9' : '#303748');
  }
  if (d.warning) {
    rect(433,213,165,53,amber);
    text(d.warning,516,252,35,158,'#07090c');
  } else {
    text('ABS',476,247,31,75,d.abs ? '#40ecbd' : '#8c9098');
    text('TC',561,247,31,62,d.tc ? '#40ecbd' : '#8c9098');
  }
  text('RACE',550,300,24,99,'#b5bbc7');
}
