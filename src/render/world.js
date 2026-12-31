import { buildDaytona, florida } from './daytona/road.js';
import { buildMonaco } from './monaco/index.js';
import { buildArdennesRoad, valleySample } from './ardennes/road.js';
import { buildValles } from './valles/index.js';
import { vallesNight } from './valles/lighting.js';
// Builds the 3D world for a track: surfaces, barriers, terrain, scenery, sky + lighting.
// Sim (x, y, h) maps to three (x, h, -y).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { buildWeather } from './weather.js';
import { buildAtmosphere, desertTime, skyAt, TIMES } from './sky.js';
import { camberY, ribbon } from './ribbons.js';
import { rampHeight, stripHeight, stripWidths } from '../sim/kerbs.js';
import { gridStep } from '../sim/grid.js';
import { antiCutGeometry } from './kerbs.js';
import { trackSurface, runoffSurface, grassSurface, gravelSurface, stripeSurface, GRAVEL_TILE } from './surface.js';
import { buildBarriers } from './barriers.js';
import { tintTerrain } from './terraintint.js';
import { splitForCulling } from './batch.js';
import { crowdTexture, foliageLight } from './nature.js';
import { buildArdennesLandmarks } from './ardennes_landmarks.js';
import { buildStyriaRoad } from './styria/road.js';
import { buildStyriaVenue } from './styria/venue.js';
import { hills, cutTerrain, woodland, afternoon } from './styria/landscape.js';
import { buildRoadside } from './dunes/road.js';
import { buildVenue } from './dunes/venue.js';
import { buildAerodromeRoad } from './aerodrome/road.js';
import { buildAerodromeVenue, aerodromeScenery, summerLight } from './aerodrome/venue.js';
import { buildSanternoRoad } from './santerno/road.js';
import { buildSanternoVenue, santernoLandscape } from './santerno/venue.js';
import { buildCrossingRoad, buildCrossingVenue, kitsune } from './suzuka/venue.js';
import { buildMonzaRoad } from './monza/road.js';
import { buildMonzaVenue } from './monza/venue.js';
import { monzaLandscape } from './monza/landscape.js';
import { buildHallbergVenue, waldring } from './hallberg.js';
import { buildMeadowSigns } from './meadow.js';
import { buildIndianapolis, indyScenery } from './indianapolis/venue.js';
import { buildOvalEdges, yardOfBricks } from './indianapolis/road.js';
import * as DT from './detail.js';

const V = (x, y, h) => new THREE.Vector3(x, h, -y);
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

function nearestFn(T) {
  const step = 3;
  const cell = 40;
  const map = new Map();
  const key = (a, b) => a * 100003 + b;
  for (let i = 0; i < T.N; i += step) {
    const k = key(Math.floor(T.x[i] / cell), Math.floor(T.y[i] / cell));
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(i);
  }
  const coarse = [];
  for (let i = 0; i < T.N; i += 10) coarse.push(i);
  return (x, y, reach = 2) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    let best = 1e18, bi = -1;
    for (let a = -reach; a <= reach; a++) for (let b = -reach; b <= reach; b++) {
      const arr = map.get(key(cx + a, cy + b));
      if (arr) for (const i of arr) { const d = (x - T.x[i]) ** 2 + (y - T.y[i]) ** 2; if (d < best) { best = d; bi = i; } }
    }
    if (bi < 0) for (const i of coarse) { const d = (x - T.x[i]) ** 2 + (y - T.y[i]) ** 2; if (d < best) { best = d; bi = i; } }
    return { i: bi, dist: Math.sqrt(best) };
  };
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { let s = 0, a = 0.5, f = 1; for (let o = 0; o < 5; o++) { s += a * vnoise(x * f, y * f); a *= 0.5; f *= 2.03; } return s; }

const SCENERY = {
  monaco: { day: { elev: 53, az: 140, hemi: .82, env: 1.32, cover: .19, fogD: .00047 } },
  waldring, daytona: florida,
  indianapolis: indyScenery,
  meadow: { grass: [91, 131, 60], dry: .18, terrain: [92, 124, 64], hills: 24, kinds: ['oak', 'beech', 'oak', 'pine'], count: 3500, sea: false, town: false, fields: .7 },
  aerodrome: aerodromeScenery,
  santerno: santernoLandscape,
  monza: monzaLandscape, suzuka: kitsune,
  med: { grass: [92, 108, 58], dry: 0.9, terrain: [104, 112, 66], hills: 38, kinds: ['umbrella', 'umbrella', 'cypress', 'oak'], count: 2600, sea: true, fields: 0.75 },
  forest: { grass: [62, 90, 46], dry: 0.25, terrain: [56, 78, 40], hills: 60, kinds: ['pine', 'pine', 'pine', 'oak'], count: 8000, sea: false, fields: 0.3 },
  desert: { grass: [150, 140, 90], dry: 1.0, terrain: [206, 170, 122], hills: 16, kinds: ['palm'], count: 520, sea: false, sandy: true, fields: 0 },
  sakhir: { grass: [192, 175, 152], dry: 1, terrain: [187, 175, 163], hills: 11, kinds: ['palm'], count: 64, sea: false, sandy: true, town: false, fields: 0 },
  // alpine meadows below wooded mountainsides; no town on the horizon
  alpine: { grass: [76, 116, 63], dry: 0.12, terrain: [66, 100, 55], hills: 112, kinds: ['pine', 'spruce', 'pine', 'oak'], count: 17500, treeCell: 800, sea: false, town: false, fields: 0.45 },
  // dry inland hills with umbrella pines and a low town skyline
  catalan: { grass: [104, 110, 60], dry: 0.8, terrain: [118, 112, 70], hills: 34, kinds: ['umbrella', 'oak', 'cypress', 'umbrella'], count: 3000, sea: false, fields: 0.8,
    // a clear Catalan early afternoon: a higher, warmer sun and much more sky fill, so nothing in shade goes to black
    day: { elev: 49, az: 128, sun: 4.3, sunCol: [1.0, 0.94, 0.83], hemi: 0.95, env: 1.35, cover: 0.24, fogD: 0.00034, fog: [0.6, 0.69, 0.8], hor: [0.58, 0.69, 0.82], zen: [0.05, 0.17, 0.47] } },
  // lush Belgian Ardennes: towering dark spruces, pines, European beeches and deep wooded valleys
  ardennes: { grass: [56, 86, 42], dry: 0.14, terrain: [46, 74, 35], hills: 110, kinds: ['spruce', 'spruce', 'pine', 'beech', 'oak'], count: 10500, sea: false, town: false, tightForest: true, fields: 0.2 },
};

// (the time-of-day presets live with the sky: see sky.js)
export { TIMES };

