import { COMPOUNDS } from '../../../sim/physics.js';
import { overPitLimit } from '../../../sim/pit.js';
import { readings } from '../porsche/instruments.js';

// Only use channels provided by the session. Replay frames carry the compound
// and the pedals, but have no lap clock, tyre wear, wheel lock or slip flags.
export function telemetry(race, entry, replay) {
  const data = readings(race, entry, replay);
  const b = entry.body;
  const ticks = !replay && entry.lapStart != null
    ? Math.max(0, Math.floor((race.time - entry.lapStart) * 10)) : null;
  data.time = ticks == null ? '' : Math.floor(ticks / 600) + ':' +
    String(Math.floor(ticks / 10) % 60).padStart(2, '0') + '.' + ticks % 10;
  if (replay) data.status = entry.replayPit ? 'PIT' : '';
  else if (race.pitLimit && overPitLimit(race.T.pit, b.speed()) &&
    (entry.pit ? entry.pit.limiter : race.pitEntryDistance(entry) != null)) data.status = 'SLOW';
  else if (!data.status.startsWith('PIT') && data.status !== 'INVALID') {
    if (b.lockF) data.status = 'LOCK';
    else if (b.spinR) data.status = 'SLIP';
    else if (b.tyreWear >= .9) data.status = 'TYRES';
  }
  data.track = race.wetness > .6 ? 'WET' : race.wetness > .12 ? 'DAMP' : 'DRY';
  return data;
}

// The Bosch layout has a white central gear tile, a high contrast data field
// to either side, a strip of lamps above and coloured status tiles below.
export function drawDisplay(g, data) {
  const {gear,speed,rpm,leds,shift,throttle,brake,session,compound,tyre,status,time} = data;
  const rect = (x,y,w,h,ink) => {
    g.fillStyle = ink;
    g.fillRect(x,y,w,h);
  };
  const text = (value,x,y,size,width,ink='#fff') => {
    g.font = 'bold ' + size + 'px Arial, sans-serif';
    g.fillStyle = ink;
    g.fillText(value,x,y,width);
  };
  g.textAlign = 'center';
  rect(0,0,704,320,'#040609');
  for (let i=0;i<15;i++) {
    const lit = shift || i<leds;
    const ink = shift ? '#4798ff' : i<6 ? '#13f883' : i<10 ? '#ffba00' : '#ff1932';
    const x = 12+i*46;
    rect(x-3,2,41,31,lit ? ink+'4d' : '#12191e');
    rect(x,5,35,24,lit ? ink : '#252d36');
    if (lit) rect(x+4,8,27,6,'#ffffffa0');
  }
  rect(4,39,248,202,'#101821');
  rect(452,39,248,202,'#101821');
  rect(262,39,180,202,shift ? '#1049c6' : '#f4f4ef');
  text(gear,352,219,219,159,shift ? '#fff' : '#080a0e');
  text('KM/H',129,79,36,207,'#b9d6ee');
  text(speed,129,185,129,232);
  text('RPM',576,79,36,207,'#b9d6ee');
  text(rpm,576,178,102,231);
  // Pedals always occupy the same black tracks, including at zero demand.
  for (const [x,label,value,color] of [[5,'BRK',brake,'#ff2442'],[453,'THR',throttle,'#0af294']]) {
    rect(x,199,247,42,'#25313d');
    rect(x+83,202,159,36,'#080c12');
    rect(x+84,203,value*7.85,34,color);
    text(label,x+41,232,35,73,color);
  }
  const delta = /^[-+]/.test(status), warning = status && !delta;
  rect(4,250,235,66,'#20334b');
  rect(247,250,210,66,warning ? '#ad2416' : delta ? (status[0]==='-' ? '#00672b' : '#8b241a') : '#25313a');
  rect(465,250,235,66,'#242932');
  text(time || (session==='REPLAY' ? '–:––.–' : 'OUT LAP'),121,301,54,219);
  text(status || (session.endsWith('OUT') ? data.track : session),352,301,52,196);
  text(compound,502,301,53,57,COMPOUNDS[compound]?.color);
  text(tyre || COMPOUNDS[compound]?.name.toUpperCase() || '',612,301,51,156);
}
