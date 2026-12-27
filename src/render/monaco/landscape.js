// From the harbour wall to the limestone ridges behind Beausoleil.
// Local (east, north, altitude) metres. Height controls are estimates.
import * as THREE from 'three';
import { parapet } from './rocher.js';
import { coast } from './coast.js';
import { blocks, streets } from './blocks.js';
import { cnv, canvasTex, rng, treeAtlas } from '../scenery_textures.js';
import { foliageMaterial, foliageLight, treeGeometry } from '../nature.js';

const mix = (a, b, f) => a + f * (b - a);
const ramp = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const shore = [...coast, [3300, 2920], [-3450, 3450], [-3000, -1360]];

// Squared distance to the nearest stretch of quay or foreshore, negative at sea.
function coastDistance(x, y) {
  let inside = false, d = Infinity;
  for (let i = 0; i < shore.length; i++) {
    const [a, b] = shore[i], [c, e] = shore[(i + 1) % shore.length];
    if ((y < b) !== (y < e) && x < a + (c - a) * (y - b) / (e - b)) inside = !inside;
    const u = c - a, v = e - b;
    const t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u*u + v*v)));
    d = Math.min(d, (x - a - t*u)**2 + (y - b - t*v)**2);
  }
  return inside ? d : -d;
}

function ridge(x, y) {
  const r = Math.hypot((x - 495) * .91, (y - 615) * 1.04);
  // A high wooded skyline, with a second, jagged pale limestone escarpment.
  const a = Math.atan2(y - 615, x - 495);
  const ridgeline = 532 + 74 * Math.sin(a * 7) + 37 * Math.cos(a * 17) + 13 * Math.sin(a * 61);
  const folds = 32 * Math.sin(.013 * x + .009 * y) + 15 * Math.cos(.025 * y) + 8 * Math.sin(.05 * x);
  const shoulder = 188 + 21 * Math.cos(a * 13) + 18 * Math.sin(.018*x + .015*y);
  return ramp(405, 1250, r) * shoulder + ramp(1090, 1910, r) * (ridgeline + folds - shoulder);
}

export function relief(T) {
  // Keep the two roads stacked around the port independent. The Boulevards
  // above the quays are carried on retaining walls, not a single hillside.
  function nearest(x, y) {
    let d2 = Infinity, i = 0;
    T.hash.query(x, y, 94, j => {
      const d = (x - T.x[j])**2 + (y - T.y[j])**2;
      if (d < d2) { d2 = d; i = j; }
    });
    return { i, s: i * T.ds, d: Math.sqrt(d2), lat: (x - T.x[i]) * T.nx[i] + (y - T.y[i]) * T.ny[i] };
  }
  function height(x, y, shoreD = coastDistance(x, y)) {
    if (shoreD < 0) return -5;
    const rock = ramp(-126, -45, x) * (1 - ramp(parapet(x)-3, parapet(x)+53, y)) * ramp(-36, 20, y)
      * (1 - ramp(446, 636, x));
    const uphill = Math.max(0, (y - 760 - .26 * (x - 140)) * .204, (70 - x) * .212);
    const urban = Math.min(uphill, Math.sqrt(shoreD) * .41);
    let h = Math.max(2.25 + urban, rock * 61, ridge(x, y) * ramp(55, 440, Math.sqrt(shoreD)));
    if (x > -110 && x < 990 && y > 137 && y < 1430) {
      // The pit buildings stand on a single, low harbour platform.
      if (x > 93 && x < 294 && y > 243 && y < 754) h = 2.18;
      const { i, d, s, lat } = nearest(x, y);
      if (d < 90) {
        const raised = s > 261 && s < 670 && lat < -7.1;
        const road = T.h[i] - .53;
        const ground = raised ? mix(road, 2.52, ramp(7.1, 16, d)) : road;
        const wide = s > 2700 || s < 270 || (s >= 1880 && s <= 2700);
        h = mix(ground, h, ramp(wide ? 19 : 11, wide ? 51 : 90, d));
        if (s > 1430 && s < 1878 && lat > 7) h = mix(ground, 1.7, ramp(7, 28, d));
        if (s > 2700 && s < 3110) h = Math.min(h, 2.14 + Math.max(0, d - 26) * .25);
      }
      // A triangle across the hotel island can have one corner on the
      // approach eight metres above the return. Cut the ground below both
      // carriageways. The planter retaining walls support the upper road.
      if (x > 720 && x < 812 && y > 1115 && y < 1230) {
        T.hash.query(x, y, 15, j => {
          if ((x-T.x[j])**2 + (y-T.y[j])**2 < 15*15) h = Math.min(h, T.h[j] - .55);
        });
      }
      if (x > 549 && x < 714 && y > 948 && y < 1137) h = Math.min(43.37, h);
    }
    return mix(1.7, h, ramp(4, 19, Math.sqrt(shoreD)));
  }
  return { T, nearest, height, ...terraces(height) };
}

