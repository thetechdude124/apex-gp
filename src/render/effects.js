// GPU point-sprite particles: tyre smoke, dust and wet-weather spray (soft billowing puffs that
// take the light of the sun and sky, so a cloud has a bright side and a shaded side), and floor
// sparks (hot streaks along their flight path, bright enough to bloom).
import * as THREE from 'three';

class Pool {
  constructor(n, material) {
    this.n = n;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.max = new Float32Array(n);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.rot = new Float32Array(n);
    this.spin = new Float32Array(n);
    this.ground = new Float32Array(n); // the road height each particle bounces on (cars at different heights emit into one pool)
    this.tint = new Float32Array(n * 3).fill(1);
    this.next = 0;
    this.live = 0; // particles alive after the last update (nothing is uploaded or drawn while it is 0)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setAttribute('rot', new THREE.BufferAttribute(this.rot, 1));
    g.setAttribute('tint', new THREE.BufferAttribute(this.tint, 3));
    this.points = new THREE.Points(g, material);
    this.points.frustumCulled = false;
    // sprite size in pixels follows the target being drawn into and the lens (main view, mirror, any resolution)
    this.points.onBeforeRender = (renderer, scene, camera) => {
      const rt = renderer.getRenderTarget();
      const h = rt ? rt.height : renderer.getDrawingBufferSize(_size).y;
      material.uniforms.scale.value = h * 0.5 * camera.projectionMatrix.elements[5];
    };
  }
  emit(x, y, z, vx, vy, vz, life, size, grow = 0, tint = null, ground = -1e9) {
    const i = this.next; this.next = (this.next + 1) % this.n;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.ground[i] = ground;
    this.life[i] = life; this.max[i] = life; this.size[i] = size; this.grow[i] = grow;
    this.rot[i] = Math.random() * 6.283; this.spin[i] = (Math.random() - 0.5) * 1.6;
    if (tint) { this.tint[i * 3] = tint[0]; this.tint[i * 3 + 1] = tint[1]; this.tint[i * 3 + 2] = tint[2]; }
    else { this.tint[i * 3] = this.tint[i * 3 + 1] = this.tint[i * 3 + 2] = 1; }
    this.tintDirty = true;
    this.live++;
  }
  update(dt, gravity, drag, fade) {
    if (!this.live) { this.points.visible = false; return; }
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      live++;
      const k = i * 3;
      this.vel[k + 1] -= gravity * dt;
      const dr = Math.max(0, 1 - drag * dt);
      this.vel[k] *= dr; this.vel[k + 1] *= dr; this.vel[k + 2] *= dr;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      if (gravity > 0 && this.pos[k + 1] < this.ground[i]) { this.pos[k + 1] = this.ground[i]; this.vel[k + 1] *= -0.3; }
      this.size[i] += this.grow[i] * dt;
      this.rot[i] += this.spin[i] * dt;
      const t = this.life[i] / this.max[i];
      this.alpha[i] = fade(t);
    }
    this.live = live;
    this.points.visible = true;
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true; a.size.needsUpdate = true; a.alpha.needsUpdate = true; a.rot.needsUpdate = true;
    if (this.tintDirty) { a.tint.needsUpdate = true; this.tintDirty = false; }
  }
  clear() { this.life.fill(0); this.alpha.fill(0); this.live = 0; this.points.visible = false; }
}
const _size = new THREE.Vector2();
const WRECK_TINT = [0.22, 0.22, 0.24];

// A lumpy cloud puff: alpha is the density, red a second, finer layer used to break up the shading.
function puffTexture() {
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const blobs = Array.from({ length: 16 }, () => { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.26; return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0.11 + rnd() * 0.13, 0.5 + rnd() * 0.5]; });
  const fine = Array.from({ length: 40 }, () => [rnd(), rnd(), 0.03 + rnd() * 0.07, rnd()]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S, v = (y + 0.5) / S;
    let den = 0, det = 0;
    for (const [bx, by, br, bw] of blobs) { const q = ((u - bx) ** 2 + (v - by) ** 2) / (br * br); if (q < 4) den += bw * Math.exp(-q * 1.6); }
    for (const [bx, by, br, bw] of fine) { const q = ((u - bx) ** 2 + (v - by) ** 2) / (br * br); if (q < 4) det += bw * Math.exp(-q * 2); }
    const edge = Math.max(0, 1 - Math.hypot(u - 0.5, v - 0.5) / 0.5); // nothing may touch the sprite's border
    const a = Math.min(1, den * 0.85) * Math.min(1, edge * 3.2);
    const k = (y * S + x) * 4;
    d[k] = Math.min(255, 110 + det * 150); d[k + 1] = 255; d[k + 2] = 255; d[k + 3] = Math.round(a * 255);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.premultiplyAlpha = false;
  return t;
}
// (sparks: a plain soft dot)
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d'), grd = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.4, 'rgba(255,255,255,0.5)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// `size` is the sprite's diameter in metres. The sprite is drawn a little nearer than its centre,
// which keeps most of a puff from being sliced off by the ground it is rolling over.
const vs = `
attribute float size; attribute float alpha; attribute float rot; attribute vec3 tint;
uniform float scale;
varying float vA; varying vec2 vRot; varying vec3 vTint;
void main(){
  vA = alpha; vRot = vec2(cos(rot), sin(rot)); vTint = tint;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.z += min(size * 0.35, -mv.z * 0.5);
  gl_PointSize = size * scale / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const puffFs = `
