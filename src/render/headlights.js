// Headlights for night sessions.
//
//   const hl = buildHeadlights(scene, cars, { pool });   // cars: [{ mesh, e }], after the cars are built
//   hl.update(camera, playerMesh);                        // every frame, once the cars are placed
//   hl.dispose();
//
// Every car carries a pair of glow flares at its lamps. Real beams are a small fixed pool of spot
// lights (their number never changes, so no shader is recompiled mid-race): one always belongs to
// the player, the rest go to whichever cars are nearest and fade out before they change hands.
import * as THREE from 'three';

let FLARE = null;
function flareTexture() {
  if (FLARE) return FLARE;
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.08, 'rgba(255,255,255,0.9)');
  r.addColorStop(0.22, 'rgba(210,228,255,0.3)'); r.addColorStop(0.5, 'rgba(170,200,255,0.07)'); r.addColorStop(1, 'rgba(150,190,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, S, S);
  // a thin horizontal streak, like a lens in the dark
  const h = g.createLinearGradient(0, 0, S, 0);
  h.addColorStop(0, 'rgba(190,215,255,0)'); h.addColorStop(0.5, 'rgba(220,235,255,0.5)'); h.addColorStop(1, 'rgba(190,215,255,0)');
  g.fillStyle = h; g.fillRect(0, S / 2 - 1.5, S, 3);
  FLARE = new THREE.CanvasTexture(c);
  FLARE.colorSpace = THREE.SRGBColorSpace;
  return FLARE;
}

const _f = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3();

export function buildHeadlights(scene, cars, { pool = 4, floodlit = false } = {}) {
  const lights = [];
  for (let i = 0; i < pool; i++) {
    const l = new THREE.SpotLight(0xe4edff, 0, 190, 0.6, 0.85, 0.8);
    l.castShadow = false;
    scene.add(l, l.target);
    lights.push(l);
  }
  const rigs = cars.map((c) => {
    const at = c.mesh.userData.lampAt || [2.3, 0.6, 0.6];
    const closed = !!c.mesh.userData.eye;
    const mat = new THREE.SpriteMaterial({ map: flareTexture(), color: new THREE.Color(0xdde9ff).multiplyScalar(closed ? 5 : 3.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
    // Keep the night driving light on unlit circuits without putting
    // a pair of headlamps on the SF21 nose.
    const sprites = c.mesh.userData.vehicle === 'formA' ? [] : [-1, 1].map((s) => {
      const sp = new THREE.Sprite(mat);
      sp.position.set(at[0] + 0.03, at[1], s * at[2]);
      sp.renderOrder = 6;
      (c.mesh.userData.rival?.group ?? c.mesh).add(sp);
      return sp;
    });
    return { c, at, closed, mat, sprites, d: 0, k: 0 };
  });
  const order = rigs.slice();

  return {
    update(camera, playerMesh, level = 1) {
      for (const r of rigs) {
        const m = r.c.mesh;
        _f.set(1, 0, 0).applyQuaternion(m.quaternion);
        _c.copy(camera.position).sub(m.position);
        const dist = _c.length(), forward = _f.dot(_c), facing = forward / Math.max(dist, 1e-3);
        // the flare is the lamp seen from in front; it grows a little with distance so far cars still read as lights
        // A roof camera or driver may be ahead of the car origin while
        // still sitting behind the lenses. Keep the actual beam on.
        // The Dallara has no headlamps. Retain the night driving light for visibility.
        const show = m.userData.vehicle === 'formB' ? 0 : THREE.MathUtils.smoothstep(facing, 0.02, 0.45)
          * THREE.MathUtils.smoothstep(forward, r.at[0], r.at[0] + .35);
        r.mat.opacity = show * level;
        const size = (r.closed ? 0.42 : 0.3) * (0.7 + 0.6 * show) * (1 + Math.min(dist, 260) * 0.012);
        for (const sp of r.sprites) { sp.visible = r.mat.opacity > 0.01; sp.scale.setScalar(size); }
        r.d = m === playerMesh ? -1 : m.position.distanceTo(playerMesh.position);
      }
      order.sort((a, b) => a.d - b.d);
      const cut = Math.min(110, order[pool] ? order[pool].d : 110);
      for (let i = 0; i < pool; i++) {
        const l = lights[i], r = order[i];
        if (!r) { l.intensity = 0; continue; }
        const m = r.c.mesh, mine = r.d < 0;
        const k = mine ? 1 : THREE.MathUtils.clamp((cut - r.d) / 18, 0, 1);
        l.intensity = (floodlit ? (mine ? 28 : 12) : (mine ? 72 : 24)) * k * level;
        // The source sits well above the nose and looks down the road. A lamp at its true height meets
        // the tarmac at such a shallow angle that the road stays black while everything upright burns
        // out; from up here the road ahead is lit and the car's own bodywork stays behind the cone.
        const up = mine ? 3.0 : 1.9;
        l.position.copy(_p.set(r.at[0] + 0.15, up, 0).applyQuaternion(m.quaternion).add(m.position));
        l.target.position.copy(_p.set(r.at[0] + (mine ? 38 : 27), 0, 0).applyQuaternion(m.quaternion).add(m.position));
        l.target.updateMatrixWorld();
      }
    },
    dispose() {
      for (const l of lights) { scene.remove(l, l.target); l.dispose(); }
      for (const r of rigs) { for (const sp of r.sprites) sp.removeFromParent(); r.mat.dispose(); }
    },
  };
}