export function buildWorld(scene, renderer, T, opts) {
  const sc = SCENERY[T.def.scenery] || SCENERY.med;
  const styria = T.id === 'styria';
  const aerodrome = T.id === 'aerodrome', desert = !!T.def.floodlit;
  const day = desert ? desertTime(TIMES.day) : aerodrome ? { ...TIMES.day, ...summerLight }
    : styria ? afternoon(TIMES.day) : sc.day ? { ...TIMES.day, ...sc.day } : TIMES.day;
  const night = sc.night ? { ...TIMES.night, ...sc.night } : desert ? desertTime(TIMES.night) : T.id === 'valles' ? vallesNight(TIMES.night) : TIMES.night;
  const { conditions } = opts, { hasNight, timeSteps } = conditions.forecast;
  const activeTime = skyAt(conditions, day, night);
  const root = new THREE.Group();
  // Prepare the lamps once, even when the session starts in daylight.
  root.userData.nightLevel = { value: activeTime.lamps };
  scene.add(root);
  const w2 = T.width / 2, N = T.N;
  const atmo = buildAtmosphere(scene, renderer, { time: activeTime, sandy: !!sc.sandy, floodlit: !!night.floodlit });
  const { sun, hemi, sky, envRT } = atmo;
  const prof = opts.profile;
  const surfaces = T.id === 'monaco' ? buildMonaco(root, T, opts, hasNight)
    : T.id === 'valles' ? buildValles(root, T, opts.pitLimit, hasNight, opts.gridSize)
    : buildCircuit(root, T, opts, sc, hasNight, activeTime, atmo, styria, aerodrome);

  // start gantry with lights
  const gantry = new THREE.Group();
  {
    const i = 0;
    gantry.position.copy(V(T.x[i], T.y[i], T.h[i]));
    gantry.rotation.y = Math.atan2(T.ty[i], T.tx[i]);
    // These venues supply their own truss and uprights.
    if (!T.ardennes && T.id !== 'monza' && sc !== kitsune && T.id !== 'monaco' && T.id !== 'daytona' && sc !== indyScenery) {
      const metal = new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.7, roughness: 0.35 });
      for (const s of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 0.6), metal);
        pil.position.set(0, 4.5, s * (w2 + 2.5)); pil.castShadow = true; gantry.add(pil);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.6, T.width + 6), metal);
      beam.position.set(0, 8.4, 0); beam.castShadow = true; gantry.add(beam);
    }
    const lamps = [];
    for (let k = 0; k < 5; k++) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.7), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.4 }));
      pod.position.set(-0.6, 8.0, (k - 2) * 1.1); gantry.add(pod);
      const mats = [];
      for (const yy of [-0.25, 0.25]) {
        const lm = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff0000, emissiveIntensity: 0 });
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), lm);
        l.position.set(-0.86, 8.0 + yy, (k - 2) * 1.1);
        l.rotation.y = -Math.PI / 2;
        gantry.add(l); mats.push(lm);
      }
      lamps.push(mats);
    }
    gantry.userData.lamps = lamps;
    root.add(gantry);
  }

  // ---------- dynamic racing line: 3D chevrons on the ideal line for the next ~350 m.
  // Colour is live, like the big racing games: green = stay on it, yellow = lift,
  // red = you are carrying too much speed for that point, brake.
  const line = (() => {
    const sh = new THREE.Shape();
    [[0.55, 0], [-0.05, 0.62], [-0.42, 0.62], [0.18, 0], [-0.42, -0.62], [-0.05, -0.62]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    const g = new THREE.ShapeGeometry(sh);
    g.rotateX(-Math.PI / 2);
    const COUNT = 88, STEP = Math.max(2, Math.round(4 / T.ds));
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.82, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6, side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(g, mat, COUNT);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.visible = false;
    root.add(mesh);
    let lp, path;
    // where does the line actually constrain you? (braking zones and corners)
    const zone = new Uint8Array(N);
    function setProfile(profile, line = T.rl) {
      lp = profile;
      path = line;
      if (lp) for (let i = 0; i < N; i++) {
        const braking = lp[(i + 5) % N] < lp[i] - 0.25;
        zone[i] = braking || Math.abs(path.kappa[i]) > 1 / 420 ? 1 : 0;
      }
    }
    setProfile(opts.lineProfile || prof);
    const GREEN = new THREE.Color(0.05, 0.95, 0.25), YEL = new THREE.Color(1.0, 0.82, 0.05), RED = new THREE.Color(1.0, 0.1, 0.06);
    const mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), ee = new THREE.Euler(0, 0, 0, 'YZX'), pp = new THREE.Vector3(), ss = new THREE.Vector3(), cc = new THREE.Color();
    return {
      mesh,
      setProfile,
      get path() { return path; },
      update(idx, v) {
        if (!mesh.visible || !lp) return;
        const base = (Math.floor(idx / STEP) + 2) * STEP;
        const react = Math.round((v * 0.3) / T.ds);
        for (let k = 0; k < COUNT; k++) {
          const j = (base + k * STEP) % N, j2 = (j + 1) % N;
          // An independent pit exit can climb at a different rate from the lap.
          pp.set(path.x[j], (path.h ?? T.h)[j] + camberY(T, j, path.alpha[j]) + 0.045, -path.y[j]);
          const bank = T.bankAngle?.(j, path.alpha[j]) ?? T.camber[j];
          const grade = T.bankHeight
            ? (T.h[j2] + camberY(T, j2, path.alpha[j2]) - pp.y + .045) / path.ds[j] : path.h ? (path.h[j2] - path.h[j]) / path.ds[j] : T.grade[j];
          ee.set(bank, Math.atan2(path.y[j2] - path.y[j], path.x[j2] - path.x[j]), Math.atan(grade));
          const fade = k > COUNT - 16 ? (COUNT - k) / 16 : 1;
          ss.set(0.95 * fade + 0.001, 1, 0.72 * fade + 0.001);
          mm.compose(pp, qq.setFromEuler(ee), ss);
          mesh.setMatrixAt(k, mm);
          // judged a reaction-time ahead, against a human-paced braking profile: red means
          // "be on the brakes by here", early enough to actually act on
          const jr = (j + react) % N;
          const over = v - lp[jr];
          if (!(zone[j] || zone[jr]) || over < -7) cc.copy(GREEN);
          else if (over < 0) cc.copy(GREEN).lerp(YEL, Math.min(1, (over + 7) / 4));
          else cc.copy(YEL).lerp(RED, Math.min(1, over / 2.5));
          mesh.setColorAt(k, cc);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      },
    };
  })();

  let lastPhase, lastClouds, lastRain, lastWater, fade;
  return {
    root, sun, sky, gantry, line, envRT, hemi, night: activeTime.night, floodlit: !!night.floodlit,
    lamps: activeTime.lamps, headlights: 0, surfaces, weather: null,
    startWeather(opts) {
      this.weather = buildWeather(scene, this, T, opts);
      if (hasNight && timeSteps.length) fade = venueLights(root);
      this.setConditions(conditions);
      return this.weather;
    },
    setConditions(state) {
      const { dayPhase, clouds, rain, wetness } = state;
      if (dayPhase === lastPhase && clouds === lastClouds && rain === lastRain && wetness === lastWater) return;
      this.weather?.setState(wetness, rain);
      lastPhase = dayPhase; lastClouds = clouds; lastRain = rain; lastWater = wetness;
      const light = skyAt(state, day, night);
      atmo.setLight(light);
      foliageLight.tint.fromArray(light.tint);
      this.night = light.night;
      this.lamps = light.lamps;
      this.headlights = Math.max(light.lamps, THREE.MathUtils.smoothstep(rain, .12, .65) * .65);
      fade?.(light.lamps);
    },
    setLights(n, out) {
      gantry.userData.lamps.forEach((mats, k) => mats.forEach((m) => { m.emissiveIntensity = !out && k < n ? 6 : 0; }));
    },
    followSun(target) { atmo.followSun(target); },
    updateFloodlights: root.userData.updateFloodlights,
    dispose() {
      scene.remove(root);
      root.traverse((o) => {
        // Instance transforms and colours have their own GPU buffers.
        if (o.isInstancedMesh) o.dispose();
        o.customDepthMaterial?.dispose();
        if (o.geometry) o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of mats) {
          for (const k of ['map', 'normalMap', 'roughnessMap', 'alphaMap', 'emissiveMap', 'lightMap']) if (m[k] && !m[k].userData?.shared) m[k].dispose();
          m.dispose();
        }
      });
      atmo.dispose();
    },
  };
}

