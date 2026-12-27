// The rear strip and centre glass share a camera. The right monitor shares
// the right wing camera. Each bit represents one render, however many surfaces use it.
import * as THREE from 'three';

const CENTRE = 1, LEFT = 2, RIGHT = 4, BOTH = LEFT | RIGHT;
const WING_ASPECT = 392 / 160;

// One entry per game frame. GTs interleave three views. The other cars
// can show the strip independently of their pair of wing mirrors.
// Give the dashboard monitor more pixels than the small outboard glass.
export const MIRROR_PRESETS = {
  low: {
    cabin: [CENTRE, LEFT, RIGHT], wings: [0, LEFT, RIGHT], strip: [CENTRE, 0],
    width: 384, wingHeight: 80, monitorHeight: 100, far: 160,
  },
  med: {
    cabin: [BOTH, CENTRE, LEFT, RIGHT, CENTRE], wings: [LEFT, RIGHT], strip: [CENTRE, 0, CENTRE],
    width: 512, wingHeight: 100, monitorHeight: 120, far: 200,
  },
  high: {
    cabin: [BOTH, CENTRE], wings: [BOTH, LEFT, RIGHT], strip: [CENTRE],
    width: 576, wingHeight: 120, monitorHeight: 160, far: 240,
  },
};

export class Mirror {
  constructor(renderer) {
    this.renderer = renderer;
    this.preset = MIRROR_PRESETS.high;
    // Single-sampled HDR targets. The centre view no longer needs an MSAA resolve.
    this.rt = new THREE.WebGLRenderTarget(this.preset.width, this.preset.width / 4, { type: THREE.HalfFloatType });
    this.cam = new THREE.PerspectiveCamera(21, 4, 0.6, this.preset.far);
    this.hud = new THREE.Scene();
    this.hudCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.PlaneGeometry(2, 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // mirror image
    this.quad = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.rt.texture, depthTest: false, depthWrite: false }));
    this.quad.frustumCulled = false;
    this.hud.add(this.quad);
    this.reset();
    this._v = new THREE.Vector3();
  }

  reset() {
    this.active = this.tick = 0;
    this.ready = false;
    this.canProbe = true;
  }

  // Resize in place so the glass, monitor and HUD keep their texture references.
  configure(preset) {
    this.preset = preset;
    this.rt.setSize(preset.width, preset.width / 4);
    this.cam.far = preset.far;
    this.cam.updateProjectionMatrix();
    for (const {mesh, side, camera, target} of this.wings || []) {
      const {vehicle, cockpit} = mesh.parent.userData;
      const height = side > 0 && cockpit?.rightMonitor ? preset.monitorHeight : preset.wingHeight;
      target.setSize(Math.round(height * WING_ASPECT), height);
      camera.far = vehicle === 'mercedes' ? Math.min(195, preset.far) : preset.far;
      camera.updateProjectionMatrix();
    }
    this.reset();
  }

  setWings(mirrors) {
    for (const wing of this.wings || []) {
      wing.target.dispose();
      for (const panel of wing.panels) panel.clipped.dispose();
    }
    this.hasCenter = !!mirrors?.some(m => m.side === 0);
    this.wings = mirrors?.filter(m => m.side).map(({mesh, side, aspect = WING_ASPECT}) => ({
      side, mesh, panels: [],
      target: new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }),
      camera: new THREE.PerspectiveCamera(mesh.parent.userData.vehicle === 'volante' || mesh.parent.userData.cockpit?.evo ? 26 : 25, aspect, .065),
    }));
    this.configure(this.preset);
    // Keep the rear bodywork as a distance cue in the Vantage, EVO,
    // prototypes and single-seaters.
    const cockpit = this.wings?.[0]?.mesh.parent.userData.cockpit;
    this.hideBody = this.hasCenter && !cockpit?.vantage && !cockpit?.evo;
    if (this.wings && !this.hideBody) {
      for (const wing of this.wings) clipBodyPanels(wing);
    }
  }

  texture(side) {
    return this.wings?.find(w => w.side === side)?.target.texture ?? this.rt.texture;
  }

  update(scene, car, psi, grade = 0, prepare, strip = !this.wings, wings = !!this.wings, banked = false) {
    const {cabin, strip: rear, wings: sides} = this.preset;
    const inCabin = wings && this.hasCenter;
    const active = (inCabin || strip ? CENTRE : 0) | (wings ? BOTH : 0);
    // Prime newly visible feeds immediately, including on return from looking back.
    const tick = this.tick++;
    let views = active & ~this.active;
    this.active = active;
    if (inCabin) views |= cabin[tick % cabin.length];
    else {
      if (strip) views |= rear[tick % rear.length];
      if (wings) views |= sides[tick % sides.length];
    }

    // Ultra's independent strip draws every frame. Let the reflection probe
    // advance on the single-wing frames even when that strip is present.
    const wingViews = views & BOTH;
    this.canProbe = !wingViews || (wingViews !== BOTH && (!(views & CENTRE) || rear.length === 1));
    if (views & CENTRE) this.renderRear(scene, car.position, psi, grade, prepare, banked && car.quaternion);
    if (!wingViews) return;

    const visible = car.visible;
    if (this.hideBody) car.visible = false;
    try {
      for (const {camera, mesh, side, target, panels} of this.wings) {
        if (!(views & (side > 0 ? RIGHT : LEFT))) continue;
        aimWing(camera, mesh, side, this._v);
        for (const panel of panels) panel.mesh.geometry = panel.clipped;
        try {
          this.renderView(scene, camera, target, prepare);
        } finally {
          for (const panel of panels) panel.mesh.geometry = panel.original;
        }
      }
    } finally {
      car.visible = visible;
    }
  }

  renderRear(scene, pos, psi, grade, prepare, chassis) {
    const c = this.cam;
    c.up.set(0, 1, 0);
    if (chassis) {
      c.up.applyQuaternion(chassis);
      c.position.set(-2.95, .98, 0).applyQuaternion(chassis).add(pos);
      c.lookAt(this._v.set(-40, .55, 0).applyQuaternion(chassis).add(pos));
    } else {
      const fx = Math.cos(psi), fz = -Math.sin(psi);
      c.position.set(pos.x - fx * 2.95, pos.y + 0.98 - grade * 2.95, pos.z - fz * 2.95);
      c.lookAt(this._v.set(pos.x - fx * 40, pos.y + 0.55 - grade * 40, pos.z - fz * 40));
    }
    this.renderView(scene, c, this.rt, prepare);
    this.ready = true;
  }

  renderView(scene, c, target, prepare) {
    const r = this.renderer, previous = r.getRenderTarget();
    prepare?.(c);
    const auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false; // reuse this frame's shadow map
    try {
      r.setRenderTarget(target);
      if (!r.autoClear) r.clear();
      r.render(scene, c);
    } finally {
      r.setRenderTarget(previous);
      r.shadowMap.autoUpdate = auto;
    }
  }

  // rect in CSS pixels from the top-left of the canvas
  draw(x, y, w, h, viewW, viewH) {
    if (!this.ready) return;
    const r = this.renderer, ac = r.autoClear;
    r.setRenderTarget(null);
    r.autoClear = false;
    r.setViewport(x, viewH - y - h, w, h);
    r.setScissor(x, viewH - y - h, w, h);
    r.setScissorTest(true);
    r.render(this.hud, this.hudCam);
    r.setScissorTest(false);
    r.setViewport(0, 0, viewW, viewH);
    r.autoClear = ac;
  }
}