// Beyond the mapped blocks the houses stair-step up the hill in loose
// clusters. Reserve each plot for both the building and the tree pass.
function terraces(height) {
  const plots = blocks.map(([, , pts]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]);
      y0 = Math.min(y0, pts[i+1]); y1 = Math.max(y1, pts[i+1]);
    }
    return [x0, y0, x1, y1];
  });
  const occupied = (x, y, d) => plots.some(p => x > p[0]-d && y > p[1]-d && x < p[2]+d && y < p[3]+d);
  const villas = [], r = rng(3254);
  for (let i = 0; i < 170; i++) {
    const cx = 2250*r()-770, cy = 1630*r()+246;
    const yaw = Math.atan2(455-cx, cy-562) + .46*r()-.23;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let j = 0; j < 14; j++) {
      const x = cx+176*r()-88, y = cy+133*r()-66;
      const w = 6+11*r(), d = 5+6*r(), space = Math.hypot(w,d);
      if (occupied(x,y,space+1) || x > -62 && x < 922 && y < 1280) continue;
      const z = height(x,y);
      if (z < 48 || z > 236 || z > 175 && r() < .45) continue;
      const corners = [[-w,-d],[w,-d],[w,d],[-w,d]].map(([u,v]) => [x+u*c-v*s, y+u*s+v*c]);
      const h = corners.map(([a,b]) => height(a,b));
      if (Math.max(...h)-Math.min(...h) > 14) continue;
      villas.push([5001+villas.length, 3+Math.floor((z < 145 ? 8 : 4)*r()), corners.flat()]);
      plots.push([x-space,y-space,x+space,y+space]);
    }
  }
  return { occupied, villas };
}

// A single map for roads, sidewalks and contact shading beyond the sun shadows.
function streetscape() {
  const [map, c] = cnv(2048, 2048), random = rng(330);
  c.fillStyle = '#cfbfab'; c.fillRect(0, 0, 2048, 2048);
  c.setTransform(1, 0, 0, -1, 544, 1800);
  for (const [x, y, w, h] of [[247,197,224,43], [540,1147,62,83], [704,1164,42,58],
    [92,830,37,37], [493,1025,64,71], [821,1279,56,40]]) {
    c.beginPath(); c.ellipse(x, y, w, h, 0, 0, 2*Math.PI);
    c.fillStyle = '#839362'; c.fill();
  }
  for (const [w, x, y, ...pts] of streets) {
    c.beginPath(); c.moveTo(x, y);
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i+1]);
    c.strokeStyle = '#efe2cb'; c.lineWidth = w + 3; c.stroke();
    c.strokeStyle = '#817f7a'; c.lineWidth = w; c.stroke();
    if (w >= 6) {
      c.setLineDash([4, 5]); c.strokeStyle = '#c9bfb2'; c.lineWidth = .5; c.stroke(); c.setLineDash([]);
    }
  }
  for (const [, , pts] of blocks) {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    for (const width of [14, 7, 3]) {
      c.lineWidth = width; c.strokeStyle = '#251f2429'; c.stroke();
    }
  }
  c.resetTransform();
  c.lineWidth = 28; c.strokeStyle = "#c2bba8"; c.strokeRect(0, 0, 2048, 2048);
  for (let j = 0; j < 50000; j++) {
    c.fillStyle = random() < .5 ? '#131f2c0c' : '#fff8dd12';
    c.fillRect(random()*2048, random()*2048, 6, 6);
  }
  return canvasTex(map);
}

function axis(a, b) {
  const out = [];
  for (let d = 9; d < 2900; d += Math.max(9, d*.05)) out.unshift(a - d);
  for (let d = a; d <= b; d += 7) out.push(d);
  for (let d = 9; d < 2500; d += Math.max(9, d*.05)) out.push(b + d);
  return out;
}

