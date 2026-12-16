import { COMPOUNDS } from '../../../sim/physics.js';
import { readings } from '../cockpit/readings.js';

// The multifunction display is part of the quick-release wheel on the 07.
// Use the same pedal, gearbox, pit limiter and timing sources as the RSR.
export function wheelData(race, entry, replay = false) {
  const data = readings(race, entry, replay);
  if (replay) return { ...data, clock:'–:––.––', warning:entry.replayPit ? 'PIT' : '' };
  const flag = race.flagAt?.(entry.idx, entry);
  const warning = data.status.startsWith('PIT') ? data.status
    : flag === 'sc' ? 'SAFETY CAR' : flag === 'yellow' ? 'YELLOW'
    : entry.dmg >= .15 ? 'DAMAGE' : data.status === 'INVALID' ? 'INVALID'
    : entry.body.tyreWear >= .7 ? 'TYRE LIFE' : entry.body.warm < .85 ? 'COLD TYRES'
    : entry.pitReq ? 'BOX' : '';
  let clock = 'OUT LAP';
  if (entry.lapStart != null) {
    const t = Math.floor(100 * Math.max(0, race.time - entry.lapStart));
    clock = Math.floor(t/6000) + ':' + String(Math.floor(t/100)%60).padStart(2,'0')
      + '.' + String(t%100).padStart(2,'0');
  }
  return { ...data, clock, warning };
}

export const sample = { gear:4, speed:181, rpm:7540, leds:11, shift:false, throttle:17, brake:0,
  compound:'M', tyre:'93%', session:'P2   L7', clock:'1:21.46', status:'-0.18', warning:'' };

// Cache the three possible light treatments. The shift strip rarely
// changes as quickly as the timer, so avoid 15 shadow blurs per frame.
const strips = new Map();
function strip(mode) {
  if (strips.has(mode)) return strips.get(mode);
  const canvas=document.createElement('canvas');
  canvas.width=512; canvas.height=34;
  const g=canvas.getContext('2d');
  g.fillStyle='#030608';g.fillRect(0,0,512,34);
  for(let i=0;i<15;i++) {
    const x=18+34*i;
    const color=mode==='shift'?'#52a4ff':i<5?'#00fb72':i<9?'#ffb500':i<13?'#ff273a':'#37acff';
    if(mode!=='off') {
      g.beginPath();
      g.roundRect(x-15,2,30,28,11);
      g.fillStyle=color+'48';
      g.fill();
    }
    g.beginPath();
    g.roundRect(x-12,5,24,22,9);
    g.fillStyle=mode==='off'?'#242b34':color;
    g.fill();
    if(mode!=='off') {g.fillStyle='#ffffffbb';g.fillRect(x-6,9,12,4);}
  }
  strips.set(mode,canvas);
  return canvas;
}

export function drawWheel(g, data) {
  const {gear,speed,rpm,leds,shift,brake,throttle,compound,tyre,session,status,clock,warning}=data;
  const block=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  const text=(value,x,y,size,maxWidth,color='#f7fcff')=>{
    g.font='bold '+size+'px Arial, sans-serif';
    g.fillStyle=color;
    g.fillText(value,x,y,maxWidth);
  };
  g.textAlign='center';
  block(0,0,512,288,'#030608');
  if (shift) g.drawImage(strip('shift'),0,0);
  else {
    g.drawImage(strip('off'),0,0);
    const width=34*leds;
    if(width) g.drawImage(strip('on'),0,0,width,34,0,0,width,34);
  }
  const ice='#90bed4';
  block(1,34,510,161,'#0a1720');
  block(190,34,132,161,shift?'#0454c9':'#1a2c3d');
  for(const [x,level,color] of [[163,brake,'#ff2542'],[329,throttle,'#16f681']]) {
    block(x,39,20,150,'#304050');
    block(x,189-7.5*level,20,7.5*level,color);
    for(let y=1;y<4;y++) block(x,189-37.5*y,20,2,'#081820a0');
  }
  text('KM/H',82,75,32,145,ice);
  text('RPM',431,75,32,145,ice);
  text(speed,81,171,102,151);
  text(gear,256,177,171,129,shift?'#ffffff':'#ffdf27');
  text(rpm,431,163,79,151);
  block(1,200,256,45,'#15283a');
  block(261,200,250,45,'#15283a');
  text(clock,129,236,41,243);
  text(compound+'  '+tyre,386,236,41,236,COMPOUNDS[compound]?.color);
  if(warning) {
    block(1,247,510,41,'#ffbb1b');
    text(warning,256,281,39,478,'#13120d');
  } else {
    text(session,125,281,38,240,ice);
    text(status || 'DART',387,281,39,230,status ? status[0]==='-'?'#27f986':'#ff606f' : ice);
  }
}
