import * as THREE from 'three';
import { Batch } from '../batch.js';
import { floodlightBatch } from '../floodlights.js';
import { camberY } from '../ribbons.js';

// Share mast positions between the scenery, baked illumination on the
// ribbon vertices and the pair of local lights which pick out moving cars.
function masts(T) {
  const oval = T.oval ?? T, posts = [];
  function place(road, i, side, power) {
    const wall = road.edges[side].wall[i];
    const d = wall + 3.3;
    const x = road.x[i] + side * d * road.nx[i], z = -road.y[i] - side * d * road.ny[i];
    const y = road.h[i] + camberY(road, i, side * wall);
    // Lamp heads are angled slightly back along the road.
    const fx = road.x[i] + side * 2 * road.nx[i] - d * .3 * road.tx[i];
    const fz = -road.y[i] - side * 2 * road.ny[i] + d * .3 * road.ty[i];
    posts.push({ road, i, side, d, x, y, z, fx, fz, power });
  }
  // Leave one wider bay for the flagstand. On the backstretch the floodlights
  // follow the original oval rather than bending in with the chicane.
  for (let k = 1; k < 116; k++) {
    const bay = k === 1 ? .68 : k === 115 ? 115.32 : k;
    place(oval, Math.round(bay * oval.N / 116), -1, .63);
  }
  if (!T.oval) return posts;

  // Wider spacing in the infield. Avoid the pit return and open escapes.
  for (let s = 440; s < 2210; s += 62) {
    const i = Math.round(s / T.ds);
    for (const side of [-1, 1]) {
      const e = T.edges[side];
      if (e.open[i] || e.hidden?.[i] || e.wall[i] > 34 || (side > 0 && T.pit.zone[i])) continue;
      place(T, i, side, .34);
      break;
    }
  }
  const P = T.pit;
  for (let k = 0; k < P.boxes.length; k += 2) {
    const r = P.boxes[k] + 16;
    const a = P.lanePos(r), b = P.lanePos(r + 1), p = P.lanePos(r, 10);
    const frame = new THREE.Matrix4().makeRotationY(Math.atan2(b.y - a.y, b.x - a.x) - .19);
    frame.setPosition(p.x, p.h, -p.y);
    posts.push({ frame, x: p.x, y: p.h, z: -p.y, fx: a.x, fz: -a.y, power: .64 });
  }
  return posts;
}

const plans = new WeakMap();
function plan(T) {
  if (plans.has(T)) return plans.get(T);
  const posts = masts(T), samples = new Float32Array(T.N * 3);
  // At each cross-section sample both shoulders and the centre. Sampling
  // these once avoids a search through every lamp for each tread vertex.
  for (let i = 0; i < T.N; i++) for (let q = -1; q <= 1; q++) {
    const x = T.x[i] + q * 9 * T.nx[i], z = -T.y[i] - q * 9 * T.ny[i];
    let level = .58;
    for (const { fx, fz, power } of posts) {
      const r2 = (fx - x) ** 2 + (fz - z) ** 2;
      if (r2 < 2500) level += power * Math.exp(-r2 / 350);
    }
    samples[3 * i + 1 + q] = Math.min(1.32, level);
  }
  const result = { posts, samples };
  plans.set(T, result);
  return result;
}

export function illumination(T, i, d = 0) {
  const { samples } = plan(T);
  const j = 3 * (i % T.N) + 1;
  return THREE.MathUtils.lerp(samples[j], samples[j + Math.sign(d)], Math.min(1, Math.abs(d) / 9));
}

export function lights(root, T, night) {
  const B = new Batch();
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .32, roughness: .55 });
  const banks = floodlightBatch(B, { steel: metal, conc: metal, paint: metal }, night);
  const positions = root.userData.lightPosts = [];
  const posts = night ? plan(T).posts : masts(T);
  for (const { frame, road, i, side, d, x, y, z } of posts) {
    positions.push([x, z]);
    if (frame) {
      // Work lights between pit canopies. The crew wall shields the foot.
      B.setFrame(frame);
      B.tube(metal, [0, -.4, 0], [0, 12, 0], .17, 8, { r1: .085 });
      banks.fixture(frame, 12, 10);
    } else banks.mast(road, i, side, d, x, y, z);
  }
  B.flush(root, () => ({ cast: false, receive: false }));
  if (!night) return;
  banks.addFlares(root);

  // Crossfade two lights around the viewer. Keeping an even number of
  // stations makes the same pair continuous across the start/finish line.
  const count = Math.round(T.length / 72) * 2, step = T.length / count;
  const pools = Array.from({ length: count }, (_, k) => {
    const i = Math.round(k * T.N / count), d = k % 2 ? -5 : 5;
    const p = T.pit.pos(i * T.ds, d);
    return { position: new THREE.Vector3(p.x, p.h + 22, -p.y), power: illumination(T, i, d) * 430 };
  });
  const lamps = [0, 1].map(() => new THREE.PointLight(0xe6efff, 0, 72));
  root.add(...lamps);
  root.userData.updateFloodlights = (s, level = 1) => {
    const f = s / step, start = Math.floor(f);
    for (let i = start; i <= start + 1; i++) {
      const lamp = lamps[i & 1], pool = pools[(i % count + count) % count];
      lamp.position.copy(pool.position);
      lamp.intensity = level * pool.power * (1 - THREE.MathUtils.smoothstep(Math.abs(f - i), .32, 1));
    }
  };
}