export function buildHills(root, ground) {
  const geo = new THREE.BufferGeometry(), pos = [], col = [], uv = [], idx = [];
  const xs = axis(-100, 969), ys = axis(96, 1391);
  const random = rng(421);
  function add(x, y, z) {
    const mountain = ramp(40, 128, z);
    const seam = 51 * Math.sin(x * .014 + y * .01) + 24 * Math.cos(x * .039);
    const rock = ramp(297, 432, z + seam) * (1 - ramp(495, 554, z - seam/3));
    const t = .65 + random() * .54 + .13*Math.sin(x*.066 + y*.03);
    pos.push(x, z, -y);
    col.push(mix(.86, (.12 + rock * .48) * t, mountain),
      mix(.93, (.24 + rock * .37) * t, mountain), mix(.98, (.17 + rock * .47) * t, mountain));
    uv.push(THREE.MathUtils.clamp((544 + x) / 2048, .003, .997), THREE.MathUtils.clamp((248 + y) / 2048, .003, .997));
  }
  // Exact flat cap below the relief. Even the narrow fingers of the marina
  // reach the vertical quay faces between grid samples.
  const outline = shore.map(([x, y]) => new THREE.Vector2(x, y));
  for (const face of THREE.ShapeUtils.triangulateShape(outline, [])) idx.push(...face);
  for (const [x, y] of shore) add(x, y, 1.7);
  for (const y of ys) for (const x of xs) {
    const d = coastDistance(x, y), n = pos.length / 3, prev = n - xs.length;
    add(x, y, d > 12 ? ground.height(x, y, d) : -6);
    if (x === xs[0] || y === ys[0]) continue;
    if (pos[n*3+1] > 0 || pos[prev*3-2] > 0 || pos[n*3-2] > 0 || pos[prev*3+1] > 0)
      idx.push(prev-1, prev, n, prev-1, n, n-1);
  }
  geo.setIndex(idx);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: streetscape() }));
  land.name = 'Monaco • Port Hercule to the Grande Corniche';
  land.receiveShadow = true; root.add(land);
}

// Planted terraces, pine groves on the Rock and the wooded slopes above town.
// Keep trees off the lower quays, including the pit bypass and all moorings.
export function buildTrees(root, ground) {
  const groups = { umbrella: [], cypress: [], palm: [] }, R = rng(763);
  function tree(x, y, kind, h) {
    if (x > -49 && x < 63 && y > 74 && y < 201) return;
    if (x > 526 && x < 862 && y > 824 && y < 1244 || x > 71 && y > 226 && y < 758) return;
    const d = coastDistance(x, y);
    if (d < 250 || ground.occupied(x, y, 1)) return;
    const near = ground.nearest(x, y);
    if (near.d < 12 || near.d < 42 && (near.lat > 0 ? ground.T.wallL : ground.T.wallR)[near.i] + 4 > near.d) return;
    const z = ground.height(x, y, d);
    const w = h * (kind === 'cypress' ? .44 : kind === 'palm' ? .71 : 1);
    const m = new THREE.Matrix4().makeRotationY(R() * 6.28);
    m.scale(new THREE.Vector3(w, h, w)).setPosition(x, z - 1.8, -y);
    groups[kind].push(m);
  }
  for (let i = 0; i < 4300; i++) {
    const x = R()*2360 - 890, y = R()*1960 - 89;
    tree(x, y, R() < .32 ? 'cypress' : 'umbrella', 8 + R()*16);
  }
  for (const [x, y, radius] of [[92, 823, 47], [195, 857, 62], [495, 1027, 54], [327, 182, 70],
    [156, 159, 86], [79, 295, 58], [479, 145, 67], [905, 1255, 69], [69, 638, 40]]) {
    for (let j = 0; j < 75; j++) {
      const a = R() * 2 * Math.PI, d = Math.sqrt(R()) * radius;
      tree(x + Math.cos(a)*d, y + Math.sin(a)*d, ['palm', 'umbrella', 'cypress'][j%3], 9 + 9*R());
    }
  }
  // Irregular stands of trees below the fortifications, following the
  // contour of the face. Keep their stems rooted under the limestone.
  for (let i = 0; i < 450; i++) {
    const x = R()*480 - 46, y = parapet(x) + 7 + R()*49;
    tree(x, y, i % 4 ? 'umbrella' : 'cypress', 10 + R()*13);
  }
  for (const [kind, poses] of Object.entries(groups)) {
    const geo = treeGeometry(1, 1, kind, kind === 'palm' ? 0 : 1);
    const trees = new THREE.InstancedMesh(geo, foliageMaterial(treeAtlas(kind).map), poses.length);
    // The menu, mirrors and low-quality targets can be single-sampled.
    // Use the cutout in the atlas even when MSAA coverage is unavailable.
    trees.material.alphaToCoverage = false;
    poses.forEach((m, i) => {
      trees.setMatrixAt(i, m);
      trees.setColorAt(i, new THREE.Color().setScalar(.76 + R()*.37));
    });
    trees.name = 'Monte Carlo • ' + kind;
    trees.onBeforeRender = renderer => foliageLight.update(renderer);
    trees.castShadow = true; root.add(trees);
  }
}
