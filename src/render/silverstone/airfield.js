// The training circuit, access roads and airfield markings sit on the land
// itself. Drawing in local metres keeps them on the slopes at every LOD.
import * as THREE from 'three';
import { cnv, canvasTex, rng } from '../scenery_textures.js';
import { Batch, lin } from '../batch.js';
import { macroNoise } from '../detail.js';
import { venueFlush } from '../grandstand.js';

const yards = [
  // Centre, direction of the bays, number of spaces and level of each pad.
  [132, -139, -6, 8, 3.1], [130, 103, 90, 6, 3.8], [473, 185, 100, 6, 7.4],
  [-199, 522, 5, 5, 9.3], [-155, 1080, 42, 6, 9], [100, 946, -30, 5, 7.9],
];
const hangars = [
  [520, 148, 100, 72], [504, 250, 100, 54], [448, 29, 99, 39],
  [456, -154, -16, 66], [-286, 507, 5, 45], [-532, 563, 75, 64],
  [-123, 1023, 41, 68], [97, 45, 90, 52],
];
const white = lin('#f3f4ef'), blue = lin('#163d62'), steel = lin('#859099');
const black = lin('#20262b'), zinc = lin('#bac1c1'), orange = lin('#e55619');
const radians = Math.PI / 180;

export function paintAirfield(material) {
  const [canvas, g] = cnv(2048, 2048);
  g.setTransform(2048 / 1600, 0, 0, -2048 / 1920, 2048 * 700 / 1600, 1536);
  g.lineJoin = g.lineCap = 'round';
  function line(pts, width, color, loop = false) {
    const path = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), loop);
    g.beginPath();
    for (const p of path.getPoints(pts.length * 9)) g.lineTo(p.x, p.y);
    if (loop) g.closePath();
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }
  // Stowe runs inside the Grand Prix lap, between the Wing and Hangar.
  const stowe = [[154,-67],[167,-12],[190,87],[226,218],[255,295],[278,328],
    [311,336],[316,315],[283,257],[280,224],[318,174],[339,118],[361,45],
    [376,-17],[356,-45],[306,-49],[228,-64],[177,-84]];
  line(stowe, 15, '#a6a494', true);
  line(stowe, 13, '#55585a', true);
  line([[168,0],[184,14],[206,98],[223,181]], 8, '#777977');
  line([[312,324],[359,362],[370,424],[349,458]], 17, '#83847e');
  line([[369,424],[395,397],[423,245],[470,-66]], 22, '#87877e');
  for (const pts of [
    [[73,-132],[108,-111],[187,-119],[228,-145],[330,-178],[406,-168],[456,-124],[474,-59],[458,137],[416,293],[403,410],[356,457]],
    [[108,-111],[116,27],[114,151],[94,216],[74,238]],
    [[187,-119],[196,-89],[242,-56]],
    [[425,-154],[442,-188],[512,-196],[567,-167],[592,-119],[552,141],[537,264],[503,342],[465,362],[403,410]],
    [[-77,-301],[-101,-231],[-81,-102],[-82,59],[-119,220],[-125,344],[-92,470],[24,486],[143,708],[212,752]],
    [[-125,344],[-224,453],[-288,475],[-366,487],[-472,507],[-567,600],[-572,778],[-556,907],[-524,1012],[-398,1138]],
    [[-382,500],[-254,551],[-134,532],[-92,470]],
    [[-81,59],[-123,46],[-155,101],[-193,318],[-224,453]],
    [[-284,976],[-197,1044],[-72,1146],[30,1144],[133,1036],[199,957],[282,931]],
    [[-284,976],[-313,929],[-261,899],[-94,897],[32,888],[176,919],[199,957]],
    [[-95,897],[-77,959],[-111,1024],[-197,1044]],
    [[33,888],[75,948],[133,1036]],
    [[549,1016],[616,910],[695,813],[745,684],[732,258],[812,-172],[782,-376],[727,-454],[476,-442],[254,-412],[72,-424],[-77,-301]],
    // Spurs to the paddock, hangar aprons and service bays.
    [[131,-139],[130,-112]], [[115,102],[130,103]], [[465,185],[490,185],[510,177]],
    [[-199,522],[-201,547]], [[-298,485],[-296,507]], [[-530,556],[-543,551]],
    [[-155,1080],[-142,1064]], [[100,946],[111,992]],
  ]) line(pts, 6.2, '#888880');

  for (const [x, y, yaw, n] of yards) {
    g.save();
    g.translate(x, y); g.rotate(yaw * radians);
    g.fillStyle = '#96968e';
    g.fillRect(-n * 2.6 - 5, -12, n * 5.2 + 10, 24);
    g.fillStyle = '#d7d5be';
    for (let k = 0; k <= n; k++) g.fillRect((k - n / 2) * 5.2, -10, .34, 9);
    g.restore();
  }
  for (const [x, y, yaw, len] of hangars) {
    g.save();
    g.translate(x, y); g.rotate(yaw * radians);
    g.fillStyle = '#91928d'; g.fillRect(-len / 2 - 6, -19, len + 12, 45);
    g.restore();
  }
  // White landing squares on the mown helicopter strip.
  for (const [x, y] of [[359, 284], [373, 213], [392, 145]]) {
    g.save(); g.translate(x, y); g.rotate(.23);
    g.strokeStyle = '#f6f6ee'; g.lineWidth = 1.1;
    g.setLineDash([7, 14, 7, 0]); g.strokeRect(-14, -14, 28, 28);
    g.fillStyle = '#f6f6ee';
    for (const a of [-4, 2]) g.fillRect(a, -5, 2, 10);
    g.fillRect(-2, -1, 4, 2);
    g.restore();
  }
  const map = canvasTex(canvas), compile = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.addEventListener('dispose', () => map.dispose());
  material.customProgramCacheKey = () => key + '|silverstone-airfield';
  material.onBeforeCompile = (sh, renderer) => {
    compile(sh, renderer);
    sh.uniforms.uField = { value: map };
    sh.fragmentShader = 'uniform sampler2D uField;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        vec2 fieldUV = (vec2(vApxW.x, -vApxW.z) + vec2(700.,480.)) / vec2(1600.,1920.);
        vec4 paving = texture2D(uField, fieldUV);
        diffuseColor.rgb = mix(diffuseColor.rgb, paving.rgb * (.8 + .35 * apxC), paving.a);
        #include <roughnessmap_fragment>`);
  };
}

