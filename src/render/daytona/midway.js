// Portable observation wheel. Only the two lattices and the axle turn. Each
// cabin hangs from its own pin between the rims and stays level as it orbits.
import * as THREE from 'three';
import { Batch, lin } from '../batch.js';

const count = 24, radius = 19.8, height = 23.6;
const white = lin('#f1eee5'), steel = lin('#8e9ba8'), glass = lin('#254053');
const red = lin('#df2338'), blue = lin('#146ed4'), gold = lin('#ffbe32');
const palette = [red, gold, blue, lin('#12ab9a'), lin('#fb579d'), lin('#71acfa')];

function pin(i, r, z) {
  const a = i * 2 * Math.PI / count;
  return [r * Math.cos(a), r * Math.sin(a), z];
}

class Rotor extends THREE.Group {
  updateMatrixWorld(force) {
    // Use absolute time so mirrors and auxiliary cameras never advance
    // the wheel independently of the main view.
    this.rotation.z = performance.now() * (2 * Math.PI / 72000);
    const m = this.cabinFrame.makeRotationZ(-this.rotation.z);
    for (let i = 0; i < count; i++) this.cabins.setMatrixAt(i, m.setPosition(this.pins[i]));
    this.cabins.instanceMatrix.needsUpdate = true;
    super.updateMatrixWorld(force);
  }
}

export function midway(root, paint, night, x, y) {
  const base = new THREE.Group(), rotor = new Rotor();
  base.position.set(x, -.06, -y);
  base.rotation.y = -1.05;
  base.name = 'Infield midway';
  rotor.name = 'Observation wheel';
  rotor.position.y = height;
  root.add(base);
  base.add(rotor);

  const B = new Batch({ uv: false });
  const lamp = new THREE.MeshBasicMaterial({ vertexColors: true,
    color: night ? new THREE.Color(7, 7, 7) : 0xdddddd });
  lamp.userData.floodlamp = night;
  B.box(paint, 50, .15, 31, 0, 0, 0, { color: lin('#918f88') });
  B.box(paint, 22, 1, 12, 0, .55, 0, { color: steel });
  for (const s of [-1, 1]) {
    // Stairs and queue rails, steel outriggers and white A frames.
    for (let i = 0; i < 6; i++) {
      B.box(paint, .37, .17 * (i + 1), 3.4, s * (13 - i * .37), .075 + .085 * (i + 1), 0, { color: white });
      B.box(paint, 11, .95, .07, s * 18, .61, 3.5 + i * 1.6, { color: steel });
    }
    for (const z of [-1, 1]) {
      B.box(paint, 9, .6, 2, s * 10, .4, z * 6, { color: blue });
      B.tube(paint, [s * 11, .6, z * 6], [0, height, z * 2.3], .61, 8, { color: white, r1: .43 });
      B.beam(paint, [s * 8, 7, z * 5], [0, .4, z * 5], .27, { color: red });
      B.box(paint, 4, 2.5, 4, s * 17, 1.36, z * 5, { color: white });
      B.box(paint, 4.1, .9, 4.1, s * 17, 1.8, z * 5, { color: glass });
      B.box(paint, 4.6, .44, 4.6, s * 17, 2.75, z * 5, { color: s > 0 ? blue : red });
    }
    B.box(paint, 20, .32, .32, 0, 5, s * 5.3, { color: white });
    B.tube(paint, [0, height, s * 2.6], [0, height, s * 2.85], 2, 24, { color: red });
    B.box(lamp, 2.3, 2.3, .18, 0, height, s * 2.85, { rz: Math.PI / 4, color: gold });
  }
  B.flush(base);
  B.tube(paint, [0, 0, -2.8], [0, 0, 2.8], 1.44, 20, { color: white });
  for (let i = 0; i < count; i++) {
    const color = palette[Math.floor(i / 4)];
    B.beam(paint, pin(i, radius, -1.55), pin(i, radius, 1.55), .22, { color: white });
    for (const s of [-1, 1]) {
      const z = s * 1.5;
      B.beam(paint, [0, 0, z], pin(i, radius, z), .23, { color: white });
      B.beam(paint, pin(i, 4.5, z), pin(i + 1, radius, z), .105, { color: steel });
      B.beam(paint, pin(i, radius - 1, z), pin(i + 1, radius, z), .14, { color: white });
      B.beam(paint, pin(i, radius - 1, z), pin(i + 1, radius - 1, z), .18, { color: white });
      B.beam(lamp, pin(i, radius, z), pin(i + 1, radius, z), .36, { color });
      for (const [r0, r1] of [[2, 6.8], [7.6, 12.9], [13.6, 19]]) {
        const row = palette[(i + Math.floor(r0 / 6)) % palette.length];
        B.beam(lamp, pin(i, r0, z + s * .13), pin(i, r1, z + s * .13), .22, { color: row });
      }
    }
  }
  for (const mesh of B.flush(rotor)) mesh.userData.noMerge = true;

  B.box(paint, 2.4, .82, 2.32, 0, -1.82, 0, { color: white });
  B.box(paint, 2.27, 1.06, 2.19, 0, -.9, 0, { color: glass });
  B.box(paint, 2.52, .22, 2.43, 0, -.28, 0, { color: white });
  for (const s of [-1, 1]) B.box(paint, .14, 1.6, 2.26, s * .85, -.92, 0, { color: white });
  const [cabin] = B.flush(new THREE.Group());
  rotor.cabins = new THREE.InstancedMesh(cabin.geometry, paint, count);
  rotor.cabins.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rotor.cabinFrame = new THREE.Matrix4();
  rotor.pins = [];
  for (let i = 0; i < count; i++) {
    rotor.pins.push(new THREE.Vector3(...pin(i, radius, 0)));
    rotor.cabins.setColorAt(i, new THREE.Color().fromArray(palette[i % palette.length]));
  }
  rotor.add(rotor.cabins);
  base.updateMatrixWorld(true);
}