// Collect material references once, after pit and track furniture are in
// place. No changing light counts, traversals or shader rebuilds on track.
function venueLights(root) {
  const materials = new Set(), fades = [];
  root.traverse(({ material }) => {
    if (!material || materials.has(material)) return;
    materials.add(material);
    if (material.lightMap) {
      const power = material.lightMapIntensity;
      fades.push(k => { material.lightMapIntensity = k * power; });
    }
    if (material.emissiveMap && material.emissive?.getHex()) {
      const power = material.emissiveIntensity;
      fades.push(k => { material.emissiveIntensity = k * power; });
    }
    if (material.userData?.floodlamp || material === root.userData.apexVenue?.mats?.glow) {
      const color = material.color.clone();
      fades.push(k => material.color.copy(color).multiplyScalar(.065 + .935 * k));
    }
    if (material.userData?.nightHalo) fades.push(k => { material.opacity = .8 * k; });
  });
  return k => {
    root.userData.nightLevel.value = k;
    for (const fade of fades) fade(k);
  };
}

function buildCircuit(root, T, opts, sc, hasNight, activeTime, atmo, styria, aerodrome) {
  const fixedNight = hasNight && !opts.conditions.forecast.timeSteps.length;
  const w2 = T.width / 2, N = T.N;
  const nearest = nearestFn(T);
  const sakhir = T.id === 'dunes';
  const daytona = T.id === 'daytona';
  const santerno = T.id === 'santerno';
  const monza = T.id === 'monza', crossing = sc === kitsune;
  const oval = sc === indyScenery;
  const edge = i => T.halfWidth?.[i] ?? w2;
  const pavement = i => edge(i) + (T.edges ? 0 : 0.2);

  // ---------- track surface (materials in surface.js)
  const asp = TX.asphalt();
  asp.map.repeat.set(1, 1);
  const trackMat = trackSurface(asp, T.width);
  // Per-vertex wear, read by the track shader: rubber on the racing line (heavier through
  // corners and braking zones), marbles off line around the corners, and the tone of each
  // stretch of tarmac (sections laid at different times are never quite the same grey).
  const cornerK = new Float32Array(N), brakeK = new Float32Array(N);
  {
    const spd = opts.profile;
    for (let i = 0; i < N; i++) {
      let k = 0;
      for (let q2 = -14; q2 <= 22; q2 += 2) k = Math.max(k, Math.abs(T.rl.kappa[(i + q2 + N) % N]));
      cornerK[i] = clamp01(k * 70);
      brakeK[i] = spd ? clamp01((spd[i] - spd[(i + 10) % N]) / 5) : 0;
    }
  }
  const trackGeo = ribbon(T, {
    d0: i => -pavement(i), d1: pavement, cols: T.edges && !crossing ? 22 : 14, uScale: 1 / 7, vScale: 7,
    color: (i, t, d) => {
      const off = Math.abs(d - T.rl.alpha[i]);
      const sig = 1.2 + 0.45 * cornerK[i];
      const rub = Math.exp(-(off * off) / (2 * sig * sig)) * (0.5 + 0.3 * cornerK[i] + 0.4 * brakeK[i]);
      const marb = clamp01((off - 2.7) / 1.8) * (0.12 + 0.88 * cornerK[i]) * (Math.abs(d) < edge(i) - 0.3 ? 1 : 0.5);
      const tone = clamp01(0.5 + (fbm(i * 0.006 + 3, 0.7) - 0.5) * 1.5 + (fbm(i * 0.021 + 3, d * 0.09) - 0.5) * 0.5);
      const s = (i * T.ds + 560) % T.length;
      const repaired = T.ardennes && ((s > 755 && s < 905) || (s > 1482 && s < 1958) || (s > 5695 && s < 5808));
      return [Math.min(1, rub), marb, repaired ? tone * .38 : tone];
    },
  });
  trackGeo.setAttribute('aWear', trackGeo.getAttribute('color'));
  trackGeo.deleteAttribute('color');
  const track = new THREE.Mesh(trackGeo, trackMat);
  track.receiveShadow = true;
  if (T.ardennes || oval) root.add(...splitForCulling(track, 5).children);
  // The other custom roads split the mesh after attaching their shader attributes.
  else if (!styria && !sakhir && !aerodrome && !santerno && !monza && !crossing && !daytona) root.add(track);

  // white edge lines: worn thermoplastic paint, chipped at the edges
  const lineMat = T.ardennes ? stripeSurface(TX.paintLine()) : new THREE.MeshStandardMaterial({ map: TX.paintLine(), alphaTest: 0.4, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
  if (T.edges) lineMat.polygonOffsetUnits = -2;
  if (!daytona) for (const side of [1, -1]) {
    const mask = T.pit?.mergeStart && side === T.pit.side ? i => i * T.ds < T.pit.mergeStart || i * T.ds > T.pit.x1 : null;
    const g = ribbon(T, { mask, d0: i => side * (edge(i) - (T.ardennes ? .6 : T.edges ? .2 : .3)), d1: i => side * (edge(i) + (T.ardennes ? .4 : T.edges ? 0 : -.08)), y: () => 0.01, vScale: 12 });
    const m = new THREE.Mesh(g, lineMat); m.receiveShadow = true; root.add(m);
  }

  const edges = daytona ? buildDaytona(root, T, asp, track, lineMat, hasNight)
    : oval ? buildOvalEdges(root, T, asp, sc)
    : T.ardennes ? buildArdennesRoad(root, T, asp, sc)
    : styria ? buildStyriaRoad(root, T, asp, track, sc)
    : aerodrome ? buildAerodromeRoad(root, T, asp, track, sc)
    : santerno ? buildSanternoRoad(root, T, asp, track, sc)
    : crossing ? buildCrossingRoad(root, T, asp, track, sc)
    : monza ? buildMonzaRoad(root, T, asp, track, sc)
    : sakhir ? buildRoadside(root, T, asp, track, fixedNight) : standardEdges(root, T, sc, asp);

  // start / finish line + grid boxes
  const chk = oval ? yardOfBricks() : TX.checker();
  const sf = new THREE.Mesh(new THREE.PlaneGeometry(oval ? .9144 : 1.2, oval ? 39.5 : T.width), new THREE.MeshStandardMaterial({ map: chk, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -3 }));
  if (!oval) chk.repeat.set(1, Math.round(T.width / 1.2)); // 0.6 m squares, two rows deep
  sf.rotation.x = -Math.PI / 2;
  sf.rotation.z = Math.atan2(T.ty[0], T.tx[0]);
  if (T.bankHeight) {
    sf.rotation.set(T.camber[0] - Math.PI / 2, Math.atan2(T.ty[0], T.tx[0]), 0, 'YZX');
    sf.scale.y = 1 / Math.cos(T.camber[0]);
  }
  if (crossing) sf.rotation.set(-Math.PI / 2, Math.atan2(T.ty[0], T.tx[0]), Math.atan(T.grade[0]), 'YZX');
  sf.position.copy(V(T.x[0], T.y[0], T.h[0] + 0.015));
  if (oval) sf.position.z = 9.5; // span the track and pit lane through to the plaza
  root.add(sf);
  const gridMat = new THREE.MeshStandardMaterial({ color: 0xe4e4e0, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3 });
  const gridGeos = [];
  const pole = opts.poleSide ?? 1;
  const gridCount = Math.max(20, opts.gridSize ?? 0);
  const step = gridStep(gridCount);
  for (let k = 0; k < gridCount; k++) {
    const s = T.length - (12 + k * step) + 2.9;
    const i = Math.floor(s / T.ds) % N;
    const d = (k % 2 === 0 ? 1 : -1) * 2.7 * pole;
    const p = V(T.x[i] + T.nx[i] * d, T.y[i] + T.ny[i] * d, T.h[i] + camberY(T, i, d) + 0.012);
    const yaw = Math.atan2(T.ty[i], T.tx[i]);
    // a bracket: the front line the nose stops at, and a short leg down each side of the slot
    for (const [along, across, lenA, lenB] of [[0, 0, 0.16, 2.5], [-0.75, 1.17, 1.5, 0.12], [-0.75, -1.17, 1.5, 0.12]]) {
      const g = new THREE.PlaneGeometry(lenA, lenB);
      g.rotateX(-Math.PI / 2);
      g.translate(along, 0, across);
      if (T.bankHeight || crossing) g.rotateX(T.camber[i]).rotateZ(Math.atan(T.grade[i]));
      g.rotateY(yaw);
      g.translate(p.x, p.y, p.z);
      gridGeos.push(g);
    }
  }
  root.add(Object.assign(new THREE.Mesh(mergeGeometries(gridGeos), gridMat), { receiveShadow: true }));

  if (daytona) return { track: trackMat, line: lineMat, ...edges };

  // ---------- barriers, catch fences and tyre walls (barriers.js)
  if (!T.edges || T.ardennes) buildBarriers(root, T);

  // ---------- terrain
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9, havg = 0;
  for (let i = 0; i < N; i++) { minx = Math.min(minx, T.x[i]); maxx = Math.max(maxx, T.x[i]); miny = Math.min(miny, T.y[i]); maxy = Math.max(maxy, T.y[i]); havg += T.h[i]; }
  havg /= N;
  const M = 900;
  const X0 = minx - M, X1 = maxx + M, Y0 = miny - M, Y1 = maxy + M;
  const spacing = sc.terrainSpacing ?? 7;
  const grid = sc.terrainGrid?.(X0, X1, Y0, Y1, spacing, M);
  const nxv = grid ? grid.x.length - 1 : Math.ceil((X1 - X0) / spacing);
  const nyv = grid ? grid.y.length - 1 : Math.ceil((Y1 - Y0) / spacing);
  const tpos = new Float32Array((nxv + 1) * (nyv + 1) * 3), tuv = new Float32Array((nxv + 1) * (nyv + 1) * 2), tcol = new Float32Array((nxv + 1) * (nyv + 1) * 3);
  const tout = new Float32Array((nxv + 1) * (nyv + 1)); // metres outside the barrier, per vertex
  const underPaving = sakhir || santerno || monza || crossing ? new Uint8Array(tout.length) : null;
  const midY = (miny + maxy) / 2;
  const seaY = miny - 120; // sea to the "south"
  // the sea surface must sit below the lowest point of the circuit (and its sunk verges),
  // otherwise low-lying sections of road end up under the water plane
  let minH = 1e9;
  for (let i = 0; i < N; i++) minH = Math.min(minH, T.h[i]);
  const seaLevel = minH - 7;
  const far = (x, y) => {
    const noise = fbm(x * 0.0025, y * 0.0025);
    let h = styria ? hills(x, y, noise) : havg + (noise - 0.45) * sc.hills * 2;
    if (T.ardennes) {
      const blend = THREE.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(y)), 1130, 1650);
      h = (valleySample(x, -y) + (noise - .5) * 4) * (1 - blend) + h * blend;
    }
    // the last stretch before the edge of the mesh settles to one level, so the rim never shows as a cliff
    const rim = THREE.MathUtils.smoothstep(Math.min(x - X0, X1 - x, y - Y0, Y1 - y), 0, 320);
    h = (havg - 14) * (1 - rim) + h * rim;
    if (sc.sea) { const t = THREE.MathUtils.smoothstep(seaY - y, -100, 260); h = h * (1 - t) + (seaLevel - 10) * t; }
    if (sc.sandy) h += (sakhir ? 1.6 : 4) * Math.sin(x * 0.01 + 2 * Math.sin(y * 0.007));
    return h;
  };
  const tc = new THREE.Color(...sc.terrain.map((v) => v / 255));
  let p = 0;
  const bp = T.pit && T.pit.bypass;
  const heightAt = (x, y) => {
    const nr = nearest(x, y);
    const i = nr.i;
    const wl = Math.max(T.wallL[i], T.wallR[i]);
    // Inside the barriers the verges are their own surfaces, so the terrain is sunk well below
    // the road there: it can never poke through or z-fight with the track at a distance.
    const lat = (x - T.x[i]) * T.nx[i] + (y - T.y[i]) * T.ny[i];
    if (oval) return { h: sc.ground(x, y, far(x, y)), dist: nr.dist, wl, lat, i };
    const wallHere = lat > 0 ? T.wallL[i] : T.wallR[i];
    // Ease the ground up behind the guardrail. Following the banking
    // here keeps the coarse terrain grid from exposing the back of the wall.
    const open = T.edges?.[lat > 0 ? 1 : -1].open?.[i];
    const near = open
      ? T.h[i] + camberY(T, i, lat) - .14 - 1.1 * (1 - THREE.MathUtils.smoothstep(nr.dist, 5, 12))
      : T.edges
      ? T.h[i] + camberY(T, i, lat) - 1.6 + 1.21 * THREE.MathUtils.smoothstep(nr.dist, wallHere - 7, wallHere + 1)
      : T.h[i] - 3.0 + 2.55 * THREE.MathUtils.smoothstep(nr.dist, wallHere - 1.0, wallHere + 2.5);
    const t = T.ardennes ? THREE.MathUtils.smoothstep(nr.dist, wallHere + 3, wallHere + 54)
      : styria ? THREE.MathUtils.smoothstep(nr.dist, wallHere + 4, wallHere + 65)
      : THREE.MathUtils.smoothstep(nr.dist, wl + 4, wl + 180);
    let h = near * (1 - t) + far(x, y) * t;
    if (sc.ground && nr.dist > wallHere + 5) h = sc.ground(T, x, y, h, nr.dist - wallHere);
    if (bp) {
      // Sink terrain cleanly below the independent pit-entry bypass road so grass never pokes through
      let bBest = 1e18, bIdx = -1;
      for (let q = 0; q <= bp.M; q += 2) {
        const d2 = (x - bp.x[q]) ** 2 + (y - bp.y[q]) ** 2;
        if (d2 < bBest) { bBest = d2; bIdx = q; }
      }
      const bd = Math.sqrt(bBest);
      if (sc.entryGround) h = sc.entryGround(T, x, y, h, i, lat, bd, bIdx);
      else if (bd < 28) {
        const bDrop = 2.4 - 2.0 * THREE.MathUtils.smoothstep(bd, bp.halfW + 0.5, bp.halfW + 4.5);
        const bh = bp.h[bIdx] - bDrop;
        const bt = THREE.MathUtils.smoothstep(bd, bp.halfW + 1.5, 28);
        h = bh * (1 - bt) + h * bt;
      }
    }
    const pit = T.pit?.clearance?.(x, y, 3);
    // Allow more clearance for the coarse terrain grid on steep climbs.
    // On the pit straight and island, meet the backs of the low walls.
    if (pit) h = Math.min(h, pit.h - .55 - Math.min(1.45, spacing * Math.abs(T.grade[pit.i])));
    if (crossing) h = sc.cutting(T, x, y, h);
    return { h, dist: nr.dist, wl, lat, i };
  };
  for (let yv = 0; yv <= nyv; yv++) for (let xv = 0; xv <= nxv; xv++) {
    const x = grid ? grid.x[xv] : X0 + xv * spacing, y = grid ? grid.y[yv] : Y0 + yv * spacing;
    const r = heightAt(x, y);
    tpos[p * 3] = x; tpos[p * 3 + 1] = r.h; tpos[p * 3 + 2] = -y;
    tuv[p * 2] = x / 30; tuv[p * 2 + 1] = y / 30;
    if (sakhir) {
      tuv[p * 2] += 0.4 * Math.sin(y * 0.026 + x * 0.009);
      tuv[p * 2 + 1] += 0.4 * Math.cos(x * 0.023 - y * 0.014);
      // At bends and crests the ground can show through the gaps under
      // guardrails. Only cut flat straights, a full cell inside the paving.
      const edge = T.edges[r.lat > 0 ? 1 : -1];
      underPaving[p] = r.dist + spacing < edge.paved[r.i]
        && Math.abs(T.kappa[r.i]) < 1 / 500 && Math.abs(T.grade[r.i]) < 0.005;
    } else if (santerno || monza || crossing) {
      // Only trim beneath the continuous pit apron. Keep two cells at
      // the outer wall and all the backing beneath the hillside turns.
      underPaving[p] = T.pit.wall[r.i] && r.lat * T.pit.side > 0
        && r.dist + 2 * spacing < T.edges[T.pit.side].wall[r.i];
    }
    tout[p] = r.dist - r.wl;
    p++;
  }
  const buried = styria && cutTerrain(T, tpos, nxv + 1, spacing);
  const tidx = [];
  for (let yv = 0; yv < nyv; yv++) for (let xv = 0; xv < nxv; xv++) {
    const a = yv * (nxv + 1) + xv, b = a + 1, c = a + nxv + 1, d = c + 1;
    if (buried && buried[a]) continue;
    if (underPaving && underPaving[a] && underPaving[b] && underPaving[c] && underPaving[d]) continue;
    tidx.push(a, b, c, b, d, c); // counter-clockwise seen from above: the ground faces UP
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(tpos, 3));
  tg.setAttribute('uv', new THREE.BufferAttribute(tuv, 2));
  tg.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  tg.setIndex(tidx);
  tg.computeVertexNormals();
  if (sakhir) {
    // Dusty limestone in daylight, falloff beyond the floodlit perimeter at night.
    for (let i = 0; i < tout.length; i++) {
      const brightness = fixedNight ? 0.04 + 0.47 * Math.exp(-Math.max(0, tout[i]) / 27)
        : 0.61 + 0.3 * fbm(tpos[i * 3] * 0.009, tpos[i * 3 + 2] * 0.009);
      tg.attributes.color.setXYZ(i, brightness * 0.83, brightness * 0.98, brightness * 1.22);
    }
  } else {
    // Vertex tints for fields, woodland floor, steep ground and beaches.
    tintTerrain(tg, { outside: tout, base: tc, fields: sc.fields ?? 0.5, woodMin: sc.tightForest ? 0.25 : sc.kinds[0] === 'pine' ? 0.36 : 0.47, woodAmt: sc.tightForest ? 0.42 : sc.kinds[0] === 'pine' ? 0.6 : 0.5, beachBelow: sc.sea ? seaLevel + 1.8 : null });
  }
  const ttex = oval || sakhir || aerodrome || santerno || monza || crossing ? edges.verge.map : sc.sandy ? TX.sand() : TX.grass(sc.grass, sc.dry);
  const terrain = new THREE.Mesh(tg, grassSurface(ttex, {
    base: sc.sandy ? [222, 184, 130] : sc.grass, dry: sc.dry, vertexColors: true, sandy: !!sc.sandy,
    stripe: styria ? 0.048 : aerodrome ? .05 : 0, stripeW: styria ? 8 : aerodrome ? 6 : 2.6,
  }));
  sc.paintTerrain?.(terrain.material);
  terrain.receiveShadow = true;
  root.add(splitForCulling(terrain, 7));
  if (grid) root.userData.terrainHeight = grid.sampler(tpos);
  {
    // The land carries on past the edge of the detailed terrain, out to the distant ridges: a
    // frame of flat ground around the mesh at the level its rim settles to (open on the seaward side).
    const R = 9000, cxm = (minx + maxx) / 2, cym = (miny + maxy) / 2, lvl = havg - 14.3;
    const ylo = sc.sea ? seaY + 100 : cym - R;
    const tm2 = Math.max(tc.r, tc.g, tc.b) * 0.8;
    const fp = [], fu = [], fc = [], fn = [], fi = [];
    const rect = (xa, xb, ya, yb) => {
      if (xb <= xa || yb <= ya) return;
      const o = fp.length / 3;
      for (const [x, y] of [[xa, ya], [xb, ya], [xb, yb], [xa, yb]]) {
        fp.push(x, lvl, -y); fu.push(x / 30, y / 30); fn.push(0, 1, 0);
        fc.push(0.45 + 0.55 * tc.r / tm2, 0.45 + 0.55 * tc.g / tm2, 0.45 + 0.55 * tc.b / tm2);
      }
      fi.push(o, o + 1, o + 2, o, o + 2, o + 3);
    };
    rect(cxm - R, X0 + 2, ylo, cym + R); rect(X1 - 2, cxm + R, ylo, cym + R);
    rect(X0 + 2, X1 - 2, ylo, Y0 + 2); rect(X0 + 2, X1 - 2, Y1 - 2, cym + R);
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2));
    if (sakhir && fixedNight) fc.fill(0.03);
    fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    fg.setAttribute('normal', new THREE.Float32BufferAttribute(fn, 3));
    fg.setIndex(fi);
    root.add(new THREE.Mesh(fg, terrain.material));
  }

  if (sc.sea) {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(30000, 30000), new THREE.MeshPhysicalMaterial({ color: 0x0f4a6e, roughness: 0.06, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = seaLevel;
    root.add(water);
  }

  // ---------- grandstands (start straight + slowest corners or circuit-defined stands),
  // circuit landmarks, then trees (skipping all grandstands, pit buildings and landmarks)
  let seed = 12345;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const customStands = oval || styria || sakhir || aerodrome || santerno || monza || crossing || T.ardennes;
  const standMat = customStands ? null : new THREE.MeshStandardMaterial({ color: 0xb8bec6, roughness: 0.7, metalness: 0.2 });
  const roofMat = customStands ? null : new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.5, metalness: 0.3 });
  const crowdMat = customStands ? null : new THREE.MeshStandardMaterial({ map: crowdTexture(16), roughness: 1 });
  const stands = [];
  const prof = opts.profile;
  if (T.def.stands) {
    for (const s of T.def.stands) {
      stands.push({ i: Math.round((((s.m % T.length) + T.length) % T.length) / T.ds) % N, side: s.side, len: s.len });
    }
  } else {
    const pitSide = T.pit ? T.pit.side : T.runoffL[0] ? -1 : (T.wallL[0] <= T.wallR[0] ? 1 : -1);
    stands.push({ i: 0, side: -pitSide, len: 260 });
    // slow corners
    if (prof) {
      const mins = [];
      for (let i = 0; i < N; i++) {
        const v = prof[i];
        let isMin = true;
        for (let q2 = -40; q2 <= 40; q2 += 4) if (prof[(i + q2 + N) % N] < v) { isMin = false; break; }
        if (isMin && v < 45) mins.push({ i, v });
      }
      mins.sort((a, b) => a.v - b.v);
      for (const m of mins.slice(0, 3)) {
        const side = -Math.sign(T.kappa[m.i]) || 1;
        if (stands.some((s) => Math.min(Math.abs(s.i - m.i), N - Math.abs(s.i - m.i)) < 80)) continue;
        stands.push({ i: m.i, side, len: 140 });
      }
    }
  }
  const treeClear = []; // { x, y, r } in sim coords so trees never clip into buildings or stands
  for (const st of stands) {
    const wall = st.side === 1 ? T.wallL : T.wallR;
    const g = new THREE.Group();
    const i = st.i;
    const rows = 16, rowD = 0.85, rowH = 0.48;
    const base = wall[i] + 6;
    const wx = T.x[i] + T.nx[i] * st.side * base, wy = T.y[i] + T.ny[i] * st.side * base;
    const pos0 = V(wx, wy, T.h[i]);
    g.position.copy(pos0);
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);
    // local: x along track, z positive away from track if side=-1... compute outward direction sign in local z
    const out = st.side === 1 ? -1 : 1; // sim left maps to three -z
    const depth = rows * rowD, y0 = 1.4, y1 = y0 + rows * rowH;
    {
      // raked seating deck
      const dg = new THREE.BufferGeometry();
      const L = st.len / 2;
      dg.setAttribute('position', new THREE.Float32BufferAttribute([-L, y0, 0, L, y0, 0, L, y1, out * depth, -L, y1, out * depth], 3));
      const ur = st.len / 16.5;
      dg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, ur, 0, ur, 1, 0, 1], 2));
      dg.setIndex(out > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]);
      dg.computeVertexNormals();
      const deck = new THREE.Mesh(dg, crowdMat); deck.receiveShadow = true; g.add(deck);
      if (T.def.stands) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(st.len, 8, depth + 0.6), standMat);
        plinth.position.set(0, -4, out * (depth / 2)); g.add(plinth);
      }
      const front = new THREE.Mesh(new THREE.BoxGeometry(st.len, y0, 0.3), standMat); front.position.set(0, y0 / 2, out * 0.1); g.add(front);
      const back = new THREE.Mesh(new THREE.BoxGeometry(st.len, y1 + 1.2, 0.4), standMat); back.position.set(0, (y1 + 1.2) / 2, out * (depth + 0.2)); back.castShadow = true; g.add(back);
      for (const sx of [-1, 1]) {
        const sg = new THREE.BufferGeometry();
        sg.setAttribute('position', new THREE.Float32BufferAttribute([sx * L, 0, 0, sx * L, y0, 0, sx * L, y1, out * depth, sx * L, 0, out * depth], 3));
        sg.setIndex([0, 1, 2, 0, 2, 3]); sg.computeVertexNormals();
        const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: 0x9aa1aa, roughness: 0.8, side: THREE.DoubleSide })); g.add(sm);
      }
      for (let s = -L - 8; s <= L + 8; s += 20) {
        treeClear.push({ x: wx + T.tx[i] * s + T.nx[i] * st.side * (depth * 0.5), y: wy + T.ty[i] * s + T.ny[i] * st.side * (depth * 0.5), r: 16 });
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(st.len + 4, 0.3, rows * rowD + 3), roofMat);
    roof.position.set(0, rows * rowH + 6.2, out * (rows * rowD) / 2);
    roof.rotation.x = out * 0.06;
    roof.castShadow = true;
    g.add(roof);
    for (let k = -st.len / 2 + 5; k <= st.len / 2 - 5; k += 20) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.4, rows * rowH + 5, 0.4), standMat);
      col.position.set(k, (rows * rowH + 5) / 2, out * rows * rowD);
      g.add(col);
    }
    root.add(g);
  }
  const surfaces = { track: trackMat, line: lineMat, ...edges };
  if (oval) {
    buildIndianapolis(root, T, hasNight, opts.conditions, surfaces, gridMat, sf.material);
  } else if (sc === waldring) {
    buildHallbergVenue(root, T, { night: hasNight, surfaces, grid: gridMat, finish: sf.material });
  } else if (T.id === 'meadow') {
    buildMeadowSigns(root, T);
  } else if (T.id === 'ardennes') {
    const lm = buildArdennesLandmarks(root, T, { heightAt, night: hasNight });
    treeClear.push(...lm.clearZones);
  } else if (styria) {
    root.userData.woodland = woodland;
    buildStyriaVenue(root, T, heightAt);
  } else if (aerodrome) {
    treeClear.push(...buildAerodromeVenue(root, T, heightAt));
  } else if (santerno) {
    treeClear.push(...buildSanternoVenue(root, T, heightAt));
  } else if (crossing) {
    treeClear.push(...buildCrossingVenue(root, T, heightAt, hasNight));
  } else if (monza) {
    treeClear.push(...buildMonzaVenue(root, T, heightAt, hasNight));
  } else if (sakhir) {
    treeClear.push(...buildVenue(root, T, { heightAt, night: hasNight, surfaces, grid: gridMat, finish: sf.material }));
  }

  // ---------- trees: painted cross-billboards (alpha-tested, cast real shadows)
  {
    const kinds = [...new Set(sc.kinds)];
    const spots = Object.fromEntries(kinds.map((k) => [k, []]));
    let placed = 0, tries = 0;
    const dense = sc.kinds[0] === 'pine' || sc.tightForest;
    const edgePad = sc.tightForest ? 5.5 : 9;
    const clumpMin = sc.tightForest ? 0.25 : dense ? 0.36 : 0.47;
    const clearBlocked = (x, y) => {
      if (T.pit?.clearance?.(x, y, 7)) return true;
      for (let k = 0; k < treeClear.length; k++) {
        const z = treeClear[k];
        if ((x - z.x) ** 2 + (y - z.y) ** 2 < z.r * z.r) return true;
      }
      return false;
    };
    sc.treeBelts?.(T, spots, heightAt, clearBlocked);
    const ordinals = Object.fromEntries(kinds.map(kind => [kind, spots[kind].length]));
    while (placed < sc.count && tries < sc.count * 30) {
      tries++;
      const x = X0 + 200 + rnd() * (X1 - X0 - 400), y = Y0 + 200 + rnd() * (Y1 - Y0 - 400);
      const r = heightAt(x, y);
      if (r.dist < r.wl + edgePad) continue;
      if (!dense && r.dist > 500 && rnd() < 0.85) continue;
      if (sc.sea && r.h < seaLevel + 3) continue;
      if (styria ? !woodland(x, y) : fbm(x * 0.006 + 7, y * 0.006) < clumpMin) continue; // clumps and clearings
      if (T.ardennes && Math.max(Math.abs(x), Math.abs(y)) < 1130 && rnd() > .1 + valleySample(x, -y, true)) continue;
      if (treeClear.length && clearBlocked(x, y)) continue;
      const kind = sc.kinds[Math.floor(rnd() * sc.kinds.length)];
      const scale = 0.7 + rnd() * 0.75, rotation = rnd() * Math.PI;
      // Count candidates before thinning, so removed trees are never replaced
      // elsewhere and each retained tree keeps its original scale and colour.
      const ordinal = ordinals[kind]++;
      placed++;
      if (sc.keepTree) {
        // The terrain lookup covers two 40 m cells in each direction. Near
        // the thinning boundary a closer road may be past that search box.
        if (r.dist > 120 && r.dist < 180) r.dist = nearest(x, y, 4).dist;
        if (!sc.keepTree(r, rotation)) continue;
      }
      const ground = grid && r.dist > 220 ? root.userData.terrainHeight(x, -y) : r.h;
      spots[kind].push([x, ground - 0.25, -y, scale, rotation, ordinal]);
    }
    sc.plant?.(T, spots, heightAt, clearBlocked);
    // The scenery pass knows the final building footprints and shadow ranges.
    // Hand it the placements directly instead of building a throwaway forest.
    root.userData.treeSpots = { spots, tint: new THREE.Color(...activeTime.tint), cell: sc.treeCell, sections: sc.treeSections };
  }

  // sponsor bridge over the second DRS straight (or mid-lap); skip circuits with their own bridges
  if (T.id !== 'ardennes' && T.id !== 'styria' && T.id !== 'meadow' && sc !== waldring && !T.edges) {
    const z = T.drs[1] || T.drs[0];
    const i = z ? Math.floor((z.start + (z.end > z.start ? z.end : z.end + N)) / 2) % N : Math.floor(N / 2);
    const g = new THREE.Group();
    g.position.copy(V(T.x[i], T.y[i], T.h[i]));
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]);
    const span = Math.min(T.wallL[i], T.wallR[i]) * 2 + 2;
    const bt = TX.adBoards(); bt.repeat.set(span / 40, 1);
    const adFace = new THREE.MeshStandardMaterial({ map: bt });
    const board = new THREE.Mesh(new THREE.BoxGeometry(span, 2.6, 2.2), [standMat, standMat, standMat, standMat, adFace, adFace]);
    // put the ad faces toward the cars (local x)
    board.rotation.y = Math.PI / 2;
    board.position.y = 8.5; board.castShadow = true;
    g.add(board);
    for (const s of [-1, 1]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1, 9.8, 1), standMat);
      pil.position.set(0, 4.9, s * (span / 2 - 0.5)); g.add(pil);
    }
    root.add(g);
  }

  // braking marker boards (150 / 100 / 50) before the big stops
  if (prof && !T.edges && !T.def.brakingBoards && T.id !== 'meadow') {
    const bmats = { 150: TX.boardNumber('150'), 100: TX.boardNumber('100'), 50: TX.boardNumber('50') };
    for (let i = 0; i < N; i++) {
      const a = prof[i], b = prof[(i + 1) % N], c = prof[(i - 1 + N) % N];
      if (!(c <= a + 1e-6 && b < a - 0.02)) continue;
      // find the drop
      let j = i, guard = 0;
      while (prof[(j + 1) % N] < prof[j % N] + 1e-6 && guard++ < 400) j++;
      const drop = a - prof[j % N];
      // the big stops get 150/100/50; slower corners that need only a dab still get 100/50
      const slow = prof[j % N] < 46 && drop >= 5;
      if (drop < 18 && !slow) continue;
      const side = -Math.sign(T.kappa[j % N]) || 1;
      for (const m of drop >= 18 ? [150, 100, 50] : [100, 50]) {
        const k = (j - Math.round(m / T.ds) + N) % N;
        if (T.pit.releaseAtLimit && T.pit.zone[k] && side === T.pit.side) continue;
        const wall = side === 1 ? T.wallL : T.wallR;
        const d = side * (Math.min(wall[k], w2 + 8) - 1.2);
        const board = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1), new THREE.MeshStandardMaterial({ map: bmats[m], roughness: 0.6, side: THREE.DoubleSide }));
        board.position.copy(V(T.x[k] + T.nx[k] * d, T.y[k] + T.ny[k] * d, T.h[k] + camberY(T, k, d) + 1.4));
        board.rotation.y = Math.atan2(T.ty[k], T.tx[k]) - Math.PI / 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), standMat);
        leg.position.copy(board.position); leg.position.y -= 0.9;
        root.add(board, leg);
      }
    }
  }

  // distant skyline for the desert / coastal tracks
  if (T.def.scenery !== 'forest' && sc.town !== false) {
    const desertSky = T.def.scenery === 'desert';
    const ftex = DT.facade(hasNight ? 0.07 : 0.0);
    const bmat = new THREE.MeshStandardMaterial({ map: ftex, color: desertSky ? 0xb9c4d0 : 0xf1eee6, roughness: desertSky ? 0.22 : 0.6, metalness: desertSky ? 0.55 : 0, emissiveMap: ftex, emissive: 0xffffff, emissiveIntensity: hasNight ? 0.25 : 0 });
    const geos = [];
    for (let k = 0; k < 90; k++) {
      const ang = rnd() * Math.PI * 2;
      const rad = Math.max(maxx - minx, maxy - miny) * 0.5 + 500 + rnd() * 500;
      const cx = (minx + maxx) / 2 + Math.cos(ang) * rad, cy = (miny + maxy) / 2 + Math.sin(ang) * rad;
      if (sc.sea && cy < seaY + 100) continue;
      const hgt = T.def.scenery === 'desert' ? 30 + rnd() * 180 : 8 + rnd() * 14;
      const wd = T.def.scenery === 'desert' ? 20 + rnd() * 30 : 12 + rnd() * 20;
      const g = new THREE.BoxGeometry(wd, hgt, wd * (0.6 + rnd()));
      { const uvA = g.attributes.uv; for (let q2 = 0; q2 < uvA.count; q2++) uvA.setXY(q2, uvA.getX(q2) * Math.max(1, Math.round(wd / 26)), uvA.getY(q2) * Math.max(1, Math.round(hgt / 55))); }
      g.rotateY(rnd() * Math.PI);
      g.translate(cx, far(cx, cy) + hgt / 2 - 2, -cy);
      geos.push(g);
    }
    if (geos.length) root.add(new THREE.Mesh(mergeGeometries(geos), bmat));
  }

  // ---------- distant ridges for depth (clouds are part of the sky dome)
  if (!aerodrome && !oval) atmo.addHorizon(root, { cx: (minx + maxx) / 2, cz: -(miny + maxy) / 2, radius: Math.max(maxx - minx, maxy - miny) / 2 + 3600, baseY: havg, sea: !!sc.sea });

  return surfaces;
}

