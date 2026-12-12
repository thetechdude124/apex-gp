import * as THREE from 'three';

// Metres at a 60° vertical field of view. Grid rows are staggered by 8 m.
export const RIVAL_RANGES = {
  low:  { mid: 12, far: 34, tiny: 78,  hide: 320 },
  med:  { mid: 18, far: 52, tiny: 120, hide: 500 },
  high: { mid: 28, far: 80, tiny: 190, hide: 800 },
};

// Three updates matrices even under invisible parents. Skip the wheel,
// cockpit and driver hierarchy entirely when the static shell is in use.
export class VisibleGroup extends THREE.Group {
  updateMatrixWorld(force) {
    if (this.visible) super.updateMatrixWorld(force);
  }
}

export function fitRival(mesh, mid, far, tiny) {
  const detail = new VisibleGroup();
  detail.add(...mesh.children.slice());
  mid.visible = far.visible = tiny.visible = false;
  const group = new VisibleGroup();
  group.add(detail, mid, far, tiny);
  mesh.add(group);
  // Keep the simulation's mesh.visible flag separate from per-camera culling.
  mesh.userData.rival = { group, detail, mid, far, tiny, mainLevel: 0, mirrorLevel: 0 };
}

const frustum = new THREE.Frustum(), projection = new THREE.Matrix4();
// Covers the longest nose, both wing tips, and a margin for movement at
// the screen edge. Car roots are placed directly in world coordinates.
const bounds = new THREE.Sphere(new THREE.Vector3(), 3.8);

export function prepareRivals(cars, camera, ranges, mirror = false, focus = null) {
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  // A telephoto trackside shot magnifies distant cars. The 192px-high
  // rear-view strip needs less detail despite its narrow field of view.
  const scale = mirror ? .55 : Math.max(.75, camera.projectionMatrix.elements[5] / Math.sqrt(3));
  const limit = ranges.hide * Math.min(2, scale);
  const key = mirror ? 'mirrorLevel' : 'mainLevel';
  for (const car of cars) {
    const {mesh, e, pitAnim, wrecked} = car;
    const r = mesh.userData.rival;
    if (!r) continue;
    const d2 = mesh.position.distanceToSquared(camera.position);
    bounds.center.copy(mesh.position);
    r.group.visible = mesh.visible && d2 <= limit * limit && frustum.intersectsSphere(bounds);
    if (!r.group.visible) continue;
    // Switch back 10% closer, independently for each camera, so a car
    // hovering near a threshold doesn't change shape on alternate frames.
    const d = Math.sqrt(d2) / scale;
    const previous = r[key];
    // Only the rig can show a missing wheel or one being changed.
    let level = 0;
    if (e !== focus) {
      if (d >= ranges.tiny * (previous === 3 ? .9 : 1)) level = 3;
      else if (d >= ranges.far * (previous >= 2 ? .9 : 1)) level = 2;
      else if (!pitAnim && !wrecked && d >= ranges.mid * (previous >= 1 ? .9 : 1)) level = 1;
    }
    r[key] = level;
    r.detail.visible = level === 0;
    r.mid.visible = level === 1;
    r.far.visible = level === 2;
    r.tiny.visible = level === 3;
    // Whichever camera first needs the rig consumes this frame's pose.
    if (level === 0 && car.poseDetail) {
      car.poseDetail(car);
      car.poseDetail = null;
    }
  }
}
