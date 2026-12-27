import test from 'node:test';
import assert from 'node:assert/strict';
import { mockDocument } from './canvas-mock.mjs';
import { registerThree } from './three-loader.mjs';
import { TRACKS } from '../src/sim/tracks.js';
import { buildTrack } from '../src/sim/trackgen.js';
import { Race } from '../src/sim/race.js';
import { TEAMS } from '../src/teams.js';

registerThree();
const THREE = await import('three');
const { buildWorld } = await import('../src/render/world.js');
const { buildPitLane, buildDrsMarkers } = await import('../src/render/pitlane.js');
const { buildFlagPanels } = await import('../src/render/flags.js');

test('Daytona builds a complete race venue and runs its frame updates', async t => {
  globalThis.document = mockDocument();
  t.after(() => { delete globalThis.document; });
  // Only the reflection bake needs a renderer. Exercise the real atmosphere,
  // materials, meshes and scene graph without a WebGL context.
  const renderer = {
    compile() {}, render() {}, setRenderTarget() {}, getClearColor() {}, xr: {},
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
  };
  const scene = new THREE.Scene();
  const grid = TEAMS.slice(0, 2).map(({ name, color }, i) =>
    ({ isPlayer: i === 0, team: name, number: i + 3, color }));
  const race = new Race(buildTrack(TRACKS.find(d => d.id === 'daytona')), {
    grid, mode: 'race', laps: 10, seed: 1959, weather: 'rainy',
    time: 'afternoon', timeSteps: [{ lap: 4 }, { lap: 7 }],
  });
  const { T, player, pitLimit, forecast } = race;
  const world = buildWorld(scene, renderer, T, {
    conditions: race, pitLimit, profile: race.profileFor(1).I.v, lineProfile: race.humanProfile(),
    poleSide: race.poleSide(), gridSize: race.entries.length,
  });
  const { root, surfaces } = world;
  const pit = buildPitLane(root, T, { pitLimit, night: forecast.hasNight, box: player.box,
    teams: race.boxTeams.map(name => TEAMS.find(team => team.name === name)) });
  buildDrsMarkers(root, T);
  const flags = buildFlagPanels(root, T);
  t.after(() => { flags.dispose(); world.dispose(); });
  world.startWeather({ wet: forecast.canRain, wetness: race.wetness, rain: race.rain });
  world.weather.update(1 / 60, new THREE.PerspectiveCamera());
  world.line.mesh.visible = true;
  world.line.update(Math.round(2800 / T.ds), 75);
  flags.update(race, 0);
  pit.updateBox(player, true);
  pit.crews[player.box].userData.pose(.48);
  scene.updateMatrixWorld(true);

  await t.test('scene geometry and animated transforms stay finite', () => {
    const checked = new Set(), materials = new Set();
    scene.traverse(o => {
      assert.ok(o.matrixWorld.elements.every(Number.isFinite), 'transform ' + o.id);
      if (!o.geometry) return;
      materials.add(o.material);
      const { attributes, index } = o.geometry;
      const count = attributes.position.count;
      assert.ok(count > 0, 'empty geometry ' + o.id);
      if (index) assert.ok(index.count && index.array.every(i => i < count), 'indices ' + o.id);
      // The culling cells of the asphalt share vertex buffers.
      for (const [name, attr] of Object.entries({ ...attributes, matrix: o.instanceMatrix, colorInstances: o.instanceColor })) {
        if (!attr || checked.has(attr.array)) continue;
        assert.ok(attr.array.every(Number.isFinite), name + ' on object ' + o.id);
        checked.add(attr.array);
      }
    });
    for (const key of ['track', 'run', 'kerb', 'line', 'verge']) assert.ok(materials.has(surfaces[key]), key);
  });

  await t.test('the banked road, pit boxes and timing stands align with the driving surface', () => {
    const ray = new THREE.Raycaster();
    ray.ray.direction.set(0, -1, 0);
    const height = (meshes, p) => {
      ray.ray.origin.set(p.x, p.h + 5, -p.y);
      const hit = ray.intersectObjects(meshes, false)[0];
      assert.ok(hit, `no surface at ${p.x}, ${p.y}`);
      return hit.point.y - p.h;
    };
    const asphalt = [];
    root.traverse(o => { if (o.material === surfaces.track) asphalt.push(o); });
    for (const s of [0, 1514, 2810, 3950, 4650]) {
      assert.ok(Math.abs(height(asphalt, T.pit.pos(s, -3))) < .02, 'track at ' + s);
    }
    const P = T.pit, fixed = root.children.filter(m => m.isMesh && !m.isInstancedMesh);
    assert.ok(pit.boxGuide.visible);
    assert.equal(pit.crews.length, P.boxes.length);
    P.boxes.forEach((r, i) => {
      const stall = P.lanePos(r, P.boxD - P.laneD), crew = pit.crews[i];
      assert.ok(crew.position.distanceTo(new THREE.Vector3(stall.x, stall.h, -stall.y)) < .01);
      assert.ok(Math.abs(height(fixed, stall)) < .03, 'stall ' + i);
      assert.ok(Math.abs(height(fixed, P.lanePos(r))) < .03, 'fast lane at ' + r);
      assert.ok(height(fixed, P.lanePos(r, P.garageD - P.laneD + 2.5)) > 3, 'roof ' + i);
    });
  });

  await t.test('the starter lights go out and the pylon refreshes when the race order changes', () => {
    const lamps = world.gantry.userData.lamps.flat();
    world.setLights(5, false);
    assert.ok(lamps.length && lamps.every(m => m.emissiveIntensity > 0));
    world.setLights(5, true);
    assert.ok(lamps.every(m => m.emissiveIntensity === 0));
    const maps = new Map();
    root.traverse(({ material }) => {
      if (material?.map) maps.set(material.map, material.map.version);
    });
    const { updatePylon } = root.userData;
    race.order = [...race.entries];
    updatePylon(race);
    const changed = [...maps.keys()].filter(map => map.version !== maps.get(map));
    assert.equal(changed.length, 1);
    const [screen] = changed, version = screen.version;
    race.time++;
    updatePylon(race);
    assert.equal(screen.version, version);
    race.order.reverse();
    race.time++;
    updatePylon(race);
    assert.ok(screen.version > version);
  });

  await t.test('the floodlights and wet asphalt light up together at night', () => {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
    surfaces.track.onBeforeCompile(shader, renderer);
    assert.equal(shader.uniforms.apxWet.value, 1);
    assert.equal(shader.uniforms.nightLevel.value, 0);
    const lights = [];
    root.traverse(o => {
      if (o.isPointLight) lights.push(o);
      if (o.material !== surfaces.track) return;
      const { aPool, position } = o.geometry.attributes;
      assert.equal(aPool.count, position.count);
      assert.ok(aPool.array.some(v => v > 1) && aPool.array.some(v => v < 1));
    });
    world.setConditions({ ...race, dayPhase: 5 });
    assert.equal(shader.uniforms.nightLevel.value, 1);
    for (const s of [0, 950, 2810, 3920, 4650, T.length]) {
      world.updateFloodlights(s, world.lamps);
      const p = T.pit.pos(s, 0);
      // The Le Mans Chicane bends away from the masts on the oval wall.
      assert.ok(root.userData.lightPosts.some(([x, z]) => Math.hypot(x - p.x, z + p.y) < T.wallR[p.i] + 25),
        'no floodlight mast at ' + s);
      assert.ok(lights.some(l => l.intensity > 0 && Math.hypot(l.position.x - p.x, l.position.z + p.y) < 30),
        'no local light at ' + s);
    }
  });
});