function standardEdges(root, T, sc, asp) {
  const w2 = T.width / 2;
  // kerbs: supports standard kerbs plus multi-type 3D sculpted kerbs, tall stepped kerbs,
  // chicane anti-cut sausage kerbs (baguettes), wide fluted exit kerbs and green astroturf strips.
  const [kc1, kc2] = T.def.kerbColors || ['#b81a1f', '#dcdcd8'];
  const kerbTex = TX.kerb(kc1, kc2, false);
  const kerbRelief = new THREE.Vector2(0.7, 0.7);
  const kerbMat = new THREE.MeshStandardMaterial({ map: kerbTex, normalMap: TX.kerbNormal(false), normalScale: kerbRelief, roughness: 0.6 });
  const hasMultiKerb = T.kerbL.some((v) => v > 1) || T.kerbR.some((v) => v > 1);
  const kerbStepMat = hasMultiKerb ? new THREE.MeshStandardMaterial({ map: TX.kerb(kc1, kc2, true), normalMap: TX.kerbNormal(true), normalScale: kerbRelief, roughness: 0.58 }) : null;
  const sausageMat = T.def.antiCuts ? new THREE.MeshStandardMaterial({ map: TX.sausageKerb(), roughness: 0.59 }) : null;
  const astroMat = hasMultiKerb ? new THREE.MeshStandardMaterial({ map: TX.astroturf(), roughness: 0.92 }) : null;
  for (const side of [1, -1]) {
    const flags = side === 1 ? T.kerbL : T.kerbR;
    const addKerb = (g, mat, cast = false) => {
      if (!g.index.count) return;
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = cast; root.add(m);
    };
    if (!hasMultiKerb) {
      // ramp kerb: rises away from the track to a rounded crest, then drops to the verge
      addKerb(ribbon(T, {
        d0: () => side * (w2 - 0.05), d1: () => side * (w2 + stripWidths[1]), cols: 6, vScale: 2.2, uRepeat: 1,
        y: (i, t) => rampHeight(t),
        mask: (i) => flags[i],
      }), kerbMat, true);
    } else {
      // Multiple painted profiles can overlap at the ends of an apex.
      for (const type of [1, 2, 3, 4, 5]) {
        if (!flags.includes(type)) continue;
        const width = stripWidths[type];
        const stepped = type === 2 || type === 3;
        addKerb(ribbon(T, {
          d0: () => side * (w2 - 0.05), d1: () => side * (w2 + width),
          cols: type === 2 ? 5 : type === 5 ? 3 : 4, vScale: [0, 2.2, 2, 1.9, 2.4, 2.2][type], uRepeat: 1,
          y: (i, t) => stripHeight(type, i, t),
          mask: i => flags[i] === type,
        }), stepped ? kerbStepMat : kerbMat, type <= 3);
        if (type === 2 || type === 4) {
          addKerb(ribbon(T, {
            d0: () => side * (w2 + (type === 2 ? 1.52 : 2.06)),
            d1: () => side * (w2 + (type === 2 ? 2.68 : 3.65)), uScale: 1 / 2.2, vScale: 3.5,
            y: () => -0.004, mask: i => flags[i] === type,
          }), astroMat);
        }
      }
      for (const k of T.def.antiCuts ?? []) {
        if (k.side === side) addKerb(antiCutGeometry(T, k), sausageMat, true);
      }
    }
  }

  // verges: asphalt strip, paved runoff (plain or striped), gravel traps, grass
  const runMat = runoffSurface(asp);
  const hasStriped = T.runoffL.some((v) => v >= 2) || T.runoffR.some((v) => v >= 2);
  const [rc1, rc2] = T.def.runoffColors || ['#a81e24', '#c9a21b'];
  const stripedMat = hasStriped ? new THREE.MeshStandardMaterial({ map: TX.ardennesRunoff(rc1, rc2), roughness: 0.88 }) : null;
  const gv = TX.gravel();
  const gravelMat = gravelSurface(gv);
  const mg = sc.sandy ? TX.sand() : TX.mowedGrass(sc.grass, sc.dry);
  const vergeMat = grassSurface(mg, { base: sc.sandy ? [222, 184, 130] : sc.grass, dry: sc.dry, stripe: sc.sandy ? 0 : 0.085, verge: { edge: w2 + 1.4 }, sandy: !!sc.sandy });
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x2a5d9c, roughness: 0.8 });
  for (const side of [1, -1]) {
    const kerbF = side === 1 ? T.kerbL : T.kerbR;
    const ro = side === 1 ? T.runoffL : T.runoffR;
    const wall = side === 1 ? T.wallL : T.wallR;
    const add = (g, mat) => { if (!g.index.count) return; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; root.add(m); };
    // Back the narrow flat strips and the seams of the raised anti-cuts.
    add(ribbon(T, { d0: () => side * (w2 + 0.1), d1: () => side * (w2 + 1.4), mask: (i) => !kerbF[i] || kerbF[i] === 5 || sc === waldring, uScale: 1 / 7, vScale: 7, y: () => -0.005 }), runMat);
    add(ribbon(T, { d0: () => side * (w2 + 1.4), d1: (i) => side * Math.min(wall[i], w2 + 9), mask: (i) => ro[i] === 1, uScale: 1 / 7, vScale: 7, y: () => -0.01 }), runMat);
    add(ribbon(T, { d0: () => side * (w2 + 2.6), d1: () => side * (w2 + 3.2), mask: (i) => ro[i] === 1 && !hasMultiKerb, y: () => 0.0 }), blueMat);
    if (hasStriped) {
      // style 2: striped high-friction tarmac + gravel behind
      add(ribbon(T, { d0: () => side * (w2 + 1.4), d1: (i) => side * Math.min(wall[i], w2 + 9), mask: (i) => ro[i] === 2, uScale: 1 / 8, vScale: 8, y: () => -0.01 }), stripedMat);
      // style 3: wide striped paved escape runoff all the way to the barrier
      add(ribbon(T, { d0: () => side * (w2 + 1.4), d1: (i) => side * (wall[i] - 0.1), mask: (i) => ro[i] === 3, uScale: 1 / 8, vScale: 8, y: () => -0.01 }), stripedMat);
    }
    add(ribbon(T, { d0: () => side * (w2 + 9), d1: (i) => side * (wall[i] - 0.1), mask: (i) => (ro[i] === 1 || ro[i] === 2) && wall[i] > w2 + 9.5, uScale: 1 / GRAVEL_TILE, vScale: GRAVEL_TILE, y: () => -0.03 }), gravelMat);
    add(ribbon(T, { d0: () => side * (w2 + 1.4), d1: (i) => side * (wall[i] + 0.5), mask: (i) => !ro[i], uScale: 1 / 20, vScale: 14, y: (i, t) => -0.03 - t * 0.05 }), vergeMat);
  }

  return { run: runMat, kerb: kerbMat, kerbStep: kerbStepMat, sausage: sausageMat, astroturf: astroMat, striped: stripedMat, gravel: gravelMat, verge: vergeMat };
}