// Level just the parking bays and feather the edges into the field.
export function airfieldGround(T, x, y, h) {
  if (x < -240 || x > 515 || y < -180 || y > 1120) return h;
  for (const [cx, cy, yaw, n, level] of yards) {
    const dx = x - cx, dy = y - cy;
    if (Math.abs(dx) > 41 || Math.abs(dy) > 41) continue;
    const a = yaw * radians;
    const u = Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) - n * 2.6;
    const v = Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) - 10;
    return THREE.MathUtils.lerp(level, h, THREE.MathUtils.smoothstep(Math.max(u, v), 6, 18));
  }
  // The pond behind Vale sits in a shallow depression.
  if (x < 211 || x > 397 || y < -164 || y > -55) return h;
  const t = (x - 304) / 72;
  const [centre, width] = bank(THREE.MathUtils.clamp(t, -1, 1));
  const edge = Math.hypot(Math.max(0, Math.abs(t) - 1) * 72, Math.max(0, Math.abs(y - centre) - width));
  return THREE.MathUtils.lerp(waterLevel - .12, h, THREE.MathUtils.smoothstep(edge, 4, 17));
}

const waterLevel = 1.35;
function bank(t) {
  return [-109 - t * 21 + 8 * Math.sin(t * 3.6), (23 - 5 * t + 4 * Math.cos(5 * t + 2.3)) * Math.sqrt(1 - t * t)];
}

