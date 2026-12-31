import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { foliageLight, foliageMaterial, treeGeometry } from '../nature.js';
import { canvasTex, cnv, rng, treeAtlas } from '../scenery_textures.js';
import { casinoSquare, plazaFrame } from './square.js';
import { relief } from './landscape.js';
import { buildTunnel } from './tunnel.js';

export function buildLandmarks(root, T, night, ground) {
  casinoSquare(root, night);
  gardens(root, T, ground);
  buildTunnel(root, T, night);
}

export function gardens(root, T, ground = relief(T)) {
  const B = new Batch(), random = rng(1948);
  const solid = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const stone = lin(0xcab69b), terracotta = lin(0xa56346), earth = lin(0x524133);
  const leaves = lin(0x536b2e), grass = lin(0x738a42);
  const flowers = [0xdf434c, 0xfff3d8, 0xb12047].map(lin);
  const trees = new Map(), frame = plazaFrame();
  function tree(kind, x, y, h, height, width) {
    if (!trees.has(kind)) {
      const material = foliageMaterial(treeAtlas(kind).map, { sway: 0 });
      material.alphaToCoverage = false;
      trees.set(kind, { geometry: treeGeometry(1, 1, kind), material });
    }
    const { geometry, material } = trees.get(kind);
    const m = new THREE.Matrix4().makeRotationY(random() * Math.PI);
    m.scale(new THREE.Vector3(width, height, width)).setPosition(x, h, -y);
    const tint = .75 + .32 * random();
    B.geo(material, geometry, m, [tint, tint, tint * .93]);
  }

  // The hairpin and square palms pass close to the camera. A single
  // ringed trunk carries three whorls of bent fronds. Each leaflet is
  // painted on the blade instead of adding hundreds of tiny triangles.
  const [blade, brush] = cnv(128, 256);
  const seed = rng(1933);
  for (let s = 0; s < 2; ++s) {
    const sign = s ? 1 : -1;
    for (let i = 0; i < 58; ++i) {
      const y = 44 + 3.6 * i;
      const length = (21 + 35 * Math.sin(i * .058)) * (.84 + seed() * .24);
      brush.strokeStyle = ['#74913e', '#70934b', '#829744', '#426731'][Math.floor(seed() * 4)];
      brush.lineWidth = 2 + seed() * 3;
      brush.beginPath();
      brush.moveTo(64, y);
      brush.quadraticCurveTo(64 + sign * length * .72, y - 8, 64 + sign * length, y - 11 - seed() * 26);
      brush.stroke();
    }
  }
  brush.fillStyle = '#839454';
  brush.fillRect(62, 21, 4, 235);
  const frond = new THREE.MeshLambertMaterial({
    map: canvasTex(blade), vertexColors: true, alphaTest: .32, side: THREE.DoubleSide,
  });
  const bark = [lin(0x87715b), lin(0x6f5942)];
  const crown = [lin(0xced3a7), lin(0xe0eac2), lin(0xfff7cf)];
  function palm(x, y, h, height, width) {
    const top = h + height * .68, lean = Math.sin(x) * .36;
    for (let n = 0; n < 16; ++n) {
      const p = t => [x + lean * t, h + (top - h) * t, -y];
      B.tube(solid, p(n / 16), p((n + 1) / 16), .29 - .006 * n, 7,
        { color: bark[n % 2], r1: .32 - .006 * n });
    }
    for (let i = 0; i < 28; i++) {
      const angle = i * 2.4, c = Math.cos(angle), s = Math.sin(angle);
      const tier = i % 3, radius = width * (.46 - .11 * tier) * (.87 + .28 * seed());
      const lift = 1.27 + seed() + 1.15 * tier, drop = 3.5 - .61 * tier;
      const color = crown[tier];
      const point = (t, sign) => {
        const w = sign * (.34 + .42 * Math.sin(t * Math.PI));
        return [x + lean + radius * t * c - s * w, top + t * (lift - t * drop), -y + radius * t * s + c * w];
      };
      for (let j = 0; j < 4; j++) {
        const a = j * .25, b = a + .25;
        B.quad(frond, point(a, -1), point(a, 1), point(b, 1), point(b, -1), { color, uv: [0, a, 1, b] });
      }
    }
  }

  // Flowering borders on the plaza and hairpin. Layer the flowering stems
  // around a solid mass so the planting also reads in the overhead camera.
  const [canvas, g] = cnv(256, 128);
  for (let j = 0; j < 1800; ++j) {
    const x = random() * 256, y = 9 + 118 * Math.sqrt(random());
    g.fillStyle = random() > .42 ? '#596e27' : '#365523';
    g.beginPath(); g.ellipse(x, y, 5, 2.7, random() * Math.PI, 0, 7); g.fill();
  }
  for (let j = 0; j < 230; ++j) {
    const x = random() * 256, y = 7 + 78 * random();
    g.fillStyle = random() > .5 ? '#fcfcec' : '#f1ddc6';
    for (let i = 0; i < 3; i++) {
      g.beginPath(); g.arc(x + 3 * Math.sin(2.09 * i), y + 3 * Math.cos(2.09 * i), 2.76, 0, 7); g.fill();
    }
  }
  const border = new THREE.MeshLambertMaterial({ map: canvasTex(canvas), vertexColors: true, alphaTest: .47, side: THREE.DoubleSide });
  function flowerBox(x, y, h, r, color) {
    B.tube(solid, [x, h, -y], [x, h + .35, -y], r * .85, 10, { r1: r, color: terracotta });
    B.tube(solid, [x, h + .34, -y], [x, h + .55, -y], r, 10, { r1: .01, color: leaves });
    for (let j = 0; j < 3; j++) {
      const a = j * Math.PI / 3, u = r * Math.cos(a), v = r * Math.sin(a);
      B.quad(border, [x - u, h + .29, -y - v], [x + u, h + .29, -y + v],
        [x + u, h + .93, -y + v], [x - u, h + .93, -y - v], { color });
    }
  }
  for (const x of [-7, 17]) for (let z = -4; z <= 31; z += 8.4) {
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(frame);
    palm(p.x, -p.z, p.y, 10 + 4 * random(), 7 + 1.5 * random());
    flowerBox(p.x, -p.z, p.y, 1.37, x < 0 ? flowers[1] : flowers[0]);
  }
  // The inside of the Loews hairpin is a narrow, elevated garden. The
  // returning road is more than eight metres lower than the approach where
  // the two run alongside one another, so the retaining wall grows downhill.
  const rim = [
    [745, 1192, 31.38], [748.1, 1186, 30.98], [754.9, 1176.8, 30.35],
    [762.2, 1166.8, 29.45], [766.6, 1159.6, 28.66], [770.5, 1151.8, 28.06],
    [773.4, 1145.4, 27.89], [775.7, 1143.6, 27.77], [778.4, 1144.3, 27.67],
    [780.7, 1146.8, 27.62], [780.7, 1149.2, 27.66], [779.8, 1150.8, 27.69],
    [774.4, 1155.4, 27.95], [768.1, 1161.6, 28.52], [762.6, 1168, 29.18],
    [755.4, 1178.1, 30.22], [748.5, 1188.9, 31.04], [746.5, 1193, 31.35],
  ];
  const p = ([x, y, h], offset = 0) => [x, h + offset, -y];
  const shape = rim.map(([x, y]) => new THREE.Vector2(x, -y));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(shape, [])) {
    B.quad(solid, p(rim[a]), p(rim[b]), p(rim[c]), p(rim[c]), { color: grass });
  }
  for (let j = 0; j < rim.length; ++j) {
    const a = rim[j], b = rim[(j + 1) % rim.length];
    B.quad(solid, p(a, -11), p(b, -11), p(b), p(a), { color: stone });
    B.beam(solid, p(a), p(b), .27, { color: earth });
    B.beam(solid, p(a, -.35), p(b, -.35), .17, { color: stone });
  }
  for (const [x, y, h, size] of [[776.6, 1148.2, 27.55, 10.6], [770.9, 1154.5, 27.87, 8.2],
    [763.4, 1166.1, 29.12, 13.8], [752.2, 1182.7, 30.57, 11.3]]) palm(x, y, h, size, 8.35);
  for (let j = 0; j < 14; j++) {
    const t = j * Math.PI / 7;
    flowerBox(776.6 + 3.15 * Math.cos(t), 1148.1 + 3.13 * Math.sin(t), 27.73, .69, flowers[j % 2]);
  }
  for (let j = 0; j < 14; j++) {
    flowerBox(772 - j * 1.6, 1154 + j * 2.27, 28 + j * .219, .69, flowers[j % 3]);
  }
  for (const [x, y, h] of [[797, 1152, 25.35], [794, 1140, 25.65], [787, 1129, 26.15]]) {
    B.tube(solid, [x, h - 8, -y], [x, h + .1, -y], 1.7, 12, { color: stone });
    palm(x, y, h, 13.8, 8.7);
    flowerBox(x, y, h, 1.8, flowers[0]);
  }

  // Boulingrins, Petite Afrique and the sloping garden between the descent
  // to Mirabeau and the outside of the hairpin. Vary the crowns in groups,
  // preserving the gap over the track even at the closest point.
  const { surface, nearest } = ground;
  function grove(x, y, radius, count) {
    for (let j = 0; j < count; j++) {
      const kind = ['umbrella', 'palm', 'oak', 'oak', 'cypress'][j % 5];
      const t = random() * Math.PI * 2, d = Math.sqrt(random()) * radius;
      const u = x + d * Math.cos(t), v = y + d * Math.sin(t);
      const { i, d: clearance } = nearest(u, v);
      if (clearance < Math.max(13, T.wallL[i] + 5, T.wallR[i] + 5)) continue;
      const base = surface(u, v);
      if (base < 23) continue;
      tree(kind, u, v, base - 2, 11 + random() * 12, kind === 'cypress' ? 5.5 : 8 + random() * 7);
    }
  }
  for (const group of [[526, 1113, 30, 23], [547, 1153, 36, 30], [577, 1123, 19, 12],
    [684, 1146, 26, 20], [704, 1181, 34, 34], [734, 1151, 23, 24],
    [653, 932, 17, 12], [701, 980, 21, 10], [709, 1206, 16, 13]]) grove(...group);
  // Follow the tip of the Jardins du Café de Paris inside Mirabeau.
  for (let i = 0; i <= 18; i++) {
    const t = i*Math.PI/18;
    const x = 710.5 + 10.5*Math.cos(t), y = 1213 + 10*Math.sin(t) + 3*Math.cos(t);
    const h = surface(x, y);
    B.tube(solid, [x, h-.68, -y], [x, h, -y], .85, 10, { color: stone });
    flowerBox(x, y, h, 1, flowers[Math.floor(i/4)%3]);
  }
  for (const { geometry } of trees.values()) geometry.dispose();
  for (const mesh of B.flush(root)) {
    mesh.name = 'Monte Carlo gardens';
    if (mesh.material.map?.userData.apexTreeKind) mesh.onBeforeRender = renderer => foliageLight.update(renderer);
  }
}
