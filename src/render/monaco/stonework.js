// Place du Casino. One atlas for the elevations and balcony grilles. The
// corresponding night map lights rooms behind the glazing, leaving the
// mullions and stonework in shadow.
import * as THREE from 'three';

export const ARCH = 0, ROOM = 1, LOGGIA = 2, BRASSERIE = 3;
export const IRON = 8, BALUSTER = 9, CLOCK = 10, HOTEL = 12, CASINO = 13, CAFE = 14;
export function tile(i) {
  const x = i % 4, y = 3 - Math.floor(i / 4);
  return [x + .006, y + .006, x + .994, y + .994].map(v => v * .25);
}

function paint(lit) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d');
  const cell = i => g.setTransform(1, 0, 0, 1, (i % 4) * 256, Math.floor(i / 4) * 256);
  function rect(col, x, y, w, h) {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  }
  function line(col, width, x, y, u, v) {
    g.strokeStyle = col; g.lineWidth = width;
    g.beginPath(); g.moveTo(x, y); g.lineTo(u, v); g.stroke();
  }
  function circle(col, width, x, y, r, a = 0, b = Math.PI * 2) {
    g.beginPath(); g.arc(x, y, r, a, b);
    if (width) { g.strokeStyle = col; g.lineWidth = width; g.stroke(); }
    else { g.fillStyle = col; g.fill(); }
  }
  function fade(x, y, u, v, ...colours) {
    const grad = g.createLinearGradient(x, y, u, v);
    colours.forEach((c, i) => grad.addColorStop(i / (colours.length - 1), c));
    return grad;
  }
  if (lit) rect('#000', 0, 0, 1024, 1024);
  const cream = '#f4e8d0', gold = '#b69361', iron = '#293032';
  for (let bay = 0; bay < 8; ++bay) {
    cell(bay);
    const mode = bay % 4, round = mode !== ROOM;
    const width = [76, 51, 59, 94][mode], cy = [105, 50, 92, 112][mode];
    const dark = lit ? '#000' : mode === BRASSERIE ? '#205347' : '#67574b';
    if (!lit) {
      rect(mode === LOGGIA ? '#d8b788' : '#dcc9ac', 0, 0, 256, 256);
      for (let y = 0; y < 256; y += 20) {
        rect('#ad977a', 0, y, 256, 1); rect('#f8e7c7', 0, y + 1, 256, 1);
      }
      rect(fade(0, 0, 0, 60, '#786655aa', '#78665500'), 0, 0, 256, 60);
      if (round) {
        for (const [r, c, l] of [[18, '#947458', 7], [12, cream, 11], [6, '#cbb28c', 5], [3, '#fff4df', 3]])
          circle(c, l, 128, cy, width + r, Math.PI, 2 * Math.PI);
        for (let j = 0; j <= 20; j++) {
          const a = j * Math.PI / 20, x = Math.cos(a), y = -Math.sin(a);
          line(j === 10 ? gold : '#b39973', j === 10 ? 18 : 2,
            128 + x * width, cy + y * width, 128 + x * (width + 19), cy + y * (width + 19));
        }
      } else {
        rect('#8d7155', 46, 28, 164, 22); rect(cream, 44, 23, 168, 13);
        rect('#b69a79', 52, 36, 152, 5);
      }
      for (const s of [-1, 1]) {
        const x = 118 + s * (width + 11);
        rect(fade(x, 0, x + 21, 0, '#fff3dc', '#ab9072'), x, cy, 21, 236 - cy);
        rect('#fff0d7', s < 0 ? 0 : 237, 0, 19, 256);
        rect('#947757', s < 0 ? 19 : 234, 0, 3, 256);
        rect(cream, 105 + s * (width + 13), cy - 2, 46, 7);
      }
      rect('#a88a65', 26, 237, 204, 12); rect(cream, 21, 234, 214, 8);
    }
    // Recesses, transoms, fanlights and folded curtains.
    g.save();
    g.beginPath();
    if (round) g.arc(128, cy, width, Math.PI, 2 * Math.PI);
    else { g.moveTo(128 - width, cy); g.lineTo(128 + width, cy); }
    g.lineTo(128 + width, 235); g.lineTo(128 - width, 235); g.closePath(); g.clip();
    const warm = [0, 3, 6, 5].includes(bay);
    rect(lit ? (warm ? fade(0, 20, 0, 215, '#a9581d', '#ffbf72', '#7a4427') : '#000')
      : fade(0, 15, 0, 235, '#748997', '#36464d', '#171f21', '#595e5f'), 0, 0, 256, 256);
    if (!lit) {
      for (let j = 0; j < 10; j++) {
        const x = 29 + j * 21, y = 94 + 8 * (j % 3) + 4 * (j * bay % 7);
        rect('#cedddd20', x, y, 21, 190);
        for (let k = y + 6; k < 250; k += 25) rect('#102f4130', x + 4, k, 9, 17);
      }
      if (mode === ROOM || mode === LOGGIA) for (const s of [-1, 1]) {
        const w = bay < 4 ? 17 : 37;
        for (let j = 0; j < w; j += 6) rect(j % 12 ? '#f2e8ce88' : '#b7a88e88', 125 + s * (width - j), 0, 6, 255);
      }
      rect(fade(128 - width, 0, 146 - width, 0, '#161811bb', '#16181100'), 0, 0, 256, 256);
    }
    if (round) for (let j = 0; j < 9; j++) {
      const a = j * Math.PI / 8;
      line(dark, 3, 128, cy, 128 + Math.cos(a) * width, cy - Math.sin(a) * width);
    }
    const trim = lit ? '#000' : mode === ROOM ? '#e4d1b9' : mode === BRASSERIE ? '#649389' : '#b89965';
    for (const y of [cy, cy + (235 - cy) * .33, cy + (235 - cy) * .72]) {
      rect(dark, 0, y, 256, 5); rect(trim, 0, y, 256, 2);
    }
    for (let i = -2; i <= 2; i++) {
      rect(dark, 125 + width * i / 2, cy, 6, 248); rect(trim, 125 + width * i / 2, cy, 3, 248);
    }
    g.restore();
  }
  if (!lit) {
    cell(IRON);
    for (let i = 0; i <= 8; i++) {
      const x = i * 32;
      rect(iron, x - 2, 10, 4, 236);
      for (const y of [45, 210]) circle(iron, 3, x + 16, y, 14);
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(x, 127); g.quadraticCurveTo(x + 32, 127 + s * 32, x, 127 + s * 68);
        g.strokeStyle = iron; g.lineWidth = 4; g.stroke();
      }
    }
    rect(iron, 0, 0, 256, 16); rect(iron, 0, 240, 256, 16);
    cell(BALUSTER);
    for (let x = 16; x < 256; x += 32) {
      for (let y = 0; y < 256; y += 2) {
        const w = 8 + 5 * Math.pow(Math.sin(y / 31), 2);
        rect(fade(x - w, 0, x + w, 0, '#b79f82', cream, '#92795e'), x - w, y, w * 2, 2);
      }
      for (const y of [48, 182]) rect('#af9374', x - 14, y, 28, 8);
    }
    for (const y of [0, 211]) rect(fade(0, y, 0, y + 45, cream, '#b89e81'), 0, y, 256, 45);
    cell(CLOCK);
    circle(gold, 0, 128, 128, 127); circle(cream, 0, 128, 128, 115);
    for (let i = 0; i < 60; i++) {
      const t = i * Math.PI / 30, a = i % 5 ? 98 : 83;
      line(iron, i % 5 ? 2 : 7, 128 + a * Math.cos(t), 128 + a * Math.sin(t),
        128 + 106 * Math.cos(t), 128 + 106 * Math.sin(t));
    }
    line(iron, 8, 128, 128, 179, 164); line(iron, 5, 128, 128, 128, 37);
    circle(gold, 0, 128, 128, 10);
  }
  for (const [i, name, fill] of [[HOTEL, 'HÔTEL DE PARIS', '#482c20'], [CASINO, 'C A S I N O', '#613522'], [CAFE, 'Café de Paris', '#164a40']]) {
    cell(i);
    rect(lit ? '#000' : fill, 0, 0, 256, 256);
    g.fillStyle = lit ? '#c89051' : '#f2db9b';
    g.fillRect(0, 12, 256, 5); g.fillRect(0, 239, 256, 5);
    g.save(); g.scale(1, 6);
    g.font = (i === CAFE ? 'italic bold 32px' : 'bold 25px') + ' serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 128, 22, 230); g.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
}

export function stonework(night) {
  return new THREE.MeshLambertMaterial({
    map: paint(false), alphaTest: .36, vertexColors: true, side: THREE.DoubleSide,
    ...night && { emissiveMap: paint(true), emissive: 0xffefd2, emissiveIntensity: .9 },
  });
}
