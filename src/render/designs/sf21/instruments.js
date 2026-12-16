import { COMPOUNDS } from '../../../sim/physics.js';
import { readings } from '../cockpit/readings.js';
import { clamp } from '../surfaces.js';

// Only expose signals actually present in the recording when reviewing a lap.
export function ferrariReadings(race, entry, replay = false) {
  const data = readings(race, entry, replay);
  const b = entry.body;
  const flag = replay ? null : race.flagAt?.(entry.idx, entry);
  const charge = replay ? null : Math.round(100 * clamp(b.ers / b.p.ersCap));
  const drs = b.drsOpen ? 2 : !replay && entry.drsAvail && race.inDrsZone(entry.idx) ? 1 : 0;
  const deploying = !replay && !!b.deploying;
  const elapsed = replay || entry.lapStart == null ? null : Math.max(0, race.time - entry.lapStart);
  const lap = elapsed == null ? data.session : Math.floor(elapsed / 60) + ':' +
    (Math.floor(elapsed * 10) % 600 / 10).toFixed(1).padStart(4, '0');
  const warning = flag === 'sc' ? 'SC' : flag === 'yellow' ? 'YELLOW'
    : replay ? entry.replayPit ? 'PIT' : ''
    : data.status.startsWith('PIT') || data.status === 'INVALID' ? data.status
    : b.tyreWear > .9 ? 'TYRES' : charge <= 5 ? 'LOW ERS' : '';
  return { ...data, lap, drs, charge, deploying, warning };
}

export const demo = {
  speed:246, gear:6, rpm:11250, leds:12, shift:false, throttle:19, brake:0,
  session:'P1   L4', lap:'1:12.5', status:'-0.28', compound:'S', tyre:'91%',
  charge:83, drs:2, deploying:false, warning:'',
};

// One emissive map includes the smoked RPM light bar, the two flag strips
// and the LCD. All the graphics stay aligned as the steering column turns.
export function paintDisplay(g, data) {
  const {gear, speed, rpm, leds, shift, throttle, brake, lap, status, compound, tyre, charge, deploying, drs, warning} = data;
  const amber = '#ffd324', green = '#24ff85', red = '#ff3446', ice = '#c0e6ff';
  const rect = (x,y,w,h,ink) => {
    g.fillStyle=ink;
    g.fillRect(x,y,w,h);
  };
  const text = (word,x,y,h,w,ink='#ffffff') => {
    g.font='bold '+h+'px Arial, sans-serif';
    g.fillStyle=ink;
    g.fillText(word,x,y,w);
  };
  const lamp = (x,y,lit,ink) => {
    if (lit) {
      g.beginPath();
      g.arc(x,y,15,0,2*Math.PI);
      g.fillStyle=ink+'48';
      g.fill();
    }
    g.beginPath();
    g.arc(x,y,11,0,2*Math.PI);
    g.fillStyle=lit ? ink : '#27303a';
    g.fill();
    if (lit) rect(x-5,y-7,10,6,'#ffffffaa');
  };
  g.textAlign='center';
  rect(0,0,576,384,'#07090c');
  for (let i=0;i<15;i++) lamp(43+35*i,20,shift || i<leds,shift || i>=10 ? '#848aff' : i<5 ? green : red);
  for (let i=0;i<3;i++) {
    lamp(14,91+37*i,!!warning,amber);
    lamp(562,91+37*i,!!warning || drs,warning ? amber : drs===2 ? green : '#49d9ff');
  }
  rect(33,48,510,330,'#101822');
  rect(214,48,148,233,shift ? '#2b46ca' : '#040608');
  text('KM/H',114,88,37,140,ice);
  text('RPM',462,88,37,142,ice);
  text(speed,114,175,100,149);
  text(gear,288,223,192,132,shift ? '#ffffff' : amber);
  text(rpm,462,169,72,146);
  for (const [x,val,ink] of [[195,brake,red],[365,throttle,green]]) {
    rect(x,48,16,165,'#344050');
    rect(x,213-val*8.25,16,val*8.25,ink);
  }
  text('BRK',114,211,33,118,brake ? red : '#ee9ea6');
  text('THR',462,211,33,118,throttle ? green : '#96dfc4');
  rect(35,223,159,56,'#182434');
  rect(382,223,159,56,'#182434');
  text(compound+' '+tyre,114,267,45,146,compound==='W' ? '#51b7ff' : COMPOUNDS[compound]?.color || ice);
  text('DRS',288,269,37,119,drs===2 ? green : drs ? '#49d9ff' : '#788a9a');
  text(charge==null ? '–' : 'E '+charge+'%',462,267,45,146,deploying ? green : amber);
  if (charge!=null) rect(382,279,159*charge/100,6,deploying ? green : amber);
  rect(35,296,506,79,'#142131');
  text(lap,157,355,60,225);
  const delta = /^[+-]/.test(status);
  if (warning) rect(282,296,259,79,amber);
  text(warning || (delta ? status : lap===data.session ? 'Cinderlark Redshift' : data.session),411,355,56,240,
    warning ? '#16150d' : !delta ? ice : status.startsWith('-') ? green : '#ff6b60');
}