uniform sampler2D map; uniform vec3 color; uniform vec3 sunCol; uniform vec3 ambCol; uniform vec3 sunView; uniform float density;
varying float vA; varying vec2 vRot; varying vec3 vTint;
void main(){
  vec2 pc = gl_PointCoord - 0.5;
  vec4 t = texture2D(map, mat2(vRot.x, -vRot.y, vRot.y, vRot.x) * pc + 0.5);
  float a = t.a * vA * density;
  if (a < 0.004) discard;
  // a puff is a ball of droplets: the side facing the sun is bright, the far side lit by the sky only,
  // and the thin rim lets a little more light through than the dense core
  vec3 n = normalize(vec3(pc.x * 2.0, -pc.y * 2.0, 0.55));
  float lit = 0.5 + 0.5 * dot(n, sunView);
  float thin = 1.0 - t.a;
  vec3 light = ambCol + sunCol * (0.2 + 0.8 * lit * lit) * (0.8 + 0.5 * thin);
  gl_FragColor = vec4(color * vTint * light * (0.72 + 0.28 * t.r), a);
}`;

// Wreckage: pieces of bodywork thrown off in a crash. They fly, tumble, bounce and come to rest on
// the road, and lie there until they are cleared.
class Debris {
  constructor(scene, n = 220) {
    this.n = n; this.next = 0; this.live = 0;
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.25 }), n);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.visible = false;
    this.p = Array.from({ length: n }, () => ({ on: false, rest: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, ax: 0, ay: 0, az: 0, sx: 0, sy: 0, sz: 0, g: 0, life: 0 }));
    this.o = new THREE.Object3D(); this.c = new THREE.Color();
    this.o.scale.setScalar(0); this.o.updateMatrix();
    for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, this.o.matrix); this.mesh.setColorAt(i, this.c.set(0x111111)); }
    scene.add(this.mesh);
  }
  put(i) { const q = this.p[i], o = this.o; o.position.set(q.x, q.y, q.z); o.rotation.set(q.rx, q.ry, q.rz); o.scale.set(q.sx, q.sy, q.sz); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); }
  throw(x, y, z, vx, vy, vz, size, color, ground, dims = null) {
    const i = this.next, q = this.p[i]; this.next = (i + 1) % this.n;
    if (!q.on) this.live++;
    Object.assign(q, { on: true, rest: false, x, y, z, vx, vy, vz, g: ground, life: 60, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
      ax: (Math.random() - 0.5) * 22, ay: (Math.random() - 0.5) * 22, az: (Math.random() - 0.5) * 22, sx: size * (0.5 + Math.random()), sy: 0.012 + size * 0.1 * Math.random(), sz: size * (0.25 + 0.6 * Math.random()) });
    if (dims) { q.sx = dims[0]; q.sy = dims[1]; q.sz = dims[2]; }
    this.mesh.setColorAt(i, this.c.set(color)); this.mesh.instanceColor.needsUpdate = true; this.mesh.visible = true;
    this.put(i);
  }
  update(dt) {
    if (!this.live) return;
    let moved = false;
    for (let i = 0; i < this.n; i++) {
      const q = this.p[i];
      if (!q.on) continue;
      if ((q.life -= dt) <= 0) { q.on = false; q.sx = q.sy = q.sz = 0; this.live--; this.put(i); moved = true; continue; }
      if (q.rest) continue;
      q.vy -= 9.8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      q.rx += q.ax * dt; q.ry += q.ay * dt; q.rz += q.az * dt;
      const floor = q.g + q.sy * 0.5 + 0.01;
      if (q.y < floor) {
        q.y = floor; q.vy = -q.vy * 0.32; q.vx *= 0.62; q.vz *= 0.62; q.ax *= 0.5; q.ay *= 0.5; q.az *= 0.5;
        if (Math.abs(q.vy) < 0.6 && q.vx * q.vx + q.vz * q.vz < 0.4) { q.rest = true; q.rx = 0; q.rz = 0; } // lying flat
      }
      this.put(i); moved = true;
    }
    if (moved) this.mesh.instanceMatrix.needsUpdate = true;
    if (!this.live) this.mesh.visible = false;
  }
  clear() { for (let i = 0; i < this.n; i++) { const q = this.p[i]; if (q.on) { q.on = false; q.sx = q.sy = q.sz = 0; this.put(i); } } this.live = 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = false; }
}

// What a car leaves on a barrier: black rubber and scrapes, and a smear of its own paint.
let SCAR = null;
function scarTextures() {
  if (SCAR) return SCAR;
  const mk = (draw) => { const c = document.createElement('canvas'); c.width = 256; c.height = 96; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const streaks = (g, n, col, w) => { for (let k = 0; k < n; k++) { const y = 10 + Math.random() * 76, x = Math.random() * 120, len = 60 + Math.random() * 130; g.strokeStyle = col; g.globalAlpha = 0.25 + Math.random() * 0.6; g.lineWidth = w * (0.4 + Math.random()); g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + len * 0.3, y + (Math.random() - 0.5) * 10, x + len * 0.7, y + (Math.random() - 0.5) * 10, x + len, y + (Math.random() - 0.5) * 14); g.stroke(); } };
  SCAR = {
    black: mk((g) => { const r = g.createRadialGradient(128, 52, 4, 128, 52, 110); r.addColorStop(0, 'rgba(8,8,8,0.85)'); r.addColorStop(0.5, 'rgba(10,10,10,0.4)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 96); streaks(g, 26, '#050505', 5); streaks(g, 16, '#c9cdd3', 2.2); }),
    paint: mk((g) => { streaks(g, 16, '#ffffff', 8); }),
  };
  return SCAR;
}
class Scars {
  constructor(scene, n = 28) {
    const T = scarTextures(), geo = new THREE.PlaneGeometry(1, 1);
    const mat = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.next = 0;
    this.s = Array.from({ length: n }, () => { const g = new THREE.Group(), a = new THREE.Mesh(geo, mat(T.black)), b = new THREE.Mesh(geo, mat(T.paint)); b.position.z = 0.01; b.scale.set(0.9, 0.8, 1); g.add(a, b); g.visible = false; scene.add(g); return { g, b }; });
  }
  // pos: on the barrier's face; nx, nz: the way the face looks (toward the road); size by how hard the hit was
  add(pos, nx, nz, v, color) {
    const q = this.s[this.next]; this.next = (this.next + 1) % this.s.length;
    q.g.position.copy(pos); q.g.rotation.y = Math.atan2(nx, nz); q.g.scale.set(Math.min(7, 1.5 + v * 0.3), Math.min(1.0, 0.55 + v * 0.03), 1);
    q.b.material.color.set(color); q.g.visible = true;
  }
  clear() { for (const q of this.s) q.g.visible = false; }
}

export class Effects {
  constructor(scene) {
    const puff = puffTexture(), dot = dotTexture();
    const light = { sunCol: { value: new THREE.Color(1.1, 1.05, 1.0) }, ambCol: { value: new THREE.Color(0.4, 0.44, 0.5) }, sunView: { value: new THREE.Vector3(0.3, 0.8, 0.5) } }; // shared by smoke and spray
    this.light = light;
    this.smokeMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puff }, color: { value: new THREE.Color(0xd8d8d8) }, scale: { value: 600 }, density: { value: 1 }, ...light },
      vertexShader: vs, fragmentShader: puffFs, transparent: true, depthWrite: false,
    });
    this.sparkMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: dot }, scale: { value: 600 } },
      vertexShader: vs,
      fragmentShader: `uniform sampler2D map; varying float vA;
        void main(){ float a = texture2D(map, gl_PointCoord).a * min(1.0, vA * 2.5); if (a < 0.01) discard; gl_FragColor = vec4(mix(vec3(7.0, 1.6, 0.25), vec3(16.0, 10.0, 4.5), vA), a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    // wet-weather spray: big soft grey-white puffs that hang behind a car and hide what is ahead
    this.sprayMat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puff }, color: { value: new THREE.Color(0.78, 0.8, 0.83) }, scale: { value: 600 }, density: { value: 0.9 }, ...light },
      vertexShader: vs, fragmentShader: puffFs, transparent: true, depthWrite: false,
    });
    this.sprayPool = new Pool(3200, this.sprayMat);
    this.smoke = new Pool(2500, this.smokeMat);
    this.sparks = new Pool(1500, this.sparkMat);
    // spark trails: a short line from where each spark is to where it was a moment ago
    const sg = new THREE.BufferGeometry();
    this.trailPos = new Float32Array(this.sparks.n * 6);
    this.trailA = new Float32Array(this.sparks.n * 2);
    sg.setAttribute('position', new THREE.BufferAttribute(this.trailPos, 3));
    sg.setAttribute('alpha', new THREE.BufferAttribute(this.trailA, 1));
    this.trails = new THREE.LineSegments(sg, new THREE.ShaderMaterial({
      vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(mix(vec3(6.0, 1.3, 0.2), vec3(14.0, 8.5, 3.5), vA), min(1.0, vA * 2.0)); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.trails.frustumCulled = false;
    for (const p of [this.sprayPool, this.smoke, this.sparks]) { p.points.visible = false; p.points.renderOrder = 4; }
    this.trails.visible = false; this.trails.renderOrder = 4;
    scene.add(this.sprayPool.points, this.smoke.points, this.sparks.points, this.trails);
    this.dustTint = [0.78, 0.7, 0.58];
    this.wreckage = new Debris(scene);
    this.scars = new Scars(scene);
  }
  setSmokeColor(c) { this.smokeMat.uniforms.color.value.set(c); }
  // how the puffs are lit: direction to the sun in VIEW space, the sun's and the sky's light (linear RGB)
  setLight(sunView, sunCol, ambCol) {
    this.light.sunView.value.copy(sunView);
    this.light.sunCol.value.copy(sunCol);
    this.light.ambCol.value.copy(ambCol);
  }
  tyreSmoke(p, v, amount) {
    const n = Math.min(4, Math.ceil(amount * 3));
    for (let k = 0; k < n; k++) {
      this.smoke.emit(p.x + (Math.random() - 0.5) * 0.3, p.y + 0.3, p.z + (Math.random() - 0.5) * 0.3,
        v.x * 0.25 + (Math.random() - 0.5) * 1.5, 0.5 + Math.random() * 0.9, v.z * 0.25 + (Math.random() - 0.5) * 1.5,
        1.3 + Math.random() * 1.4, 0.55 + Math.random() * 0.35, 1.5 + Math.random() * 0.6);
    }
  }
  dust(p, v, color) {
    this.smoke.emit(p.x, p.y + 0.35, p.z, v.x * 0.3 + (Math.random() - 0.5) * 2, 0.8 + Math.random(), v.z * 0.3 + (Math.random() - 0.5) * 2, 1.2 + Math.random() * 0.5, 0.6, 1.7, this.dustTint);
  }
  // amount 0..1 (speed): a puff thrown up and back from a rear tyre on a wet road
  spray(p, v, amount) {
    this.sprayPool.emit(p.x + (Math.random() - 0.5) * 0.5, p.y + Math.random() * 0.3, p.z + (Math.random() - 0.5) * 0.5,
      v.x * 0.42 + (Math.random() - 0.5) * 2.2, 1.2 + Math.random() * 2.2 * amount, v.z * 0.42 + (Math.random() - 0.5) * 2.2,
      0.9 + Math.random() * 0.9, 0.7 + Math.random() * 0.45, 2.6 + 2.8 * amount);
  }
  spark(p, v, floorY) {
    for (let k = 0; k < 3; k++) {
      this.sparks.emit(p.x + (Math.random() - 0.5) * 0.6, p.y, p.z + (Math.random() - 0.5) * 0.6,
        v.x * (0.75 + Math.random() * 0.2) + (Math.random() - 0.5) * 4, Math.random() * 2.5, v.z * (0.75 + Math.random() * 0.2) + (Math.random() - 0.5) * 4,
        0.18 + Math.random() * 0.3, 0.05 + Math.random() * 0.045, 0, null, floorY);
    }
  }
  // A hit of v m/s at p (a car moving at vel): a shower of sparks, and from a hard one, bodywork.
  impact(p, vel, v, color, floorY) {
    const n = Math.min(40, Math.round(v * 2.5));
    for (let k = 0; k < n; k++) {
      this.sparks.emit(p.x + (Math.random() - 0.5) * 1.6, p.y + 0.1 + Math.random() * 0.4, p.z + (Math.random() - 0.5) * 1.6,
        vel.x * (0.8 + Math.random() * 0.4) + (Math.random() - 0.5) * (6 + v), 1 + Math.random() * (2 + v * 0.3), vel.z * (0.8 + Math.random() * 0.4) + (Math.random() - 0.5) * (6 + v),
        0.35 + Math.random() * 0.7, 0.06 + Math.random() * 0.06, 0, null, floorY);
    }
    if (v < 7) return;
    const pieces = Math.min(36, Math.round(6 + (v - 7) * 2.2));
    for (let k = 0; k < pieces; k++) {
      const big = k < 3 && v > 14; // a wing element or two among the splinters
      this.wreckage.throw(p.x + (Math.random() - 0.5) * 1.8, p.y + 0.2 + Math.random() * 0.5, p.z + (Math.random() - 0.5) * 1.8,
        vel.x * (0.7 + Math.random() * 0.6) + (Math.random() - 0.5) * (5 + v * 0.7), 2 + Math.random() * (3 + v * 0.3), vel.z * (0.7 + Math.random() * 0.6) + (Math.random() - 0.5) * (5 + v * 0.7), // (thrown on ahead as the car is stopped)
        big ? 0.3 + Math.random() * 0.35 : 0.07 + Math.random() * 0.2, Math.random() < 0.45 ? color : 0x0b0b0d, floorY);
    }
    for (let k = 0; k < 6; k++) this.smoke.emit(p.x, p.y + 0.4, p.z, vel.x * 0.3 + (Math.random() - 0.5) * 5, 1 + Math.random() * 2, vel.z * 0.3 + (Math.random() - 0.5) * 5, 1.5 + Math.random(), 0.9, 2.4, this.dustTint);
  }
  // The barrier takes the hit too: a mark where the car met it, and from a hard one, pieces of the
  // barrier itself knocked out onto the ground (pos: on its face; nx, nz: the way the face looks).
  wallHit(pos, nx, nz, v, color) {
    this.scars.add(pos, nx, nz, v, color);
    if (v < 8) return;
    const n = Math.min(9, Math.round((v - 6) * 0.7));
    for (let k = 0; k < n; k++) {
      const a = (Math.random() - 0.5) * 2.4, sp = 2 + Math.random() * (2 + v * 0.25);
      this.wreckage.throw(pos.x + nz * a + nx * 0.3, pos.y + Math.random() * 0.4, pos.z - nx * a + nz * 0.3, nx * sp + nz * a * 1.5, 1.5 + Math.random() * 3, nz * sp - nx * a * 1.5,
        0, k % 3 === 2 ? 0xc9302c : k % 3 === 1 ? 0xe8e8e8 : 0x0a0a0b, pos.y - 0.5, [0.62, 0.24, 0.62]);
    }
  }
  // a wrecked car smokes where it lies
  wreckSmoke(p) {
    this.smoke.emit(p.x + (Math.random() - 0.5) * 0.5, p.y + 0.5, p.z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.8, 1.4 + Math.random(), (Math.random() - 0.5) * 0.8, 2.6 + Math.random() * 1.5, 0.7, 1.6, WRECK_TINT);
  }
  update(dt) {
    this.wreckage.update(dt);
    this.smoke.update(dt, -0.3, 0.9, (t) => Math.min(1, (1 - t) * 6) * t * 0.55);
    this.sparks.update(dt, 9.8, 0.6, (t) => t);
    this.sprayPool.update(dt, 1.2, 1.5, (t) => Math.min(1, (1 - t) * 5) * t * 0.36);
    // trails follow the sparks
    const s = this.sparks, tp = this.trailPos, ta = this.trailA;
    this.trails.visible = s.live > 0;
    if (s.live > 0) {
      for (let i = 0; i < s.n; i++) {
        const k = i * 3, o = i * 6, a = s.alpha[i];
        ta[i * 2] = a; ta[i * 2 + 1] = 0;
        if (a <= 0) { tp[o] = tp[o + 3] = 0; tp[o + 1] = tp[o + 4] = -1e4; tp[o + 2] = tp[o + 5] = 0; continue; }
        tp[o] = s.pos[k]; tp[o + 1] = s.pos[k + 1]; tp[o + 2] = s.pos[k + 2];
        tp[o + 3] = s.pos[k] - s.vel[k] * 0.03; tp[o + 4] = Math.max(s.ground[i], s.pos[k + 1] - s.vel[k + 1] * 0.03); tp[o + 5] = s.pos[k + 2] - s.vel[k + 2] * 0.03;
      }
      const ga = this.trails.geometry.attributes;
      ga.position.needsUpdate = true; ga.alpha.needsUpdate = true;
    }
  }
  clear() { this.smoke.clear(); this.sparks.clear(); this.sprayPool.clear(); this.wreckage.clear(); this.scars.clear(); this.trails.visible = false; }
}
