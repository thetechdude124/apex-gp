import { COMPOUNDS } from '../../../sim/physics.js';
import { clamp } from '../surfaces.js';
import { readings } from '../cockpit/readings.js';

function lapTime(t) {
  const tenths = Math.max(0, Math.floor(t * 10));
  return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2,'0') + '.' + tenths % 10;
}

// The recorder retains gears, controls and compound but no battery, tyre
// wear, timing or race-control history. Never show the live car's values over it.
export function telemetry(race, entry, replay) {
  const b = entry.body, d = readings(race, entry, replay);
  const flag = replay ? null : race.flagAt(entry.idx, entry);
  const pit = d.status.startsWith('PIT');
  const warning = flag === 'sc' ? 'SAFETY CAR' : flag === 'yellow' ? 'YELLOW' : pit ? d.status
    : d.status === 'INVALID' ? d.status : replay ? '' : b.tyreWear >= .85 ? 'TYRES'
    : b.lockF ? 'LOCK' : b.spinR ? 'SLIP' : entry.dmg > .15 ? 'DAMAGE' : b.ers < .05*b.p.ersCap ? 'LOW ERS' : '';
  const time = replay ? 'REPLAY' : entry.lapStart == null ? 'OUT LAP' : lapTime(race.time - entry.lapStart);
  const charge = replay ? '–' : Math.round(100 * clamp(b.ers / b.p.ersCap)) + '%';
  const shift = d.shift || pit;
  const delta = /^[+-]/.test(d.status);
  const energy = replay ? null : (Math.max(0,b.ers)/1e6).toFixed(2)+' MJ';
  const flow = b.deploying ? 'DEPLOY' : b.harvest > 0 ? 'REGEN' : 'BATTERY';
  const title = warning || (replay ? 'REPLAY' : delta ? 'LAP DELTA' : flow);
  const value = warning || replay ? d.speed+' km/h' : delta ? d.status : energy;
  return {
    ...d, time, charge, warning, title, value, leds:Math.round(12 * clamp((b.rpm/b.p.rpmMax - .61) / .34)),
    shift, flash:shift && Math.floor(race.time * (pit ? 5 : 9)) % 2 === 0,
  };
}

export const parked = {
  gear:5, speed:232, rpm:7920, leds:10, shift:false, flash:false,
  throttle:20, brake:0, compound:'M', tyre:'93%', charge:'81%',
  time:'1:33.6', title:'LAP DELTA', value:'-0.24', warning:'',
};

const white='#f5faff', grey='#a9c6e0', green='#35ff9b', amber='#ffce32', red='#ff4351';
function writer(g) {
  g.textAlign='center';
  g.textBaseline='middle';
  return (text,x,y,size,width,ink=white)=>{
    g.fillStyle=ink;
    g.font='bold '+size+'px Arial, sans-serif';
    g.fillText(text,x,y,width);
  };
}

// The side scales are live pedal traces. Keep them outside the digit
// columns so full pressure never changes the contrast behind a number.
export function drawWheel(g,d) {
  const text=writer(g);
  g.fillStyle='#040a10'; g.fillRect(0,0,512,320);
  g.fillStyle=d.shift ? '#073eb4' : '#142335'; g.fillRect(189,0,134,195);
  g.fillStyle='#172635'; g.fillRect(0,201,512,119);
  for(const x of [190,356]) { g.fillStyle='#3f586a'; g.fillRect(x,210,3,102); }
  for(const [x,amount,ink] of [[2,d.brake,red],[490,d.throttle,green]]) {
    g.fillStyle='#2b3b4b'; g.fillRect(x,2,20,192);
    g.fillStyle=ink; g.fillRect(x,194-amount*9.6,20,amount*9.6);
  }
  text('KM/H',105,36,37,144,grey);
  text(d.speed,105,130,112,151);
  text(d.gear,256,112,211,125,d.shift ? white : amber);
  text('RPM',406,36,37,140,grey);
  text(d.rpm,406,129,92,151);
  text('LAP',95,230,32,150,grey);
  text(d.time,95,282,54,176);
  text('TYRE',273,230,32,148,grey);
  text(d.compound+' '+d.tyre,273,282,54,146,d.compound==='W' ? '#75bcff' : COMPOUNDS[d.compound]?.color ?? white);
  text('ERS',433,230,32,132,grey);
  text(d.charge,433,282,54,134,'#62f0fd');
}

// A second, fixed race-control panel remains upright through hairpins.
export function drawStatus(g,d) {
  const text=writer(g);
  g.fillStyle='#05090d'; g.fillRect(0,0,360,156);
  g.fillStyle=d.warning ? amber : '#172633'; g.fillRect(0,0,360,59);
  text(d.title,180,33,49,340,d.warning?'#11151b':white);
  const ink=d.value.startsWith('-') ? green : d.value.startsWith('+') ? red
    : d.title==='REGEN' ? green : d.title==='DEPLOY' ? '#63ddff' : white;
  text(d.value,180,114,92,335,ink);
}

// A smoked curved lens and a bright core. Upload only on a light change.
export function drawLights(g,d) {
  g.clearRect(0,0,512,80);
  for(let i=0;i<12;i++) {
    const x=25+i*42, y=25+26*((i-5.5)/5.5)**2;
    const lit=d.shift ? d.flash : i<d.leds;
    const color=d.shift ? '#3689ff' : i<5 ? '#00ff67' : i<8 ? '#ffbc06' : '#ff0d24';
    const lens=g.createRadialGradient(x,y-3,1,x,y,19);
    lens.addColorStop(0,lit?'#ffffff':'#5c6974');
    lens.addColorStop(.45,lit?color:'#273440');
    lens.addColorStop(.82,lit?color:'#141a20');
    lens.addColorStop(1,'#07090a');
    g.fillStyle=lens; g.beginPath(); g.arc(x,y,19,0,Math.PI*2); g.fill();
  }
}
