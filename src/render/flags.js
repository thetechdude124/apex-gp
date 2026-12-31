// Trackside flag panels and the safety car.
// The panels are the light boards that stand at the marshal posts of a modern circuit: dark when
// the track is clear, flashing yellow before a stopped car, "SC" with the safety car out, green
// where the track is clear again. What each one shows comes from race.flagAt.
import * as THREE from 'three';
import { buildCar } from './carmodel.js';
import { camberY } from './ribbons.js';

const V = (x, y, h) => new THREE.Vector3(x, h, -y);
const EVERY = 280; // metres between panels

function tex(draw) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 96;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildFlagPanels(root, T) {
  const w2 = T.width / 2, P = T.pit, n = Math.max(6, Math.round(T.length / EVERY));
  const plain = tex((g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 96); });
  const sc = tex((g) => { g.fillStyle = '#ffd21a'; g.fillRect(0, 0, 128, 96); g.fillStyle = '#0a0a0a'; g.font = '900 78px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SC', 64, 52); });
  const frame = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.6, metalness: 0.3 });
  const post = new THREE.MeshStandardMaterial({ color: 0x70767c, metalness: 0.6, roughness: 0.45 });
  const face = new THREE.PlaneGeometry(1.5, 1.12), box = new THREE.BoxGeometry(1.7, 1.32, 0.16), leg = new THREE.CylinderGeometry(0.06, 0.06, 2.3, 6);
  const panels = [];
  function panel(i, g, height) {
    const b = new THREE.Mesh(box, frame); b.position.y = height; b.castShadow = true;
    const mat = new THREE.MeshBasicMaterial({ map: plain, color: 0x060606, toneMapped: false });
    const f = new THREE.Mesh(face, mat); f.position.set(0, height, 0.085);
    g.add(b, f);
    root.add(g);
    panels.push({ i, mat, was: '' });
  }
  // Street circuits can suspend the panels on the marshal-post brackets.
  if (root.userData.flagMounts) {
    for (const { i, centre, yaw } of root.userData.flagMounts) {
      const g = new THREE.Group();
      g.position.set(...centre);
      g.rotation.y = yaw;
      panel(i, g, 0);
    }
  } else for (let k = 0; k < n; k++) {
    const i = Math.round(((k + 0.35) / n) * T.N) % T.N;
    if (T.def.turns?.some(t => t.brakeAt != null && Math.abs(i * T.ds - t.brakeAt) < 25)) continue;
    // on the driver's left unless the pit complex is there; just in front of the barrier
    let s = P && P.zone[i] && P.side === 1 ? -1 : 1;
    if (Math.abs(T.kappa[i]) > 1 / 300) s = -Math.sign(T.kappa[i]); // in a corner: on the outside, where the driver is looking
    // On the banking the outer wall belongs to the continuous oval.
    const onOval = T.oval && s < 0 && T.wallR[i] < 10;
    if ((P && P.zone[i] && s === P.side) || T.edges?.[s].open?.[i] || (T.edges?.[s].hidden?.[i] && !onOval)) continue;
    const wall = s === 1 ? T.wallL[i] : T.wallR[i];
    // On the speedway the wall touches the road. Mount the post on its
    // top edge so the high lane is clear for a car running by the wall.
    const d = s * (T.bankHeight ? wall : T.edges ? wall - 0.65 : T.id === 'meadow' ? wall - 0.8 : Math.min(wall, w2 + 8) - 0.8);
    const at = (h) => V(T.x[i] + T.nx[i] * d, T.y[i] + T.ny[i] * d, T.h[i] + camberY(T, i, d) + h);
    const g = new THREE.Group();
    g.position.copy(at(0));
    g.rotation.y = Math.atan2(T.ty[i], T.tx[i]) - Math.PI / 2 - s * 0.35; // turned a little toward the road
    const l = new THREE.Mesh(leg, post); l.position.y = 1.15;
    g.add(l);
    panel(i, g, 2.9);
  }
  return {
    update(race, now) {
      const on = Math.floor(now * 2.6) % 2 === 0;
      for (const p of panels) {
        const fl = (race.mode === 'race' && race.flagAt(p.i)) || '';
        const key = fl + (fl === 'yellow' || fl === 'sc' ? on : '');
        if (key === p.was) continue;
        p.was = key;
        p.mat.map = fl === 'sc' && on ? sc : plain;
        p.mat.color.setHex(fl === 'green' ? 0x10e060 : fl === 'sc' ? (on ? 0xffffff : 0xffc400) : fl === 'yellow' ? (on ? 0xffc400 : 0x1a1400) : 0x060606);
      }
    },
    dispose() { plain.dispose(); sc.dispose(); face.dispose(); box.dispose(); leg.dispose(); frame.dispose(); post.dispose(); for (const p of panels) p.mat.dispose(); },
  };
}

// The safety car: a road-going GT with a light bar on the roof. It is not one of the race's cars;
// the race moves it (race.sc) and this only draws it there.
export function buildSafetyCar(scene, team) {
  const mesh = buildCar(team, 0, '#2a2a2a', 'ashford', false);
  const bar = new THREE.Group();
  const baseGeo = new THREE.BoxGeometry(0.16, 0.05, 0.9);
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.4 });
  const base = new THREE.Mesh(baseGeo, baseMat);
  const lampGeo = new THREE.BoxGeometry(0.14, 0.07, 0.36);
  const lamps = [-0.24, 0.24].map((z) => { const m = new THREE.Mesh(lampGeo, new THREE.MeshBasicMaterial({ color: 0xff9a00, toneMapped: false })); m.position.set(0, 0.06, z); bar.add(m); return m; });
  bar.add(base);
  const top = new THREE.Box3().setFromObject(mesh).max.y;
  bar.position.set(-0.35, top + 0.02, 0);
  mesh.add(bar);
  mesh.visible = false;
  scene.add(mesh);
  let spin = 0;
  return {
    mesh,
    update(race, dt, now) {
      const c = race.sc;
      mesh.visible = !!(c && c.vis);
      if (!mesh.visible) return;
      mesh.position.set(c.X, c.h, -c.Y);
      mesh.rotation.set(c.camber || 0, c.psi, c.pitch || 0, 'YZX');
      const ud = mesh.userData;
      spin += (c.v / 0.34) * dt;
      for (const w of ud.wheels || []) w.spin.rotation.z = -spin;
      if (ud.driver) ud.driver.visible = true;
      const on = Math.floor(now * 4) % 2;
      lamps.forEach((l, k) => l.material.color.setHex(!c.lights ? 0x10e060 : k === on ? 0xffa200 : 0x3a2400)); // amber while it leads; green when it is about to come in
    },
    dispose() {
      scene.remove(mesh);
      baseGeo.dispose(); baseMat.dispose(); lampGeo.dispose();
      for (const l of lamps) l.material.dispose();
      mesh.userData.dispose?.();
    },
  };
}
