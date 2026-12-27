// Portier and the buildings straddling Boulevard Louis II. Hand-fitted to
// the street layout and simplified outer rings from © OpenStreetMap
// contributors, Monaco 2021 extract (https://www.openstreetmap.org/copyright).
import * as THREE from 'three';
import { lin } from '../batch.js';
import { cnv, canvasTex, rng } from '../scenery_textures.js';
import { crowdStrips } from '../venue_textures.js';

const ivory = lin('#f2ecde'), cream = lin('#f4dcb9'), trim = lin('#deded2'), slate = lin('#33404b');
const bronze = lin('#a7824f'), green = lin('#426733'), red = lin('#c6253c'), pool = lin('#3bc6c8');
const frame = (x, y, h, yaw) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, h, -y);

// Glazed doors, linen curtains and half-drawn shutters. A separate night
// mask allows the rooms to light up when the session runs into the evening.
function roomTexture(night) {
  const [c, g] = cnv(1024, 512), R = rng(886);
  const [e, lit] = night ? cnv(1024, 512) : [];
  for (let y = 0; y < 512; y += 128) for (let x = 0; x < 1024; x += 128) {
    const open = 8 + R() ** 2 * 48, blind = R() > .76 ? R() * 96 : 0;
    const lamp = night && R() < .54;
    for (const ctx of lamp ? [g, lit] : [g]) {
      const light = ctx === lit;
      const reflection = ctx.createLinearGradient(x + 25, y, x + 40, y + 128);
      for (const [f, day, dusk] of [[0, '#36404c', '#8e6442'], [.21, '#7793aa', '#ffdb8f'],
        [.53, '#546c79', '#e0ad68'], [.58, '#394856', '#87583c'], [1, '#1a2531', '#351512']]) {
        reflection.addColorStop(f, light ? dusk : day);
      }
      ctx.fillStyle = reflection; ctx.fillRect(x, y, 128, 128);
      ctx.fillStyle = light ? '#423021' : '#c7c2b5';
      for (let i = 0; i < open; i += 2) {
        ctx.globalAlpha = .49 + .34 * Math.sin(i * 1.9);
        for (const side of [i, 126 - i]) ctx.fillRect(x + side, y, 2, 115);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = light ? '#24180f' : '#9b978b';
      ctx.fillRect(x, y, 128, blind);
      for (let j = 1; j < blind; j += 3) {
        ctx.fillStyle = '#15181358'; ctx.fillRect(x, y + j, 128, 1);
      }
      ctx.fillStyle = light ? '#000' : '#222426';
      for (const u of [0, 62, 125]) ctx.fillRect(x + u, y, 4, 127);
      ctx.fillRect(x, y + 112, 128, 16);
      ctx.fillStyle = light ? '#000' : '#bdc0bc';
      ctx.fillRect(x + 63, y, 1, 112); ctx.fillRect(x, y + 4, 128, 2);
      const shade = ctx.createLinearGradient(0, y, 0, y + 57);
      shade.addColorStop(0, '#091117ba'); shade.addColorStop(1, '#09111700');
      ctx.fillStyle = shade; ctx.fillRect(x, y, 128, 57);
    }
  }
  return new THREE.MeshStandardMaterial({
    map: canvasTex(c, { repeat: true }), vertexColors: true, roughness: .39, metalness: .25,
    ...(night ? { emissiveMap: canvasTex(e, { repeat: true }), emissive: 0xfff9e7, emissiveIntensity: .86 } : {}),
  });
}

function floorSlab(B, mat, footprint, h, color) {
  const cap = new THREE.ShapeGeometry(new THREE.Shape(footprint.map(([x, y]) => new THREE.Vector2(x, y))));
  cap.rotateX(-Math.PI / 2).translate(0, h, 0);
  B.setFrame(null).geo(mat, cap, null, color);
  cap.dispose();
}

function guests(B, m, w, h, z, R) {
  const row = Math.floor(R() * 4) * .25, u = R();
  B.quad(m.crowd, [-w / 2, h, z], [w / 2, h, z], [w / 2, h + 1.23, z], [-w / 2, h + 1.23, z],
    { uv: [u, row + .002, u + w / 17, row + .248] });
}

// Sweep each stepped frontage, with local +Z pointing outside. The slab,
// spectators and rail are separate so the parapet occludes the crowd as
// a car passes underneath the balconies.
function building(B, m, footprint, base, floors, pitch, options) {
  const { color, balcony = 1.6, foundation = null, terraces = [], roof = trim } = options;
  const R = rng(Math.round(footprint[0][0])), top = floors * pitch;
  const points = footprint.map(([x, y]) => new THREE.Vector2(x, y));
  const ring = THREE.ShapeUtils.isClockWise(points) ? footprint.slice().reverse() : footprint;
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i], [xx, yy] = ring[(i + 1) % ring.length];
    const w = Math.hypot(xx - x, yy - y), n = Math.max(1, Math.round(w / 4.1));
    const show = terraces.includes(i), deep = balcony > 1 && w > 6;
    B.setFrame(frame((x + xx) / 2, (y + yy) / 2, base, Math.atan2(yy - y, xx - x)));
    if (foundation !== null) B.box(m.stone, w, base - foundation, .35, 0, (foundation - base) / 2, -.17, { color });
    const a = Math.floor(R() * 8) / 8, b = Math.floor(R() * 4) / 4;
    B.quad(m.glass, [-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, top, 0], [-w / 2, top, 0],
      { uv: [a, b, a + n / 8, b + floors / 4] });
    for (let j = 0; j <= floors; j++) {
      const h = pitch * j, overhang = balcony + (j === floors ? .32 : 0);
      B.box(m.trim, w + .34, j === floors ? .46 : .33, overhang + .45, 0, h, overhang / 2 - .16, { color });
      if (deep) {
        B.box(m.trim, w + .13, .68, .17, 0, h + .48, balcony - .05, { color });
        B.box(m.trim, w + .15, .08, .16, 0, h + 1.04, balcony, { color: slate });
        if (show && (j === floors || R() > .57)) guests(B, m, w - .6, h + .72, balcony - .54, R);
      }
    }
    for (let j = 0; j < n; j++) {
      const d = deep && (j === 0 || j % 2 === 0) ? balcony : .24;
      B.box(m.trim, j ? .17 : .38, top + .8, d, w * (j / n - .5), top / 2 + .29, d / 2, { color });
    }
    if (show && deep) {
      for (let j = 1; j <= floors; j++) if (R() > .29) {
        const x = (.5 - R()) * (w - 3), h = j * pitch + 1.05;
        for (const [k, tone] of [[0, red], [1, ivory]]) {
          B.box(m.trim, 1.65, .52, .04, x, h - k * .52 - .26, balcony + .11, { color: tone });
        }
      }
    }
  }
  floorSlab(B, m.trim, ring, base, slate);
  floorSlab(B, m.trim, ring, base + top, roof);
  return base + top;
}