// Glass and fixed body panels move together. Build an index per wing once
// and share the original vertex buffers, materials and sorting bounds. Only
// discard triangles whose three vertices lie outside the same side plane.
// Ignore near/far so a preset change never invalidates the index.
function clipBodyPanels({mesh: glass, side, camera, panels}) {
  const car = glass.parent;
  if (!car.userData.fixedPanels) return;
  aimWing(camera, glass, side);
  camera.updateMatrixWorld();
  const projection = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(car.matrixWorld);
  const v = new THREE.Vector4();
  for (const mesh of car.userData.fixedPanels) {
    const original = mesh.geometry;
    if (!original.index || original.index.count < 3000) continue;
    const pos = original.attributes.position, outside = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i), 1).applyMatrix4(projection);
      const w = v.w + .002; // margin for round-off as the car moves
      outside[i] = (v.x < -w ? 1 : 0) | (v.x > w ? 2 : 0) | (v.y < -w ? 4 : 0) | (v.y > w ? 8 : 0);
    }
    const index = original.index.array, kept = [];
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i], b = index[i+1], c = index[i+2];
      if (!(outside[a] & outside[b] & outside[c])) kept.push(a, b, c);
    }
    if (kept.length === index.length) continue;
    const clipped = new THREE.BufferGeometry();
    for (const key in original.attributes) clipped.setAttribute(key, original.attributes[key]);
    clipped.setIndex(kept);
    clipped.boundingSphere = original.boundingSphere;
    panels.push({mesh, original, clipped});
  }
}

// Use the actual glass origin and the sprung chassis' axes. Toe out just
// enough to retain a common view down the centreline behind the rear wing.
export function aimWing(camera, glass, side, aim = new THREE.Vector3()) {
  glass.getWorldPosition(camera.position);
  const chassis = glass.parent.matrixWorld;
  camera.up.set(0, 1, 0).transformDirection(chassis);
  const vehicle = glass.parent.userData.vehicle;
  const toe = glass.parent.userData.cockpit?.wingToe ?? (vehicle === 'mercedes' ? .425 : vehicle === 'volante' ? .36 : .28);
  aim.set(-1, vehicle === 'volante' ? -.049 : -.035, toe * side).transformDirection(chassis);
  camera.lookAt(aim.add(camera.position));
}
