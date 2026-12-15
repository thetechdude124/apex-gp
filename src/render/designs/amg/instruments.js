import { COMPOUNDS } from '../../../sim/physics.js';
import { readings } from '../cockpit/readings.js';

export const parked = {
  gear: 4, speed: 164, rpm: 6670, leds: 12, shift: false, throttle: 17, brake: 0,
  session: 'P4   L3', compound: 'M', tyre: '96%', elapsed: '1:12.4', status: '-0.12', warning: '',
};

function lapClock(time) {
  const tenths = Math.floor(Math.max(0, time) * 10);
  return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2, '0') + '.' + tenths % 10;
}

export function amgReadings(race, entry, replay) {
  const data = readings(race, entry, replay);
  // A replay records the fitted compound, but neither tyre wear nor lap times.
  data.elapsed = replay || entry.lapStart == null ? '–:––.–' : lapClock(race.time - entry.lapStart);
  const flag = !replay && race.flagAt?.(entry.idx, entry);
  data.warning = replay ? (entry.replayPit ? 'PIT' : '')
    : data.status.startsWith('PIT') ? data.status
    : flag === 'sc' ? 'SAFETY CAR' : flag === 'yellow' ? 'YELLOW'
    : entry.dmg >= .15 ? 'DAMAGE' : entry.body.tyreWear >= .85 ? 'TYRES'
    : data.status === 'INVALID' ? 'INVALID' : entry.body.warm < .8 ? 'COLD' : '';
  return data;
}

// Fixed AMG data display. Keep speed, gear and revs high on the face and
// either side of the two pedal traces, above the driver's thumbs.
export function drawDDU(g, data) {
  const {gear, speed, rpm, leds, shift, throttle, brake, session, compound, tyre, status, elapsed, warning} = data;
  const text = (value,x,y,size,width,ink='#fff') => {
    g.font = 'bold '+size+'px Arial, sans-serif';
    g.fillStyle = ink;
    g.fillText(value,x,y,width);
  };
  g.textAlign = 'center';
  g.fillStyle = '#04070a';
  g.fillRect(0,0,640,308);
  for(let i=0;i<15;i++) {
    const lit = shift || i<leds;
    const hue = shift ? '#69aaff' : i<6 ? '#36ff80' : i<10 ? '#ffd826' : '#ff3227';
    const x = 17 + 41*i;
    g.fillStyle = lit ? hue : '#212731';
    g.beginPath();
    g.roundRect(x,7,31,20,7);
    g.fill();
    if(lit) {
      g.fillStyle = '#ffffffb0';
      g.fillRect(x+6,10,19,4);
    }
  }
  g.fillStyle = shift ? '#185bcc' : '#101e20';
  g.fillRect(238,40,164,204);
  g.strokeStyle = '#bfccd1';
  g.lineWidth = 3;
  for (const [x,w] of [[4,203],[433,203]]) {
    g.strokeRect(x,40,w,134);
    g.strokeRect(x,181,w,63);
  }
  g.strokeRect(238,40,164,204);
  g.strokeRect(4,251,632,54);
  const bar = (x,level,hue) => {
    g.fillStyle = '#242a32';
    g.fillRect(x,39,17,206);
    g.fillStyle = hue;
    g.fillRect(x,245-level*10.3,17,level*10.3);
  };
  bar(214,brake,'#ff2034');
  bar(409,throttle,'#25ff75');
  text('KM/H',105,77,35,180,'#b8d1e0');
  text(speed,105,164,106,193);
  text(gear,320,210,194,152);
  text('RPM',534,77,35,180,'#b8d1e0');
  text(rpm,534,158,88,194);
  text(elapsed,105,231,49,192);
  text(compound+' '+tyre,534,231,49,192,COMPOUNDS[compound].color);
  text(session,125,294,44,225);
  if (warning) {
    g.fillStyle = warning==='COLD' ? '#67cfff' : '#ffbe23';
    g.fillRect(242,252,394,52);
    text(warning,439,295,45,376,'#100b04');
  } else if(status) {
    text('Δ',333,294,42,60,'#bbd4db');
    text(status,510,295,47,230,status[0]==='-' ? '#37ff80' : '#ff6264');
  } else {
    text('GT3',556,294,42,133,'#bac5cb');
  }
}
