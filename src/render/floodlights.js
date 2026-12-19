import * as THREE from 'three';
import { lin } from './batch.js';
import { canvasTex, cnv } from './scenery_textures.js';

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
    uniforms: { uNight: root.userData.nightLevel ?? { value: 1 } },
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
      uniform float uNight;
      varying vec2 vP; varying float vIntensity;
      void main(){
        float r = length(vP);
        float bloom = .14 * exp(-r * 4.) + .46 * exp(-r * 11.);
        float ray = exp(-abs(vP.y) * 93.) * .24 + exp(-abs(vP.x) * 60.) * .09;
        float alpha = (bloom + ray) * (1. - smoothstep(.2, 1., r)) * vIntensity;
        gl_FragColor = vec4(.76,.87,1.,alpha * uNight);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 4;
  mesh.userData.noAO = true;
  root.add(mesh);
}

// Masts and roof-mounted banks share a lens texture and a single flare draw.
export function floodlightBatch(B, mats, night) {
  const lights = [], lamp = bank(night);
  lamp.userData.floodlamp = night;
  const silver = lin('#bfc5c8'), grey = lin('#414751'), zinc = lin('#8b9397');
  function mast(T, i, side, d, x, ground, z) {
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
  return { mast, fixture, addFlares(root) { if (night) flares(root, lights); } };
}
