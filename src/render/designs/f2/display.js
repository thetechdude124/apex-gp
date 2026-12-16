import { COMPOUNDS } from '../../../sim/physics.js';
import { readings } from '../cockpit/readings.js';

export const sample = {
  gear: 4, speed: 183, rpm: 7320, leds: 11, shift: false, throttle: 18, brake: 0,
  session: 'P4   L3', compound: 'M', tyre: '96%', status: '-0.12', time: '1:12.4',
  drs: '', warning: '',
};

function lapClock(t) {
  const tenths = Math.max(0, Math.floor(t * 10));
  const seconds = String(Math.floor(tenths / 10) % 60).padStart(2, '0');
  return Math.floor(tenths / 600) + ':' + seconds + '.' + tenths % 10;
}

export function f2Readings(race, entry, replay = false) {
  const data = readings(race, entry, replay);
  const b = entry.body;
  const time = !replay && entry.lapStart != null ? lapClock(race.time - entry.lapStart) : '–:––.–';
  const drs = b.drsOpen ? 'DRS OPEN' : !replay && entry.drsAvail
    ? race.inDrsZone(entry.idx) ? 'DRS GO' : 'DRS ARM' : '';
  // Replays do not record local flags, race control, wear or lap clocks.
  const flag = replay ? null : race.flagAt(entry.idx, entry);
  const warning = replay ? '' : entry.dsq ? 'DSQ' : flag === 'sc' ? 'SC' : flag === 'yellow' ? 'YELLOW'
    : data.status.startsWith('PIT') ? data.status : entry.driveThroughDue ? 'DT'
    : entry.dmg > .15 ? 'DAMAGE' : b.tyreWear >= .8 ? 'TYRES'
    : data.status === 'INVALID' ? 'INVALID' : flag === 'green' ? 'GREEN' : '';
  return {...data, time, drs, warning};
}

// One 144 x 87 mm texture for the recessed LED strip and the LCD. Keep
// the central gear and the two pedal tracks readable at steering lock.
export function drawDisplay(g, data) {
  const {speed, gear, rpm, leds, shift, brake, throttle, compound, tyre, time, session, status, drs, warning} = data;
  const rect = (x,y,w,h,color) => {
    g.fillStyle = color;
    g.fillRect(x,y,w,h);
  };
  const text = (str,x,y,size,width,ink='#f6fcff') => {
    g.font = 'bold ' + size + 'px Arial, sans-serif';
    g.fillStyle = ink;
    g.fillText(str,x,y,width);
  };
  g.textAlign = 'center';
  rect(0,0,576,348,'#03070a');
  for (let i=0; i<15; i++) {
    const x = 36 + i * 36;
    const color = shift ? '#4795ff' : i < 5 ? '#32ff80' : i < 10 ? '#ff282c' : '#489dff';
    const lit = shift || i < leds;
    if (lit) {
      g.fillStyle = color + '48';
      g.beginPath();
      g.arc(x,18,16,0,Math.PI*2);
      g.fill();
    }
    g.fillStyle = lit ? color : '#242c35';
    g.beginPath();
    g.arc(x,18,12,0,Math.PI*2);
    g.fill();
    if (lit) rect(x-5,11,10,5,'#ffffffbc');
  }
  rect(0,46,576,302,'#06111e');
  rect(0,46,576,51,'#1c3048');
  rect(0,283,576,65,'#132439');
  rect(214,102,148,176,shift ? '#125bc9' : '#11283d');
  for (const [x,value,ink] of [[186,brake,'#ff273b'],[368,throttle,'#22ff7f']]) {
    rect(x,105,22,169,'#2a394c');
    rect(x,274-value*8.45,22,value*8.45,ink);
  }
  text('KM/H',91,149,40,151,'#91c7ee');
  text('RPM',485,149,40,151,'#91c7ee');
  text(speed,91,249,110,172);
  text(gear,288,257,190,142,shift ? '#fff' : '#ffed51');
  text(rpm,485,241,86,177);
  text(session,115,85,43,214);
  text(time,423,88,50,280);
  text(compound+' '+tyre,118,334,53,224,COMPOUNDS[compound].color);
  const delta = /^[+-]/.test(status);
  const green = warning === 'GREEN' || (!warning && (drs === 'DRS OPEN' || drs === 'DRS GO'));
  if (warning || drs) rect(248,283,328,65,green ? '#32ee8a' : warning ? '#ffba20' : '#67ccff');
  text(warning || drs || (delta ? status : 'KITEWAKE CADET'),412,332,warning || drs || delta ? 51 : 40,308,
    warning || drs ? '#061222' : delta ? status[0] === '-' ? '#36f9a3' : '#ff5e61' : '#9fc5e7');
}
