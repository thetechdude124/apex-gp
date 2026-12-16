import { COMPOUNDS } from '../../../sim/physics.js';
export { readings } from '../cockpit/readings.js';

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
    const x = 10 + i * 42;
    if (lit) {
      g.beginPath();
      g.roundRect(x - 3, 3, 38, 28, 9);
      g.fillStyle = color + '48';
      g.fill();
    }
    g.beginPath();
    g.roundRect(x, 6, 32, 22, 7);
    g.fillStyle = lit ? color : '#26313e';
    g.fill();
    if (lit) {
      g.fillStyle = '#ffffff99';
      g.fillRect(x + 6, 9, 20, 4);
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
