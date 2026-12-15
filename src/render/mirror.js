// Rear-view mirror: the scene is drawn a second time from a camera looking backwards behind the
// player's rear wing into a small off-screen target, and that image is put on screen (flipped
// left-to-right, like a real mirror) in a strip at the top of the view.
import * as THREE from 'three';

export class Mirror {
  constructor(renderer) {
    this.renderer = renderer;
    this.rt = new THREE.WebGLRenderTarget(768, 192, { type: THREE.HalfFloatType, samples: 2 });
    this.cam = new THREE.PerspectiveCamera(21, 4, 0.6, 700);
    this.hud = new THREE.Scene();
    this.hudCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.PlaneGeometry(2, 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); // mirror image
    this.quad = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.rt.texture, depthTest: false, depthWrite: false }));
    this.quad.frustumCulled = false;
    this.hud.add(this.quad);
    this.tick = 0;
    this.every = 2; // redraw the mirror every n-th frame
    this.ready = false;
    this._v = new THREE.Vector3();
  }

  // Two physical wing cameras. The extra display samples the same right
  // texture as the glass, so it costs no additional pass or frame of lag.
  setWings(mirrors) {
    for (const wing of this.wings || []) wing.target.dispose();
    this.wingTick = this.tick = 0;
    this.ready = false;
    this.hasCenter = !!mirrors?.some(m => m.side === 0);
    this.wings = mirrors?.filter(m => m.side).map(({mesh, side}) => ({
      side, mesh,
      target: new THREE.WebGLRenderTarget(392, 160, { type: THREE.HalfFloatType }),
      camera: new THREE.PerspectiveCamera(this.hasCenter ? 26 : 25, 392 / 160, .065, this.cam.far),
    }));
  }

  texture(side) {
    return this.wings?.find(w => w.side === side)?.target.texture ?? this.rt.texture;
  }

  updateWings(scene, prepare) {
    // Prime both on entry, then stagger renders, leaving room for probe
    // captures. The GT's three cameras share a 4 / 5 / 6 frame cycle.
    const period = this.hasCenter ? this.every + 2 : this.every === 2 ? 3 : this.every === 3 ? 4 : 6;
    const tick = this.wingTick++;
    let drew = false;
    for (const wing of this.wings) {
      const {mesh, side, target, camera} = wing;
      const slot = this.hasCenter ? (side > 0 ? 1 : 2) : (side > 0 ? 0 : Math.floor(period / 2));
      if (tick && tick % period !== slot) continue;
      if (camera.far !== this.cam.far) {
        camera.far = this.cam.far;
        camera.updateProjectionMatrix();
      }
      aimWing(camera, mesh, side, this._v);
      this.renderView(scene, camera, target, prepare);
      drew = true;
    }
    return drew;
  }

  // pos: car position (three coords), psi: heading, grade: road gradient
  update(scene, pos, psi, grade = 0, prepare, car) {
    if (car && this.hasCenter) {
      // Leave slot zero for the wide rear view. The 296's enclosed body
      // would obstruct the inboard part of the wing cameras' fields.
      const center = this.wingTick % (this.every + 2) === 0;
      const visible = car.visible;
      car.visible = false;
      try {
        const drew = this.updateWings(scene, prepare);
        if (!center) return drew;
      } finally { car.visible = visible; }
    } else if (this.tick++ % this.every && this.ready) return false;
    const c = this.cam;
    const fx = Math.cos(psi), fz = -Math.sin(psi);
    c.position.set(pos.x - fx * 2.95, pos.y + 0.98 - grade * 2.95, pos.z - fz * 2.95);
    c.lookAt(this._v.set(pos.x - fx * 40, pos.y + 0.55 - grade * 40, pos.z - fz * 40));
    this.renderView(scene, c, this.rt, prepare);
    this.ready = true;
    return true;
  }

  renderView(scene, c, target, prepare) {
    const r = this.renderer, previous = r.getRenderTarget();
    prepare?.(c);
    const auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false; // reuse this frame's shadow map
    try {
      r.setRenderTarget(target);
      r.clear();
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

// Use the actual glass origin and the sprung chassis' axes. Toe out just
// enough to retain a common view down the centreline behind the rear wing.
export function aimWing(camera, glass, side, aim = new THREE.Vector3()) {
  glass.getWorldPosition(camera.position);
  const chassis = glass.parent.matrixWorld;
  camera.up.set(0, 1, 0).transformDirection(chassis);
  const gt296 = glass.parent.userData.vehicle === 'volante';
  aim.set(-1, gt296 ? -.049 : -.035, (gt296 ? .36 : .28) * side).transformDirection(chassis);
  camera.lookAt(aim.add(camera.position));
}
