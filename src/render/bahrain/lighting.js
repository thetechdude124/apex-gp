import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { canvasTex, cnv, rng } from '../scenery_textures.js';

function bank(night) {
  const [c, g] = cnv(512, 256);
  g.fillStyle = '#16191d'; g.fillRect(0, 0, 512, 256);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 6; x++) {
    const cx = 43 + x * 85, cy = 43 + y * 85;
    g.fillStyle = '#363a40'; g.fillRect(cx - 39, cy - 39, 78, 78);
    const beam = g.createRadialGradient(cx, cy, 2, cx, cy, 36);
    beam.addColorStop(0, '#ffffff'); beam.addColorStop(0.6, night ? '#f4faff' : '#aaaeb5');
    beam.addColorStop(0.9, night ? '#9db9da' : '#54585d'); beam.addColorStop(1, '#17191b');
    g.fillStyle = beam; g.fillRect(cx - 36, cy - 36, 72, 72);
  }
  return new THREE.MeshBasicMaterial({ map: canvasTex(c), color: night ? new THREE.Color(7, 7.5, 8) : 0xaaaaaa, vertexColors: true });
}

// One camera-facing flare per bank, fading towards the back of the lamp.
// The source is depth tested so a bridge or a grandstand can hide it.
function flares(root, lamps) {
  const geo = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  geo.setAttribute('centre', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flatMap(l => l.position)), 3));
  geo.setAttribute('aim', new THREE.InstancedBufferAttribute(new Float32Array(lamps.flatMap(l => l.aim)), 3));
  geo.instanceCount = lamps.length;
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `
      attribute vec3 centre, aim;
      varying vec2 vP; varying float vIntensity;
      void main(){
        vec4 p = viewMatrix * vec4(centre, 1.);
        float dist = length(p.xyz);
        float facing = dot(normalize(cameraPosition - centre), aim);
        vIntensity = smoothstep(-.1, .6, facing) * (1. - smoothstep(220., 740., dist));
        vP = position.xy * 2.;
        p.xy += position.xy * (15. + dist * .018);
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 vP; varying float vIntensity;
      void main(){
        float r = length(vP);
        float bloom = .14 * exp(-r * 4.) + .46 * exp(-r * 11.);
        float ray = exp(-abs(vP.y) * 93.) * .24 + exp(-abs(vP.x) * 60.) * .09;
        float alpha = (bloom + ray) * (1. - smoothstep(.2, 1., r)) * vIntensity;
        gl_FragColor = vec4(.76,.87,1.,alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  mesh.userData.noAO = true;
  root.add(mesh);
}

// Low ancillary buildings with intermittent rows of lights on the horizon.
function horizon(root, mats, night, heightAt) {
  const R = rng(381), B = new Batch();
  const stone = lin(night ? '#282628' : '#b3a693'), trim = lin(night ? '#353234' : '#dfd5bf');
  const glass = lin(night ? '#151622' : '#4c5860');
  for (let k = 0; k < 48; k++) {
    if (R() < 0.38) continue;
    const theta = 2 * Math.PI * (k + R() * 0.8) / 48;
    const x = 370 + (810 + 330 * R()) * Math.cos(theta), z = (1020 + 270 * R()) * Math.sin(theta);
    const h = heightAt(x, -z).h;
    B.setFrame(new THREE.Matrix4().makeRotationY(-theta).setPosition(x, h, z));
    const floors = Math.floor(1 + 3 * R()), height = 4.2 * floors;
    const bays = Math.floor(4 + 9 * R()), length = 5 * bays;
    B.box(mats.paint, 20, height + 8, length, 0, (height - 8) / 2, 0, { color: stone });
    B.box(mats.paint, 21, 0.6, length + 1, 0, height, 0, { color: trim });
    B.box(mats.paint, 8, 2.3, 9, 2, height + 1, length / 2 - 7, { color: stone });
    B.box(mats.paint, 17, 12, 24, 9, -2, -length / 2 - 8, { color: trim });
    for (let j = 0; j < floors; j++) {
      const y = 2.4 + j * 4.2;
      B.box(mats.paint, 1.4, 0.28, length, -10.5, y + 1, 0, { color: trim });
      for (let i = 0; i < bays; i++) {
        const lit = night && R() < 0.55;
        const color = !lit ? glass : R() > 0.7 ? [0.85, 0.83, 0.72] : [0.74, 0.35, 0.09];
        B.box(lit ? mats.glow : mats.paint, 0.3, 1.4, 3, -10.1, y, i * 5 + 2.5 - length / 2, { color });
      }
    }
  }
  B.flush(root, () => ({ cast: false, receive: false }));
}

export function floodlights(root, T, mats, night, heightAt, clear, bridges) {
  const lights = [], B = new Batch(), lamp = bank(night);
  const silver = lin('#bfc5c8'), grey = lin('#414751'), zinc = lin('#8b9397');
  const posts = [];
  root.userData.lightPosts = posts;
  function mast(i, side, d) {
    const x = T.x[i] + T.nx[i] * side * d, z = -T.y[i] - T.ny[i] * side * d;
    if (posts.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < 23 ** 2)) return;
    // In the infield the opposite carriageway may be very close.
    let blocked = false;
    T.hash.query(x, -z, 88, j => {
      const dx = x - T.x[j], dy = -z - T.y[j];
      const w = dx * T.nx[j] + dy * T.ny[j] > 0 ? T.wallL[j] : T.wallR[j];
      if (dx * dx + dy * dy < (w + 1) ** 2) blocked = true;
    });
    if (blocked || (x > 36 && x < 116 && z > -190 && z < 310)) return;
    if (clear.some(p => (p.x - x) ** 2 + (p.y + z) ** 2 < (p.r - 3) ** 2)) return;
    posts.push([x, z]);
    const ground = heightAt(x, -z).h;
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(T.ty[i], T.tx[i]) + (side < 0 ? Math.PI : 0) - side * 0.31);
    m.setPosition(x, ground, z);
    B.setFrame(m);
    const h = Math.max(18, 18 + 0.11 * d + T.h[i] - ground);
    B.box(mats.conc, 1.32, 2.2, 1.32, 0, -0.45, 0, { color: zinc });
    B.tube(mats.steel, [0, 0.6, 0], [0, h + 0.2, 0], 0.235, 8, { color: silver, r1: 0.105 });
    B.box(mats.paint, 0.35, 1.55, 0.31, 0, 1.63, 0.26, { color: grey });
    fixture(m, h, d);
  }
  function fixture(m, h, d) {
    B.box(mats.steel, 4.2, 0.24, 0.22, 0, h, 0, { color: zinc });
    for (const sx of [-1, 1]) B.beam(mats.steel, [0, h - 1.35, 0], [sx * 1.52, h, 0], 0.085, { color: silver });
    // Pitch the optical axis at the racing surface. The lens plate shares
    // the tilt of its enclosure and stays just proud of the aluminium lip.
    const tilt = Math.atan2(h, d + 4), c = Math.cos(tilt), s = Math.sin(tilt);
    B.box(mats.paint, 4.26, 2.16, 0.32, 0, h, 0.35, { color: grey, rx: tilt });
    const lens = (x, y) => [x, h + y * c - 0.19 * s, 0.35 + y * s + 0.19 * c];
    B.quad(lamp, lens(-2.08, -1), lens(2.08, -1), lens(2.08, 1), lens(-2.08, 1));
    if (night) lights.push({
      position: new THREE.Vector3(0, h - s * 0.45, 0.35 + c * 0.45).applyMatrix4(m).toArray(),
      aim: new THREE.Vector3(0, -s, c).transformDirection(m).toArray(),
    });
  }
  // Over the pit lane the housings are cantilevered from the terrace.
  for (let i = 0; i <= 14; i += 2) {
    const z = 271 - i * 322 / 15;
    const m = new THREE.Matrix4().makeRotationY(-Math.PI / 2 + 0.2).setPosition(18, T.h[0], z);
    B.setFrame(m);
    B.beam(mats.steel, [0, 15.7, -1.2], [0, 18, 0], 0.25, { color: silver });
    B.beam(mats.steel, [0, 15.7, -5], [0, 18, 0], 0.15, { color: silver });
    fixture(m, 18, 18);
  }
  B.flush(root, () => ({ cast: !night, receive: false }));
  for (const side of [1, -1]) {
    const { wall } = T.edges[side];
    let since = 0;
    for (let i = 0; i < T.N; i++) {
      const j = (i + 1) % T.N;
      const d = wall[i] + 3.4, e = wall[j] + 3.4;
      since += Math.hypot(T.x[i] - T.x[j] + side * (T.nx[i] * d - T.nx[j] * e),
        T.y[i] - T.y[j] + side * (T.ny[i] * d - T.ny[j] * e));
      if (since < 46 || bridges.some(s => Math.abs(s - i * T.ds) < 6)) continue;
      since = 0;
      mast(i, side, d);
    }
    B.flush(root, () => ({ cast: !night, receive: false }));
  }
  if (night) flares(root, lights);
  horizon(root, mats, night, heightAt);
}