function pond(root, m) {
  const B = new Batch(), random = rng(1705);
  const water = new THREE.MeshStandardMaterial({ color: 0x526e5b, roughness: .35, metalness: .12,
    vertexColors: true, bumpMap: macroNoise(), bumpScale: .035 });
  const scrub = new THREE.IcosahedronGeometry(1, 1), bush = lin('#465f30');
  const rim = lin('#c9d3a6'), reed = lin('#596439');
  const section = t => {
    const [y, w] = bank(t);
    return f => [304 + 72 * t, waterLevel, -y + f * w];
  };
  let a = section(-1);
  for (let j = 1; j <= 72; j++) {
    const b = section((j - 36) / 36);
    for (const k of [-1, 1]) {
      const front = k === 1 ? a : b, back = k === 1 ? b : a;
      const uv = [0, (j - 1) * k / 16, k * 1.7, j * k / 16];
      B.quad(water, front(0), front(k), back(k), back(0),
        { uv, colors: [white, rim, rim, white], normal: [0, 1, 0] });
      if (random() < .65) {
        const [x, h, z] = b(k);
        if (random() < .45) {
          const size = 1.1 + random() * 1.6;
          for (let n = -1; n <= 1; n++) {
            const r = size * (.36 + random() * .48);
            B.geo(m.paint, scrub, new THREE.Matrix4().makeScale(r, r * .84, r)
              .setPosition(x + n * 1.16, h + .32, z + k * (1.3 + random())), n ? bush : reed);
          }
        }
        for (let n = 0; n < 7; n++) {
          const u = x + random() * 3, v = z + k * random() * 1.8;
          B.tube(m.paint, [u, h - .16, v], [u + .18, h + random() * .74, v + .1], .2, 4, { color: reed, r1: .05 });
        }
      }
    }
    a = b;
  }
  B.flush(root, mat => ({ cast: mat !== water }));
}

function hangar(B, m, len) {
  const l = len / 2, bays = Math.round(len / 9);
  B.box(m.clad, len, 10, 24, 0, 2.2, 0, { color: zinc, skip: 'b' });
  for (const k of [-1, 1]) {
    B.box(m.sheet, len + 1.2, .36, 13.2, 0, 8.28, k * 6.2, { color: white, rx: k * .17 });
    B.box(m.paint, len + 1.2, .55, .3, 0, 7.12, k * 12.6, { color: blue });
    B.box(m.glass, len, 1.1, .2, 0, 5.91, k * 12, { uv: .14 });
    B.quad(m.sheet, [k*l,7,-12.6], [k*l,7,12.6], [k*l,9.35,0], [k*l,9.35,0], { color: zinc });
  }
  for (let i = 0; i < bays; i++) {
    const u = (i + .5) * len / bays - l;
    B.box(m.sheet, 6, 6.6, .22, u, 1.55, -12, { color: i % 4 ? steel : blue });
    B.box(m.paint, 6.5, .25, .6, u, 4.87, -12.3, { color: blue });
    B.box(m.glass, 1.8, .12, 6.8, u, 8.58, 6.05, { rx: .17, color: zinc });
  }
}

function vans(B, m, n, tire) {
  for (let i = 0; i < n; i++) {
    if (i % 5 === 4) continue;
    const u = (i + .5 - n / 2) * 5.2, v = 5 + (i % 3 - 1) * .7;
    const c = [blue, white, zinc, white, steel, white, blue, white][i];
    B.box(m.paint, 2.1, 2.1, 4.6, u, 1.58, v + .6, { color: c, botColor: black });
    B.box(m.paint, 2.08, 1.83, 1.8, u, 1.37, v - 2.44, { color: c, botColor: black });
    B.box(m.glass, 2.13, .82, 1.46, u, 1.72, v - 2.66, { color: steel });
    B.box(m.paint, 2.14, .26, 4.5, u, 1.12, v + .61, { color: i % 2 ? orange : white });
    for (const z of [v - 3.38, v + 2.93]) {
      B.box(m.paint, 2.14, .22, .14, u, .52, z, { color: black });
    }
    B.box(m.paint, 1.88, 1.78, .06, u, 1.58, v + 2.9, { color: zinc });
    B.box(m.paint, .045, 1.78, .08, u, 1.58, v + 2.91, { color: steel });
    for (const side of [-1, 1]) {
      B.box(m.paint, .16, .39, .12, u + side * .92, .84, v + 2.91, { color: orange });
      for (const z of [v - 2.3, v + 1.91]) {
        B.geo(m.paint, tire, new THREE.Matrix4().makeTranslation(u + side * .97, .4, z), black);
        B.box(m.paint, .05, .24, .24, u + side * 1.13, .4, z, { color: steel });
      }
    }
  }
}