// The hotel's porte-cochère faces the outside of the hairpin on the
// street above the tunnel.
function portico(B, m, T) {
  const h = T.h[Math.round(1254 / T.ds)];
  B.setFrame(frame(782, 1113, h, Math.PI - .08));
  B.box(m.stone, 38, 6.8, 19, 0, -3.59, 2.5, { color: trim });
  B.box(m.trim, 33, .72, 14, 0, 4.75, 4, { color: ivory });
  B.box(m.trim, 33.2, .18, 14.05, 0, 4.48, 4.04, { color: bronze });
  B.box(m.trim, 32, .94, 1, 0, 5.51, 10.42, { color: slate });
  B.quad(m.sign, [-5, 4.56, 11.13], [5, 4.56, 11.13], [5, 6.03, 11.13], [-5, 6.03, 11.13],
    { uv: [0, .004, 1, .246] });
  for (const x of [-15, -8, 8, 15]) {
    B.tube(m.trim, [x, -.3, 8.5], [x, 4.47, 8.5], .38, 10, { color: ivory });
    B.tube(m.trim, [x, 3.84, 8.5], [x, 4.5, 8.5], .45, 10, { color: bronze, r1: .96 });
    B.box(m.trim, 4.9, .85, 1, x * .86, .2, 10.6, { color: trim });
    B.box(m.trim, 4.8, .67, .93, x * .86, .95, 10.61, { color: green });
  }
  for (let x = -14; x <= 14; x += 2) {
    B.box(m.light, .31, .05, .31, x, 4.36, 5.65, { color: [1.1, .93, .69] });
    B.box(m.trim, .18, 2.42, .18, x, 6.25, 9.19, { color: ivory });
  }
  B.box(m.trim, 29, .22, 8.6, 0, 7.56, 5.36, { color: ivory });
  guests(B, m, 28.9, 5.55, 9.45, rng(44));
  B.setFrame(null);
}

function sunDeck(B, m, h) {
  B.setFrame(frame(823, 1117, h, .91));
  B.box(m.trim, 32, .15, 25, 0, .09, 0, { color: lin('#d8ae84') });
  B.box(m.trim, 22, .25, 10, 0, .27, 0, { color: ivory });
  B.box(m.trim, 21, .14, 9, 0, .35, 0, { color: pool });
  for (const sign of [-1, 1]) {
    for (let x = -12; x < 12; x += 1.7) {
      B.box(m.trim, .94, .32, 2.16, x, .33, 7.6 * sign, { color: ivory });
      B.box(m.trim, .94, .17, .74, x, .62, 8.34 * sign, { color: ivory, rx: -.41 * sign });
    }
    for (const x of [-10, -5, 0, 5, 10]) {
      B.tube(m.trim, [x, .15, sign * 9], [x, 2.77, sign * 9], .055, 5, { color: bronze });
      B.tube(m.trim, [x, 2.26, sign * 9], [x, 2.81, sign * 9], 2, 8, { r1: .04, color: ivory });
    }
  }
  B.setFrame(null);
}

