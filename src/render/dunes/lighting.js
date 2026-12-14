import * as THREE from 'three';
import { Batch, lin } from '../batch.js';
import { rng } from '../scenery_textures.js';
import { floodlightBatch } from '../floodlights.js';

// Low ancillary buildings with intermittent rows of lights on the horizon.
function horizon(root, mats, night, heightAt) {
  const R = rng(381), B = new Batch({ uv: false });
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
    // The foundations reach eight metres below grade. The rooftop housing
    // and the backs of the windows end inside the building.
    B.box(mats.paint, 20, height + 8, length, 0, (height - 8) / 2, 0, { color: stone, skip: 'b' });
    B.box(mats.paint, 21, 0.6, length + 1, 0, height, 0, { color: trim });
    B.box(mats.paint, 8, 2.3, 9, 2, height + 1, length / 2 - 7, { color: stone, skip: 'b' });
    B.box(mats.paint, 17, 12, 24, 9, -2, -length / 2 - 8, { color: trim, skip: 'b' });
    for (let j = 0; j < floors; j++) {
      const y = 2.4 + j * 4.2;
      B.box(mats.paint, 1.4, 0.28, length, -10.5, y + 1, 0, { color: trim, skip: 'r' });
      for (let i = 0; i < bays; i++) {
        const lit = night && R() < 0.55;
        const color = !lit ? glass : R() > 0.7 ? [0.85, 0.83, 0.72] : [0.74, 0.35, 0.09];
        B.box(lit ? mats.glow : mats.paint, 0.3, 1.4, 3, -10.1, y, i * 5 + 2.5 - length / 2, { color, skip: 'r' });
      }
    }
  }
  B.flush(root, () => ({ cast: false, receive: false }));
}

export function floodlights(root, T, mats, night, heightAt, clear, bridges) {
  const B = new Batch(), lamps = floodlightBatch(B, mats, night);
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
    lamps.mast(T, i, side, d, x, ground, z);
  }
  // Over the pit lane the housings are cantilevered from the terrace.
  const silver = lin('#bfc5c8');
  for (let i = 0; i <= 14; i += 2) {
    const z = 271 - i * 322 / 15;
    const m = new THREE.Matrix4().makeRotationY(-Math.PI / 2 + 0.2).setPosition(18, T.h[0], z);
    B.setFrame(m);
    B.beam(mats.steel, [0, 15.7, -1.2], [0, 18, 0], 0.25, { color: silver });
    B.beam(mats.steel, [0, 15.7, -5], [0, 18, 0], 0.15, { color: silver });
    lamps.fixture(m, 18, 18);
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
  lamps.addFlares(root);
  horizon(root, mats, night, heightAt);
}