// Small concessions along the concourse. Keep the sight lines between
// stands clear, with the taller windsocks at the old airfield.
function marquee(B, m, i) {
  const trim = i % 3 === 1 ? orange : blue;
  const corners = [[-4,3.2,-4],[-4,3.2,4],[4,3.2,4],[4,3.2,-4]];
  for (let k = 0; k < 4; k++) {
    const [x, y, z] = corners[k];
    B.box(m.steel, .13, 4.2, .13, x, 1.1, z, { color: white });
    B.quad(m.sheet, corners[k], corners[(k + 1) % 4], [.1,6,0], [0,6,0], { color: white });
  }
  B.box(m.paint, 8.2, .42, 8.2, 0, 3, 0, { color: trim });
  B.box(m.sheet, 7.9, 3.7, .12, 0, 1, 3.9, { color: white });
  B.box(m.paint, 7.8, 1.7, 1.3, 0, .19, -3.2, { color: trim, topColor: white });
  const v = i % 4 * .25;
  B.quad(m.crowd, [3,.73,-2], [-3,.73,-2], [-3,1.86,-2], [3,1.86,-2],
    { uv: [.2, v + .004, .58, v + .246], normal: [0, .5, -.86] });
}

function windsock(B, m) {
  B.tube(m.steel, [0,-1,0], [0,11,0], .11, 8, { color: steel });
  const point = i => [.48 + i * .83, 11 - i * i * .044, 0];
  for (const s of [-1, 1]) B.beam(m.steel, [0,11,0], [.48,11 + s * .55,0], .05, { color: steel });
  for (let i = 0; i < 5; i++) {
    B.tube(m.paint, point(i), point(i + 1), .55 - i * .057, 10,
      { color: i % 2 ? white : orange, r1: .55 - (i + 1) * .057 });
  }
}

export function buildAirfield(root, m, heightAt) {
  pond(root, m);
  const B = new Batch(), ground = (x, y) => heightAt(x, y).h;
  function place(x, y, yaw, h = ground(x, y)) {
    B.setFrame(new THREE.Matrix4().makeRotationY(yaw * radians).setPosition(x, h, -y));
  }
  for (const [x, y, yaw, len] of hangars) {
    place(x, y, yaw);
    hangar(B, m, len);
  }
  const tire = new THREE.CylinderGeometry(.41, .41, .32, 10).rotateZ(Math.PI / 2);
  for (const [x, y, yaw, n, h] of yards) {
    place(x, y, yaw, h);
    vans(B, m, n, tire);
  }
  for (const [x, y, yaw, bays] of [
    [181, -157, 164, 4], [349, -200, 155, 3], [83, 565, 237, 5],
    [132, 870, 194, 4], [-540, 710, 280, 5], [109, 1318, 142, 3],
    [683, 465, 65, 4], [748, -135, 95, 4], [-52, -317, 319, 3],
  ]) {
    for (let i = 0; i < bays; i++) {
      const u = (i - (bays - 1) / 2) * 8.6;
      place(x + u * Math.cos(yaw * radians), y + u * Math.sin(yaw * radians), yaw);
      marquee(B, m, i);
    }
  }
  for (const [x, y] of [[392, 261], [413, 82], [163, -164]]) {
    place(x, y, 19);
    windsock(B, m);
  }
  B.flush(root, venueFlush(m));
}