function gardens(B, m, x, y, h, yaw, width) {
  B.setFrame(frame(x, y, h, yaw));
  const R = rng(x), crown = new THREE.IcosahedronGeometry(1, 0);
  B.box(m.trim, width, .33, 9, 0, .25, 0, { color: lin('#8f9650') });
  B.box(m.trim, width, .64, .3, 0, .3, 4.5, { color: trim });
  for (let k = 1; k < width - 1; k += 1 + R() * 1.3) {
    const u = k - width / 2, z = R() * 6 - 3, height = 1 + R() ** 2 * 4;
    const matrix = new THREE.Matrix4().makeScale(1.4, height, 1.4).setPosition(u, .2 + height * .7, z);
    B.geo(m.trim, crown, matrix, R() < .5 ? green : lin('#64843e'));
  }
  crown.dispose();
  B.setFrame(null);
}

export function buildWaterfrontHotels(B, m, T, deck, night) {
  m.glass = roomTexture(night);
  m.crowd = new THREE.MeshLambertMaterial({
    map: crowdStrips(), side: THREE.DoubleSide, alphaTest: .43, vertexColors: true,
  });

  // Sardanapale. Its projecting balconies look down on the descent from
  // the hairpin and the short straight between the two Portier bends.
  const sardanapale = building(B, m, [[777, 1176], [788, 1176], [785, 1212], [772, 1211],
    [770, 1201], [768, 1199], [769, 1188], [773, 1186]], 19.6, 8, 3.12,
  { color: cream, foundation: 9, terraces: [0, 2, 4, 5, 7], roof: lin('#b68665') });
  B.box(m.trim, 10, 2.3, 15, 778, sardanapale + 1, -1197, { color: cream, ry: -.08 });
  gardens(B, m, 778, 1183, sardanapale, -.08, 9);

  // Curved glass prow of the old Ni Box, on the inside of Portier.
  const niBox = building(B, m, [[812, 1175], [816, 1170], [824, 1181], [827, 1195], [827, 1207],
    [825, 1215], [820, 1222], [815, 1224]], 14, 3, 4.1,
  { color: trim, balcony: .48, foundation: 6, roof: slate });
  gardens(B, m, 819, 1198, niBox, 1.5, 28);

  // Fairmont's saw-tooth sea front, rooftop pool and restaurant terrace.
  const fairmont = building(B, m, [[796, 1111], [772, 1114], [757, 1093], [762, 1044],
    [790, 1020], [780, 997], [748, 985], [756, 964], [792, 959], [828, 1004],
    [821, 1020], [845, 1050], [838, 1068], [854, 1091], [848, 1107], [859, 1121],
    [846, 1151], [832, 1153]], deck, 6, 3.25,
  { color: ivory, terraces: [0, 1, 16, 17], roof: lin('#caba9b') });
  portico(B, m, T);
  sunDeck(B, m, fairmont);
  gardens(B, m, 801, 1112, fairmont, .93, 24);
  gardens(B, m, 779, 1106, fairmont, -.12, 22);
  gardens(B, m, 803, 998, fairmont, .92, 47);
  building(B, m, [[774, 1060], [801, 1038], [814, 1053], [794, 1089], [775, 1087]],
    fairmont, 1, 3.9, { color: ivory, balcony: .56, roof: lin('#93a492') });
  // Marine pilings under the cantilevered sea side leave the gallery
  // apertures clear. The mountain side bears on the plateau.
  for (const [x, y] of [[783, 1109], [800, 1102], [809, 1118], [845, 1104],
    [841, 1085], [835, 1052], [820, 1003], [803, 984], [773, 998], [783, 1055]]) {
    B.box(m.stone, 2.3, deck + 1, 2.3, x, (deck - 1) / 2, -y, { color: trim });
  }

  // The Auditorium sits outboard of the last bend. Above the road the
  // stepped apartment terraces of Monte Carlo Star carry a roof garden.
  const hall = building(B, m, [[754, 878], [774, 879], [807, 922], [793, 950],
    [779, 953], [753, 915], [748, 891]], 4, 3, 4.3,
  { color: cream, balcony: .7, foundation: -1, roof: lin('#cdab93') });
  B.box(m.trim, 42, 3.32, 28, 777, hall + 1.6, -914, { color: cream, ry: .97 });
  gardens(B, m, 793, 931, hall, 1.9, 15);
  const star = building(B, m, [[647, 857], [683, 856], [716, 861], [739, 895],
    [731, 911], [759, 950], [737, 976], [701, 933], [639, 889]], deck, 5, 3.65,
  { color: trim, balcony: 2.2, terraces: [0, 8], roof: lin('#acb69a') });
  for (const [x, y, angle, width] of [[683, 905, .6, 75], [722, 899, 1, 39], [735, 949, .95, 38]]) {
    gardens(B, m, x, y, star, angle, width);
  }
  for (const [x, y] of [[660, 880], [690, 866], [716, 886], [733, 894], [711, 921], [729, 935]]) {
    B.box(m.stone, 4, deck + 1, 4, x, (deck - 1) / 2, -y, { color: trim, ry: .64 });
  }
}
