import * as THREE from 'three';
import { gameContext } from './render/context.js';
import { setupSunShadows } from './render/shadows.js'; // (must load before anything compiles a shader: it patches three's shadow chunks)
import { createPipeline } from './render/post.js';
import { EnvProbe } from './render/probe.js';
import { TRACKS, OLD_TRACK_IDS, trackId } from './sim/tracks.js';
import { VEHICLES, vehicleId, vehicleSlug, roomVehicle, CLASSES, SETUPS } from './sim/vehicles.js';
import { GRID_SEATS, GRID_SIZE, buildGrid, byClass, classSlots, makeField, modelCounts, qualifyingGrid, rivalModels, roomRivals, shuffle } from './sim/grid.js';
import { circuitLabel, circuitPhoto, createPhotoTour, scenes } from './circuitPhotos.js';
import { createConditionPicker } from './conditionPicker.js';
import { conditionsFor, forecastFor, LABEL, period } from './sim/conditions.js';
import { createRivalPicker } from './rivalPicker.js';
import { createMomentPicker, showMomentResult } from './momentPicker.js';
import { momentSettings, momentResult } from './sim/moments.js';
import { createCareerPicker, showCareerResult, careerSeason } from './careerPicker.js';
import { careerSettings, championship } from './sim/career.js';
import { buildTrack, project } from './sim/trackgen.js';
import { carTilt, ghostTilt, roadHeading } from './sim/banking.js';
import { Race } from './sim/race.js';
import { practiceAids, practiceSettings, PRACTICE_RIVALS } from './sim/practice.js';
import { AIDriver } from './sim/ai.js';
import { COMPOUNDS, tyreGrip } from './sim/physics.js';
import { buildWorld } from './render/world.js';
import { streetCameras, keepStreetView } from './render/monaco/cameras.js';
import { PitStopView, pitRoadCameras } from './render/pitCameras.js';
import { FLYBY, planFlyby, flybyCamera } from './render/gridFlyby.js';
import { chunkForCulling, setChunking } from './render/chunks.js';
import { culled, cullByRuns, installRuns, nextFrame, updateOncePerFrame } from './render/runs.js';
import { mergeStatic, mergeCheck, setMerged } from './render/merge.js';
import { buildPitLane, buildDrsMarkers, wheelSwap, jackLift, STAGGER } from './render/pitlane.js';
import { buildPodium } from './render/podium.js';
import { buildFlagPanels, buildSafetyCar } from './render/flags.js';
import { sf21Fov } from './render/designs/sf21/cockpit.js';
import { seatFov, seatMotion } from './render/designs/oreca/view.js';
import { Mirror, MIRROR_PRESETS } from './render/mirror.js?v=52';
import { Tutorial } from './tutorial.js';
import { prefs, PREFS_KEY, esc } from './prefs.js';
import { bindings } from './bindings.js';
import { CameraLook } from './cameraLook.js';
import { Options, view, cfg, AIDS, shuffleTeam } from './options.js';
import { carPaint, showCar } from './carCard.js';
import { BirdsEye, supportsBirdsEye } from './birdseye.js';
import { takeSnapshot, restoreSnapshot } from './sim/snapshot.js';
import { Recorder } from './replay.js';
import { SCUDERIA } from './render/designs/catalog.js';
import { finishes, readLivery, studyLivery } from './render/designs/studies/catalog.js';
import { buildCar, setCompound } from './render/carmodel.js';
import { prepareRivals, RIVAL_RANGES } from './render/rivals.js';
import { Effects } from './render/effects.js';
import { buildHeadlights } from './render/headlights.js';
import { platform } from './platform.js?v=64';
const PAUSE_KEY = platform.active ? 'TAB' : 'ESC'; // (the key shown to the player; both work on a games site while driving)
import { Audio } from './audio.js?v=64';
import { music } from './music.js?v=64';
import { Radio } from './radio.js';
import { HUD, fmtTime } from './hud.js';
import { Leaderboard, syncSharing, publicDriver } from './leaderboard.js';
import { OnlineTrial, ghostFrames } from './net/leaderboard.js';
import { TrialGarage } from './trialGarage.js';
import { TEAMS, customTeam } from './teams.js';
import { InputFilter } from './inputfilter.js';
import { aiParams } from './sim/difficulty.js';
import { showRivals, snapRivals, trackGauge, trackLevel } from './difficultyView.js';
import { Net, cleanProfile } from './net/session.js';
import { Lobby } from './lobby.js';
import { BUILD } from './net/link.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ---------------------------------------------------------------- renderer
// (the passes themselves live in render/post.js, the sun's shadow cascades in render/shadows.js
// and the travelling reflection probe in render/probe.js; this section wires them to the presets)
const canvas = $('view');
const { gl, flat } = gameContext(canvas);
const renderer = gl ? new THREE.WebGLRenderer({ canvas, context: gl }) : null;
const overhead = flat && await import('./render/overhead.js');
if (renderer) {
  renderer.setClearAlpha(1); // Keep the same opaque background as Three’s default renderer.
  installRuns(renderer);
  renderer.debug.checkShaderErrors = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname); // (asking for a shader's log makes the browser wait for the graphics driver: development only)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; // (the main view is tone mapped in the lens pass; this is for what is drawn straight to the canvas, like the mirror strip)
  renderer.outputColorSpace = THREE.SRGBColorSpace;
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 30000);
scene.add(camera);

let redrawStatic = true, rendererStarted = false;
let composer, post = null, sunShadows = null, frameNo = 0;
// pr: canvas pixel ratio. samples: MSAA. shadow / shadowHalf: near shadow cascade (map size, half-width in metres);
// far / farEvery: wide cascade (map size, frames between redraws). ao: resolution divisor + samples.
// blurTaps / blurMask: motion blur quality. probe: seconds between reflection captures (0 = static sky map).
// Low gives up effects, never sharpness: a player has to be able to read the road. It draws at up to
// 1.25 pixels per point with clean edges, and pays for that with no ambient occlusion or motion blur.
const QUALITY = {
  low: { rivals: RIVAL_RANGES.low, pr: Math.min(1.25, devicePixelRatio), samples: 2, shadow: 1024, shadowHalf: 50, far: 0, farEvery: 0, ao: null, contact: false, bloom: false, blurTaps: 0, blurMask: false, rainLens: false, heat: false, wetRefl: 0, probe: 0, mirrors: MIRROR_PRESETS.low, carFine: 0.5 },
  med: { rivals: RIVAL_RANGES.med, pr: Math.min(1.5, devicePixelRatio), samples: 4, shadow: 2048, shadowHalf: 45, far: 2048, farEvery: 4, ao: { div: 3, samples: 6 }, contact: true, bloom: true, blurTaps: 6, blurMask: false, rainLens: true, heat: true, wetRefl: 3, probe: 1.6, mirrors: MIRROR_PRESETS.med, carFine: 0.62 },
  high: { rivals: RIVAL_RANGES.high, pr: Math.min(2, devicePixelRatio), samples: 4, shadow: 4096, shadowHalf: 45, far: 2048, farEvery: 3, ao: { div: 3, samples: 9 }, contact: true, bloom: true, blurTaps: 8, blurMask: true, rainLens: true, heat: true, wetRefl: 2, probe: 0.6, mirrors: MIRROR_PRESETS.high, carFine: 1 },
};
let quality = QUALITY.high;
const FXQ = new URLSearchParams(location.search); // rendering test hooks: ?rs= ?fxspeed= ?fx= ?bench= (see the end of this file)
const fxOff = new Set((FXQ.get('fx') || '').split(',')); // ?fx=noprobe,noao,... switches single effects off for comparison shots

// Dynamic resolution: if the machine cannot hold the frame rate at the tier's native pixel
// ratio, the internal resolution steps down (and cautiously back up) instead of the game stuttering.
// The canvas keeps its size: only the off-screen buffers shrink, and the output pass upscales
// and sharpens. (?rs=<scale> in the URL pins the scale, for testing)
// Graphics AUTO (the default): start on ULTRA, the full picture, or LOW on a graphics chip that
// will not manage more (integrated Intel, phone GPUs, software rendering), and drop a preset by
// itself only when the frame rate stays low at the lowest resolution and lowering it helps.
// (It started on MEDIUM for a day: cars looked soft on machines that ran ULTRA without trouble.)
const weakGpu = !renderer || (() => {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    return /intel|mali|adreno|powervr|swiftshader|llvmpipe|software/i.test(name); // (Safari names only "Apple GPU": Medium, and AUTO steps down if it must)
  } catch (e) { return false; }
})();
let autoLevel = null; // the preset AUTO is on now ('med' | 'low'), kept for the rest of the visit
const pickQuality = (q) => {
  if (q === 'auto' || !QUALITY[q]) { autoLevel ??= weakGpu ? 'low' : 'high'; return QUALITY[autoLevel]; }
  return QUALITY[q];
};
// The picture is never traded away cheaply: resolution only drops when the frame rate is clearly low (under 48),
// never below three quarters, and AUTO steps down one preset at most (to Medium), never to Low by itself.
// Low never goes under one pixel per point: below that, signs and the dash cannot be read.
const minScale = () => quality === QUALITY.low ? Math.min(1, Math.max(0.75, 1 / quality.pr)) : 0.75;
const dyn = { scale: 1, acc: 0, n: 0, good: 0, bad: 0, block: 0, last: 0, slow: 0, told: false, fixed: +FXQ.get('rs') || 0 };
if (dyn.fixed) dyn.scale = dyn.fixed;
function applyRenderScale() {
  if (!dyn.fixed && dyn.scale < minScale()) dyn.scale = minScale();
  const p = quality.pr * dyn.scale;
  if (renderer.getPixelRatio() !== quality.pr) renderer.setPixelRatio(quality.pr);
  if (canvas.width !== Math.floor(innerWidth * quality.pr) || canvas.height !== Math.floor(innerHeight * quality.pr)) renderer.setSize(innerWidth, innerHeight, false);
  post.setSize(Math.max(2, Math.round(innerWidth * p)), Math.max(2, Math.round(innerHeight * p))); // (physical pixels: the composer's own pixel ratio is 1)
}
function adaptResolution(now) {
  const dt = now - dyn.last;
  dyn.last = now;
  if (dyn.fixed) return;
  if (dt <= 0 || dt > 250 || document.hidden) { dyn.acc = dyn.n = 0; return; } // paused / tab switch / hitch
  dyn.acc += dt; dyn.n++;
  if (dyn.acc < 1500) return;
  const fps = (dyn.n * 1000) / dyn.acc;
  dyn.acc = dyn.n = 0;
  dyn.block = Math.max(0, dyn.block - 1.5);
  // Did going all the way down buy anything? At the lowest resolution the graphics chip draws
  // about a third of the pixels: if the frame rate is where it started, resolution is not what holds
  // it back (the browser is capping frames: battery saver, Low Power Mode, a 30 Hz display; or the
  // slow part is not the graphics chip). The blur would cost sharpness for nothing, so the full
  // picture comes back and the scaler, and AUTO's preset drop, stand down for this visit.
  if (dyn.probe && dyn.scale <= minScale()) {
    const before = dyn.probe; dyn.probe = 0;
    if (fps < before * 1.12) {
      dyn.scale = 1; dyn.capped = true; dyn.bad = dyn.good = dyn.slow = 0;
      applyRenderScale(); window.__renderScale = dyn.scale;
      return;
    }
  }
  if (dyn.capped) return;
  if (fps < 48 && dyn.scale > minScale()) {
    dyn.good = 0;
    if (++dyn.bad < 2) return; // one slow window can be a shader compile or a loading hitch
    dyn.scale = Math.max(minScale(), dyn.scale * (fps < 36 ? 0.85 : 0.92));
    if (dyn.scale >= 0.999 || !dyn.probe) dyn.probe = fps; // the frame rate the descent started from
    // a step up that had to be taken straight back is not retried for a long while
    dyn.bad = 0; dyn.block = now - (dyn.upAt || -1e9) < 20000 ? 400 : 45;
    applyRenderScale();
    window.__renderScale = dyn.scale;
    return;
  }
  dyn.bad = 0;
  // Already at the lowest resolution and still slow: say so once, and leave the choice to the player.
  if (fps < 40 && dyn.scale <= minScale() && quality === QUALITY.high && running && !paused && cfg.get('quality') === 'auto' && ++dyn.slow >= 4) {
    // AUTO: one preset down, and start that one at full resolution again
    autoLevel = 'med'; quality = QUALITY[autoLevel]; dyn.slow = 0;
    dyn.scale = 0.9; onResize(); applyWorldQuality();
    hud.toast(`GRAPHICS LOWERED TO ${autoLevel === 'med' ? 'MEDIUM' : 'LOW'} FOR A SMOOTHER FRAME RATE`, 'warn');
  } else if (fps < 40 && dyn.scale <= minScale() && quality !== QUALITY.low && running && !paused && !dyn.told && ++dyn.slow >= 3) {
    dyn.told = true;
    hud.toast(`RUNNING SLOW? SET GRAPHICS TO ${quality === QUALITY.high ? 'MEDIUM' : 'LOW'} IN SETTINGS (${PAUSE_KEY})`, 'warn');
  } else if (fps >= 40) dyn.slow = 0;
  if (fps >= 56 && dyn.scale < 1 && dyn.block <= 0) {
    if (++dyn.good >= 6) { dyn.scale = Math.min(1, dyn.scale / 0.93); dyn.good = 0; if (dyn.scale >= 1) dyn.probe = 0; dyn.block = 20; dyn.upAt = now; applyRenderScale(); }
  } else dyn.good = 0;
  window.__renderScale = dyn.scale;
}

function setupComposer() {
  if (post) post.dispose();
  const q = { ...quality };
  if (fxOff.has('noao')) q.ao = null;
  if (fxOff.has('nobloom')) q.bloom = false;
  if (fxOff.has('nocontact')) q.contact = false;
  post = createPipeline(renderer, scene, camera, q);
  composer = { render() { adaptResolution(performance.now()); post.render(); } };
  window.__composer = post;
  applyRenderScale();
}
function onResize() {
  redrawStatic = true;
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  if (flat) {
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    return;
  }
  if (!rendererStarted) return;
  if (!composer || composer.quality !== quality) {
    setupComposer();
    composer.quality = quality;
  } else applyRenderScale();
}
addEventListener('resize', onResize);
onResize();

// everything in the world that follows the quality preset (called when a world is built and when the preset changes)
function applyWorldQuality() {
  if (!world) return;
  const sq = fxOff.has('nofar') ? { ...quality, far: 0 } : quality;
  if (!sunShadows) sunShadows = setupSunShadows(scene, world.sun, sq);
  else sunShadows.configure(sq);
  probe.detach();
  probe.enabled = quality.probe > 0 && !fxOff.has('noprobe');
  probe.interval = quality.probe;
  probe.attach(world.envRT?.texture ?? scene.environment);
}
function disposeWorldFx() {
  probe.detach();
  if (sunShadows) { sunShadows.dispose(); sunShadows = null; }
}

// Per-frame inputs of the post chain: what the lens sees (speed, rain, heat) and the grade.
const _sunDir = new THREE.Vector3(), _sunView = new THREE.Vector3(), _flow = new THREE.Vector2(), _sunCol = new THREE.Color(), _ambCol = new THREE.Color(), fxCars = [];
const GRADE = { sat: 1.0, con: 1.12, tintLo: [0.975, 0.99, 1.03], tintHi: [1.02, 1.0, 0.975], ca: 0.0012, sharp: 0.45, vig: 0.2, grain: 0.011 };
const fxFake = +FXQ.get('fxspeed') || 0; // test hook: motion blur as if travelling at this speed (m/s) while standing still
const fxDemo = FXQ.get('fxdemo'); // test hook: ?fxdemo=smoke|dust|sparks|spray keeps the player's car emitting that effect
const shelteredAt = (pos) => !!(pos && world?.root?.userData?.sheltered?.(pos));
// Falling rain or spray off a wet road, shared by the lens and windscreen.
function waterOnGlass(speed, sheltered = false) {
  return !sheltered && race.rain > 0.02 ? race.rain : race.wetness > 0.3 && speed > 20 ? race.wetness * 0.3 : 0;
}

// A rival just outside the picture still throws its shadow into it. prepareRivals hides every car the
// camera cannot see, and a hidden car is skipped by the shadow pass too, so its shadow vanished the
// moment the car left the frame. Cars close beside the view are switched back on as their one-mesh
// shell (it casts the car's shadow; the full rig is not posed or drawn for it): the main pass culls
// that mesh, the sun's near cascade draws it.
const _shFrustum = new THREE.Frustum(), _shProj = new THREE.Matrix4(), _shBall = new THREE.Sphere(new THREE.Vector3(), 14); // (the car's own 3.8 m plus a long evening shadow)
function keepShadowCasters() {
  const reach = quality.shadowHalf * 2;
  _shFrustum.setFromProjectionMatrix(_shProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const c of rivalCars) {
    const r = c.mesh.userData.rival;
    if (!r || r.group.visible || !c.mesh.visible || c.mesh.position.distanceToSquared(camera.position) > reach * reach) continue;
    _shBall.center.copy(c.mesh.position);
    if (_shFrustum.intersectsSphere(_shBall)) { r.group.visible = r.mid.visible = true; r.detail.visible = r.far.visible = r.tiny.visible = false; } // (prepareRivals sets all of these again when the car is in view)
  }
}

function updatePost(now) {
  prepareRivals(rivalCars, camera, quality.rivals, false, replay ? player : null);
  keepShadowCasters();
  const v = player.body.speed();
  const mode = CAMS[camMode], onboard = mode === 'TV POD' || mode === 'COCKPIT';
  const frozen = paused || podium || rewind || (replay && !replay.playing);
  // nearest cars first (the player's own always): the lens pass keeps them sharp and bends the air behind them
  fxCars.length = 0;
  const dry = race.rain < .02 && race.wetness < .1, far = mode === 'TRACKSIDE' || !!showroom; // (a long lens: the cars it follows are far away)
  for (const c of cars) {
    if (!c.mesh.visible || c.mesh.userData.rival?.group.visible === false) continue;
    const d = c.mesh.position.distanceToSquared(camera.position);
    if (d > (far ? 600 * 600 : 90 * 90) && c.e !== player) continue;
    const cv = c.e.body.speed();
    fxCars.push({ mesh: c.mesh, d: c.e === player ? -1 : d, heat: dry && !frozen ? (1 - clamp(cv / 50, 0, 1)) * (0.45 + 0.55 * (c.e.input?.throttle ?? 0)) : 0 });
  }
  fxCars.sort((a, b) => a.d - b.d);
  const rain = waterOnGlass(v, shelteredAt(camera.position));
  const behindGlass = playerRig?.wiper && inCockpit(race.player);
  const ang = -Math.PI / 2 + Math.PI * clamp((v - 4) / 22, 0, 1); // drops run down the glass at rest, up and over at speed
  _sunDir.copy(world.sun.position).sub(world.sun.target.position).normalize();
  const sunShare = clamp(world.sun.intensity / 4.6, 0.12, 0.8);
  // smoke, dust and spray are lit by the same sun and sky as everything else
  _sunView.copy(_sunDir).transformDirection(camera.matrixWorldInverse);
  _sunCol.copy(world.sun.color).multiplyScalar(world.sun.intensity / Math.PI);
  if (world.hemi) _ambCol.copy(world.hemi.color).multiplyScalar(world.hemi.intensity / Math.PI + 0.3 * (scene.environmentIntensity ?? 1));
  else _ambCol.setScalar(0.4);
  effects.setLight(_sunView, _sunCol, _ambCol);
  if (fxDemo && !frozen) {
    const m = cars.find((c) => c.e === player).mesh, back = _v.set(-1, 0, 0).applyQuaternion(m.quaternion), vel = _w.copy(back).multiplyScalar(-(fxFake || 30));
    for (const side of [-0.8, 0.8]) {
      const at = new THREE.Vector3(-1.7, 0.05, side).applyQuaternion(m.quaternion).add(m.position);
      if (fxDemo === 'smoke') effects.tyreSmoke(at, vel, 1);
      else if (fxDemo === 'dust') effects.dust(at, vel);
      else if (fxDemo === 'spray') { effects.spray(at, vel, 1); effects.spray(at, vel, 1); }
      else if (fxDemo === 'sparks') effects.spark(at.setY(m.position.y + 0.05), vel, m.position.y + 0.02);
    }
  }
  post.frame({
    now: now * 0.001,
    blur: frozen || (showroom && !fxFake) ? 0 : fxFake ? 1 : clamp((v - 5) / 30, 0, 1) * (mode === 'TRACKSIDE' ? 0.4 : 1), // (a TV camera panning with the cars uses a fast shutter)
    maxBlur: onboard ? 0.034 : 0.026,
    fakeSpeed: flight ? 0 : fxFake, fakeDir: fxFake && !flight ? _v.set(1, 0, 0).applyQuaternion(cars.find((c) => c.e === player).mesh.quaternion) : null,
    cars: fxCars,
    sunDir: _sunDir, contact: sunShare > 0.3 ? 1 : 0.5, sunShare,
    shimmer: dry && world.sun.intensity > 2.5 ? 0.8 : 0,
    rain: flight || behindGlass ? 0 : frozen ? rain * 0.6 : rain * (onboard ? 1 : mode === 'TRACKSIDE' ? 0.45 : 0.3),
    visor: (playerRig?.cockpit?.sf21 || playerRig?.cockpit?.f2) && inCockpit(race.player),
    rainFlow: _flow.set(Math.cos(ang) * 0.5, Math.sin(ang)),
    wet: race.wetness,
    grade: GRADE,
  });
}

// ---------------------------------------------------------------- input
const keys = new Set();
const pressed = new Set();
let fifthLightShownAt = null, greenShownAt = null, throttleEdgeAt = null, pauseLaunchAt = null;
addEventListener('keydown', (e) => {
  if ($('setup').open || garage.isOpen || leaders.dialog.open || $('moments').open || $('career').open || (resultsOpen && settings?.moment)) return; // native tab, radio and button controls
  const typing = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') && (e.target.type !== 'range' || !running || paused);
  if (options.isOpen) {
    if (options.capture || e.code === 'Escape') { e.preventDefault(); options.key(e.code); }
    return;
  } // remapping keys / closing the overlay
  if (typing || inAd) return; // typing a driver name or watching an advert must not drive the car
  const tabPauses = platform.active && running && !flight && !replay && !resultsOpen && !tutorial.isOpen && !lobby.isOpen;
  if (e.code === 'Space' || e.code.startsWith('Arrow') || (e.code === 'Tab' && tabPauses)) e.preventDefault();
  if (e.repeat && !keys.has(e.code)) return; // a key held across a camera switch or blur
  if (!keys.has(e.code) && !e.repeat) {
    pressed.add(e.code);
    // On a games site fullscreen takes Escape for itself, so Tab mirrors Escape while racing/paused
    if (e.code === 'Tab' && tabPauses) pressed.add('Escape');
    if (!flight && bindings.keys('throttle').includes(e.code)) throttleEdgeAt = e.timeStamp;
  }
  keys.add(e.code);
  if (!flight) audio.init();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const inputFilter = new InputFilter();
let padPrev = [], padFlash = false;

function readInput(dt, v) {
  const k = (id) => bindings.held(id, keys);
  let thrT = k('throttle') ? 1 : 0;
  let brkT = k('brake') ? 1 : 0;
  let steerT = (k('left') ? 1 : 0) - (k('right') ? 1 : 0);
  let drs = k('drs'), ers = k('ers');
  let up = bindings.hit('shiftUp', pressed), down = bindings.hit('shiftDown', pressed);
  let engineer = bindings.hit('engineer', pressed);
  let analog = false;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const gp = [...pads].find((p) => p && p.connected);
  lookBack = !!(k('lookBack') || gp?.buttons[1]?.pressed);
  const left = k('lookLeft') || gp?.buttons[14]?.pressed;
  const right = k('lookRight') || gp?.buttons[15]?.pressed;
  lookSide = (left ? 1 : 0) - (right ? 1 : 0);
  if (gp) {
    const ax = gp.axes[0] || 0;
    const sx = Math.abs(ax) < 0.08 ? 0 : Math.sign(ax) * Math.pow((Math.abs(ax) - 0.08) / 0.92, 1.4);
    const rt = gp.buttons[7]?.value || 0, lt = gp.buttons[6]?.value || 0;
    if (Math.abs(sx) > 0 || rt > 0.02 || lt > 0.02) {
      analog = true;
      steerT = -sx; thrT = Math.max(thrT, rt); brkT = Math.max(brkT, lt);
    }
    const b = (i) => gp.buttons[i]?.pressed;
    const bp = (i) => b(i) && !padPrev[i];
    drs = drs || b(0); ers = ers || b(2);
    up = up || bp(5); down = down || bp(4);
    if (bp(3)) cycleCamera();
    if (bp(12)) engineer = true;              // d-pad up: ask the engineer
    if (bp(13)) padFlash = true;               // d-pad down: flashback
    if (bp(9)) togglePause();
    padPrev = gp.buttons.map((x) => x.pressed);
  }
  const rawThrottle = thrT, rawBrake = brkT;
  // optional brake assist: gets you slowed for the corner if you miss the braking point
  if (settings?.brakeAssist && race?.racing && !player.pit && race.pitEntryDistance(player) == null) {
    const lp = race.humanProfile(lineGrip), T = race.T, v = player.body.speed();
    const tgt = lp[(player.idx + Math.round((v * 0.2 + 4) / T.ds)) % T.N];
    if (v > tgt + 0.5) { brkT = Math.max(brkT, clamp((v - tgt) / 5, 0.25, 1)); thrT = 0; }
  }
  if (player.launchPending) inputFilter.throttle = 0;
  const out = inputFilter.update(dt, { thr: thrT, brk: brkT, steer: steerT, analog }, player.body, settings?.steerAssist !== false, settings?.steerSensitivity);
  // DRS assist: the flap opens by itself whenever it is allowed
  if (settings?.drsAuto && player.drsAvail && race.inDrsZone(player.idx) && brkT < 0.05) drs = true;
  // overtake button: full electric boost wherever you ask for it. ERS assist: the battery is also
  // spent for you where it is worth most, accelerating out of corners, keeping a reserve.
  boosting = ers;
  if (!ers && view.ers === 'assist' && race.racing && thrT > 0.9 && player.body.speed() < 70 && player.body.ers > player.body.p.ersCap * 0.15) ers = true;
  const throttlePressed = bindings.hit('throttle', pressed);
  const edge = throttlePressed && throttleEdgeAt != null ? throttleEdgeAt : performance.now();
  const reaction = greenShownAt == null ? null : (edge - greenShownAt) / 1000;
  const fiveReds = fifthLightShownAt != null && edge >= fifthLightShownAt && (greenShownAt == null || edge < greenShownAt);
  return { ...out, rawThrottle, rawBrake, throttlePressed, fiveReds, reaction, drs, ers, shiftUp: up, shiftDown: down, engineer };
}

// ---------------------------------------------------------------- state
const audio = new Audio();
const radio = new Radio(audio, (text) => { const el = $('radio'); if (text) $('radioTxt').textContent = `“${text}”`; el.classList.toggle('show', !!text); });
const hud = new HUD();
const leaders = new Leaderboard((track, cls, weather, record) => {
  audio.init();
  const s = readSettings();
  const vehicle = record?.vehicle ?? (VEHICLES[s.vehicle].classId === cls ? s.vehicle :
    Object.keys(VEHICLES).find(id => VEHICLES[id].classId === cls));
  startSession({ ...s, mode: 'trial', track, vehicle, weather, limits: 'on', downforce: record?.downforce ?? s.downforce, record });
}, setTrialGhost, (enabled) => {
  onlineTrial?.cancel();
  onlineTrial = enabled ? makeOnlineTrial(settings) : null;
});
const garage = new TrialGarage(downforce => {
  if (!race.leaveGarage(downforce)) return false;
  camera.clearViewOffset();
  lineGrip = -1; // refresh the racing line for the new aero profile
  radio.reset(race);
  paused = false;
  hud.show(true);
  return true;
}, leaders);
const effects = renderer && new Effects(scene);
const trackCache = new Map();
let world = null, race = null, cars = [], player = null, ghost = null, headlights = null, flagFx = null, scCar = null;
let paused = false, running = false, lookBack = false, lookSide = 0;
const cameraLook = new CameraLook();
let flight = null;
let camMode = 0;
const CAMS = ['TV POD', 'COCKPIT', 'CHASE', 'FAR CHASE', 'TRACKSIDE'];
const camLabel = (m) => (m === 'FAR CHASE' ? 'HIGH CHASE' : m); // (the saved field-of-view key keeps the old name)
let showroom = null;
const camRig = new THREE.Object3D();
let camGrade = 0, camCamber = 0;
let settings = null;
let introT = 0;
let resultsShown = 0, resultsFrozen = false;
let lastGear = 1;
let camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camVel = new THREE.Vector3();
let shake = 0;
let tvSpots = [], streetCamera = null;
let trialGhost = null, trialRec = [], bestRec = null, recordRec = null, onlineTrial = null;
// Distance-based rendering also applies to the ghost, which has no race entry.
const rivalCars = [];
let lightsOn = 0, guidePit = false;
let pitFx = null, lineGrip = 1, drsWas = '', lineOn = true;
let podium = null, podiumT = 0, pitCam = false, flyby = null, pitRoadCamera = null;
const pitView = new PitStopView();
let boosting = false, bottoming = 0;
let playerRig = null, mfd = null, sideGlass = null;
const mirror = new Mirror(renderer);
// Keep wheel rigs for close passes, damage and pit stops. Beyond that the
// small rear views use the existing team-coloured shells and working lights.
const mirrorRanges = { mid: 7, far: 30, tiny: 75, hide: 440 };
const prepareMirror = cam => prepareRivals(rivalCars, cam, mirrorRanges, true);
const probe = new EnvProbe(renderer, scene);
let mirrorOn = true, mirrorRect = null, extraMirror = false;
const tutorial = new Tutorial();
const options = new Options(() => {
  syncGridSetup();
  applyLive();
});

// ---------------------------------------------------------------- menu
function drawTrackPreview(cv, T) {
  const c = cv.getContext('2d');
  cv.width = 300; cv.height = 200;
  let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
  for (let i = 0; i < T.N; i++) { minx = Math.min(minx, T.x[i]); maxx = Math.max(maxx, T.x[i]); miny = Math.min(miny, T.y[i]); maxy = Math.max(maxy, T.y[i]); }
  const s = Math.min(260 / (maxx - minx), 160 / (maxy - miny));
  const ox = (300 - (maxx - minx) * s) / 2, oy = (200 - (maxy - miny) * s) / 2;
  c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i <= T.N; i += 3) { const k = i % T.N; const x = ox + (T.x[k] - minx) * s, y = 200 - (oy + (T.y[k] - miny) * s); i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.closePath();
  c.strokeStyle = '#fff'; c.lineWidth = 6; c.stroke();
}

function getTrack(id) {
  if (!TRACKS.some(t => t.id === id)) id = TRACKS[0].id;
  if (!trackCache.has(id)) trackCache.set(id, buildTrack(TRACKS.find((t) => t.id === id)));
  return trackCache.get(id);
}

function vehicleOptions(onlyClass) {
  return Object.entries(CLASSES).filter(([cls]) => !onlyClass || onlyClass === cls).map(([cls, label]) => {
    const choices = Object.entries(VEHICLES).filter(([, v]) => v.classId === cls)
      .map(([id, v]) => `<option value="${id}">${v.name}</option>`).join('');
    return `<optgroup label="${label}">${choices}</optgroup>`;
  }).join('');
}

// the rivals' skill number in words (the number itself only means something once you have raced them)
// Select direct links before drawing the cards so Quit to Menu shows the circuit just driven.
const AUTO = new URLSearchParams(location.search);
let buildNote = ''; // (lobby.checkBuild, asked from the menu: a newer build is out and the one reload did not get it)
const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname); // served from this machine: development and the browser tests
// Bookmarks shared during the circuit test still point at the selected layout.
for (const key of ['auto', 'track']) {
  if (AUTO.has(key)) AUTO.set(key, trackId(AUTO.get(key)));
}
{ // saved per-circuit lighting choices, under the circuits' old ids
  const times = cfg.get('trackTimes') || {}, old = Object.keys(times).filter((k) => OLD_TRACK_IDS[k]);
  if (old.length) { for (const k of old) { times[OLD_TRACK_IDS[k]] ??= times[k]; delete times[k]; } cfg.set('trackTimes', times); }
}
let selTrack = TRACKS.find(t => t.id === AUTO.get('auto'))?.id ?? TRACKS[0].id;
const updateRivals = createRivalPicker($('rivalCounts'), counts => {
  cfg.set('rivalCounts', counts);
  syncGridSetup();
});
const conditions = createConditionPicker(() => goLabel());
const openMoments = createMomentPicker($('moments'), moment => {
  audio.init();
  startSession(momentSettings(readSettings(), moment));
});

// The player's row in a championship table. A season keeps the team it was started with.
function careerDriver(team = +$('team').value) {
  const t = TEAMS[team] ?? TEAMS[0], custom = cfg.get('livery') === 'custom';
  return { ...driverProfile(), team: t.name, color: custom ? cfg.get('color') : t.color, teamIndex: TEAMS.indexOf(t) };
}
const driveCareer = (c, season) => { audio.init(); startSession(careerSettings(readSettings(), c, season)); };
const openCareer = createCareerPicker($('career'), careerDriver, driveCareer);

function fieldSettings(mixed = $('fieldType').value === 'mixed') {
  return { vehicle: vehicleId($('vehicle').value), mixed,
    opps: cfg.get(mixed ? 'mixedOpps' : 'opps'), rivalCounts: cfg.get('rivalCounts') };
}

function syncGridSetup() {
  const field = fieldSettings(), rivals = rivalModels(field);
  const trial = cfg.get('mode') === 'trial';
  $('rivalCounts').hidden = trial || !field.mixed;
  if (!$('rivalCounts').hidden) updateRivals(rivals, GRID_SIZE - 1, !field.rivalCounts);
  conditions.show();
  goLabel(rivals.length);

  const position = $('gridPosition');
  const { first, last } = classSlots(field.vehicle, rivals);
  const cls = CLASSES[VEHICLES[field.vehicle].classId];
  position.replaceChildren(...Array.from({ length: last - first + 1 }, (_, i) => {
    const label = 'P' + (first + i) + (field.mixed ? ` · ${cls} P${i + 1}` : '');
    return new Option(label, first + i);
  }));
  position.value = clamp(cfg.get('gridPosition'), first, last);
  $('positionField').classList.toggle('hidden', trial || $('grid').value !== 'custom');
}

// The garage half of the menu: the car in the paint it will race in, and that paint's colours around it.
function paintGarage() {
  const id = vehicleId($('vehicle').value), team = clamp(+$('team').value || 0, 0, TEAMS.length - 1), paint = carPaint(id, team);
  showCar($('carPic'), id, team);
  $('carPic').alt = `${VEHICLES[id].name}, ${TEAMS[team].name}`;
  $('carClass').textContent = `${CLASSES[VEHICLES[id].classId]} · ${$('vehicle').selectedIndex + 1} of ${$('vehicle').options.length}`;
  $('showroom').href = './showroom/?car=' + vehicleSlug(id);
  for (const k of ['base', 'field', 'accent']) $('menu').style.setProperty('--' + k, paint[k]);
  $('menu').style.setProperty('--on-accent', paint.ink);
  [...$('teamDots').children].forEach((b, i) => { const on = paint.source === 'team' && i === team; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
}

function setupMenu() {
  const tracksEl = $('tracks');
  const tour = createPhotoTour(TRACKS, showTrack, () => !running && !$('menu').classList.contains('hidden')
    && !tutorial.isOpen && !options.isOpen && !lobby.isOpen && !document.querySelector('dialog[open]'));
  // On narrow screens a partially visible circuit can be selected. Reveal
  // its entire card without moving the rest of the menu vertically.
  const revealTrack = () => {
    const card = tracksEl.querySelector('.sel');
    if (!card || tracksEl.scrollWidth <= tracksEl.clientWidth) return;
    const end = card.offsetLeft + card.offsetWidth;
    tracksEl.scrollLeft = clamp(tracksEl.scrollLeft, end - tracksEl.clientWidth, card.offsetLeft);
  };
  addEventListener('resize', revealTrack);
  function showTrack(def) {
    selTrack = def.id;
    // Only the selected track needs a map. Skip the racing-line solver until we drive.
    const T = trackCache.get(def.id) || buildTrack(def, { lines: false });
    drawTrackPreview($('tiMap'), T);
    $('tiName').textContent = def.name;
    $('tiMeta').textContent = [def.country, (T.length / 1000).toFixed(3) + ' km', ''].join(' · ');
    $('tiMeta').insertAdjacentHTML('beforeend', trackGauge(def.id) + trackLevel(def.id));
    $('tiBlurb').textContent = def.blurb;
    $('practiceModes').hidden = !def.practiceKmh;
    if (def.practiceKmh) $('practiceLimit').textContent = `${def.practiceKmh} km/h max`;
    for (const c of tracksEl.children) {
      const on = c.dataset.id === selTrack;
      c.classList.toggle('sel', on);
      c.setAttribute('aria-pressed', on);
    }
    revealTrack();
    conditions.show(def);
    goLabel();
    tour(def);
  }
  TRACKS.forEach((def) => {
    const card = document.createElement('button');
    const scene = scenes[def.id];
    card.className = 'tcard';
    card.dataset.id = def.id;
    card.title = circuitLabel(def) + ' · ' + trackLevel(def.id);
    card.innerHTML = `<img width="384" height="216" src="${circuitPhoto(def.id, true)}" alt="">${trackGauge(def.id)}<span>${scene.card || def.name}</span>`;
    if (def.practiceKmh) card.insertAdjacentHTML('beforeend', `<small>${trackLevel(def.id)}</small>`);
    card.onclick = () => showTrack(def);
    tracksEl.appendChild(card);
  });
  $('vehicle').innerHTML = vehicleOptions();
  for (const [id, preset] of Object.entries(SETUPS)) {
    $('downforce').add(new Option(`${preset.name} · ${preset.detail.toLowerCase()}`, id));
  }
  const teamSel = $('team');
  TEAMS.forEach((t, i) => { const o = document.createElement('option'); o.value = i; o.textContent = t.name; teamSel.appendChild(o); });
  // the few things on the menu itself; they are remembered like every other setting
  const modeSeg = $('mode');
  const setMode = (v) => {
    modeSeg.querySelectorAll('button[data-v]').forEach((x) => x.classList.toggle('on', x.dataset.v === v));
    cfg.set('mode', v);
    syncGridSetup();
    $('trialHint').hidden = v !== 'trial';
    $('setup').classList.toggle('trial', v === 'trial');
    $('setupTitle').textContent = v === 'trial' ? 'Time trial setup' : 'Race setup';
    $('goText').textContent = v === 'trial' ? 'Start time trial' : 'Start race';
  };
  modeSeg.querySelectorAll('button[data-v]').forEach((b) => (b.onclick = () => setMode(b.dataset.v)));
  $('momentsBtn').onclick = openMoments;
  $('careerBtn').onclick = () => openCareer();
  for (const id of ['showGhost', 'showGlobalGhost']) $(id).onchange = () => {
    cfg.set('showGhost', $(id).checked ? 'on' : 'off');
    syncGhostVisibility();
  };
  syncGhostVisibility();
  const showDiff = () => showRivals(+$('diff').value, { face: $('diffFace'), name: $('diffv'), note: $('diffNote'), range: $('diff') });
  for (const id of ['team', 'laps', 'diff', 'grid', 'vehicle', 'downforce', 'fieldType']) {
    const el = $(id);
    if (id === 'laps' && !prefs.get('gfxAuto')) { prefs.set('gfxAuto', 1); cfg.reset(['quality']); } // Ultra was the default: everyone starts on AUTO once
    if (id === 'laps' && !prefs.get('laps5')) { prefs.set('laps5', 1); cfg.reset(['laps']); }
    if (id === 'laps' && !prefs.get('pitsOn')) { prefs.set('pitsOn', 1); cfg.reset(['pits', 'pitAssist']); } // pit stops and pit assist are on for everyone once; a later choice is kept
    // (the Pro preset used to switch pit assist off with everything else: whoever is on that exact preset gets it back once)
    if (id === 'laps' && !prefs.get('pitAssistPro')) { prefs.set('pitAssistPro', 1); if (cfg.get('pitAssist') === 'off' && Object.entries(AIDS.pro).every(([k, v]) => cfg.get(k) === v)) cfg.reset(['pitAssist']); }
    if (id === 'team' && !prefs.get('teamDraw')) { prefs.set('teamDraw', 1); cfg.reset(['team']); } // the team is drawn at random now: everyone starts with a draw once
    if (id === 'grid' && !prefs.get('qualiOff')) { prefs.set('qualiOff', 1); cfg.reset(['grid']); } // qualifying is off by default now: everyone starts without it once, and a later choice is kept
    el.value = id === 'vehicle' ? vehicleId(cfg.get(id)) : cfg.get(id);
    if (el.tagName === 'SELECT' && el.selectedIndex < 0) el.selectedIndex = 0;
    el.addEventListener('input', () => { if (id === 'diff') snapRivals(el, +cfg.get('diff')); cfg.set(id, el.type === 'number' || el.type === 'range' || id === 'team' ? +el.value : el.value); if (id === 'diff') showDiff(); goLabel(); });
  }
  showDiff();
  // The arrows, setup dropdown and lobby all select the same race car.
  const picker = $('vehicle');
  if (AUTO.has('vehicle')) picker.value = vehicleId(AUTO.get('vehicle'));
  const stepCar = (by) => {
    const n = picker.options.length;
    picker.selectedIndex = (picker.selectedIndex + by + n) % n;
    fire(picker);
  };
  $('carPrev').onclick = () => stepCar(-1); $('carNext').onclick = () => stepCar(1);
  // Choosing a team puts the car in that team's colours, whatever it wore before.
  teamSel.addEventListener('change', () => { cfg.set('livery', 'team'); paintGarage(); });
  $('teamDots').append(...TEAMS.map((t, i) => {
    const b = document.createElement('button');
    b.title = t.name; b.setAttribute('aria-label', t.name);
    b.style.setProperty('--a', t.livery.base);
    b.onclick = () => { teamSel.value = i; fire(teamSel); };
    return b;
  }));
  $('shuffleTeam').onclick = () => { shuffleTeam(); cfg.set('livery', 'team'); teamSel.value = cfg.get('team'); paintGarage(); };
  // laps and starting grid as buttons on the panel; they drive the same hidden controls
  const fire = (el) => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
  const showQuick = () => {
    $('qLapsV').textContent = clamp(+$('laps').value || 5, 1, 50);
    $('qGrid').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === $('grid').value));
  };
  $('qLaps').querySelectorAll('button').forEach((b) => (b.onclick = () => { $('laps').value = clamp((+$('laps').value || 5) + +b.dataset.d, 1, 50); fire($('laps')); }));
  $('qGrid').querySelectorAll('button').forEach((b) => (b.onclick = () => { $('grid').value = b.dataset.v; fire($('grid')); }));
  $('setup').addEventListener('input', showQuick); $('setup').addEventListener('change', showQuick); setTimeout(showQuick);
  picker.addEventListener('input', paintGarage);
  teamSel.addEventListener('input', paintGarage);
  picker.addEventListener('input', syncGridSetup);
  $('fieldType').addEventListener('input', syncGridSetup);
  // Refresh the saved finish on browser Back or after a change in another tab.
  window.addEventListener('pageshow', e => { if (e.persisted) { prefs.reload(); paintGarage(); } });
  window.addEventListener('storage', e => { if (!e.key || e.key.includes('-livery-') || e.key === PREFS_KEY) { prefs.reload(); paintGarage(); } });
  paintGarage();
  $('setupBtn').onclick = () => $('setup').showModal();
  $('closeSetup').onclick = () => $('setup').close();
  $('setup').onclick = (e) => { if (e.target === $('setup') && e.clientX < $('setup').getBoundingClientRect().left) $('setup').close(); }; // (a click on the dimmed menu)
  $('grid').addEventListener('change', syncGridSetup);
  $('gridPosition').onchange = () => cfg.set('gridPosition', +$('gridPosition').value);
  setMode(cfg.get('mode'));
  showTrack(TRACKS.find(t => t.id === selTrack));
  const practice = opps => { audio.init(); startSession(practiceSettings(readSettings(), opps)); };
  $('practice').onclick = () => practice(0);
  $('practiceRace').textContent = `Race ${PRACTICE_RIVALS} rivals`;
  $('practiceRace').onclick = () => practice(PRACTICE_RIVALS);
  $('go').onclick = () => { audio.init(); startSession(readSettings()); };
  $('leadersBtn').onclick = () => leaders.open(readSettings());
  $('mpBtn').onclick = () => lobby.open();
  $('pResume').onclick = () => togglePause(false);
  $('pRestart').onclick = () => { togglePause(false); restartSession(); };
  // out of a qualifying lap you do not want: the race starts now, with you at the back of the grid
  $('pSkipQ').onclick = () => { const q = race?.quali; if (!q) return; togglePause(false); settings.qualiResult = q.result || qualifyingGrid(q.board, player, null); startSession(settings); };
  $('pMenu').onclick = () => { togglePause(false); if (settings?.net) netQuit(); else toMenu(); };
  $('pReplay').onclick = () => startReplay('pause');
  if (flat) {
    $('graphicsNote').hidden = false;
    $('inspectTrack').disabled = true;
    $('inspectTrack').title = 'Free camera requires WebGL 2';
    $('inspectLabel').textContent = 'Track map';
    $('mirror').style.visibility = 'hidden';
    $('showroom').hidden = true;
  }
  $('inspectTrack')?.addEventListener('click', () => {
    startSession({ ...readSettings(), mode: 'trial', preview: true });
  });
  $('pInspect')?.addEventListener('click', () => inspectTrack());
  $('howto').onclick = () => tutorial.open();
  $('pHelp').onclick = () => tutorial.open();
  $('optBtn').onclick = () => options.open();
  $('pOptions').onclick = () => options.open(undefined, canInspect() ? inspectTrack : null);
  renderHelp();
  if (AUTO.get('leaderboard') === '1' && !['auto', 'host', 'room'].some(k => AUTO.has(k))) {
    setTimeout(() => leaders.open(readSettings()), 0);
  } else tutorial.firstRun();
}

// what START will do, in one line above the button
function goLabel(rivals = rivalModels(fieldSettings()).length) {
  const { time, weather } = conditions.read(TRACKS.find((t) => t.id === selTrack)), sky = `${LABEL[time]}, ${LABEL[weather].toLowerCase()}`;
  $('rivals').hidden = cfg.get('mode') === 'trial' || !rivals;
  if (cfg.get('mode') === 'trial') { $('goSub').textContent = `You against the clock · ${sky}`; return; }
  const n = clamp(+$('laps').value || 5, 1, 50), grid = $('grid').value;
  const field = rivals ? `${rivals} rival${rivals === 1 ? '' : 's'}` : 'No rivals';
  const start = !rivals ? '' : grid === 'quali' ? 'Qualifying, then ' : grid === 'custom' ? `From P${$('gridPosition').value || cfg.get('gridPosition')}, ` : '';
  $('goSub').textContent = `${start}${n} lap${n === 1 ? '' : 's'} · ${field} · ${sky}`;
}

function driverProfile() {
  const name = String(prefs.get('driverName', '')).replace(/[<>&"|]/g, '').trim().slice(0, 24); // (the name is shown in markup on every timing screen, here and on the other machines)
  if (!name) return { name: 'You', short: 'YOU' };
  const last = name.split(/\s+/).pop().replace(/[^A-Za-zÀ-ÿ]/g, '');
  return { name, short: (last || name).slice(0, 3).toUpperCase() };
}

// the credits line on the menu, and the key chips shown while driving (always the current bindings)
function renderHelp() {
  // the same keys, as chips, along the bottom of the screen while driving (they dim after the first half minute)
  const k = (id, what) => `<span><kbd>${esc(bindings.text(id).split(' / ')[0])}</kbd>${what}</span>`;
  $('camhint').innerHTML = settings?.practice
    ? k('throttle', 'accelerate') + k('left', 'left') + k('right', 'right') + k('brake', 'brake') + k('flashback', 'rewind 10 s') + '<span><kbd>' + PAUSE_KEY + '</kbd>pause</span>'
    : k('camera', flat ? 'zoom' : 'camera') + k('flashback', 'rewind 10 s') + k('ers', 'boost') + k('line', 'racing line') + '<span><kbd>H</kbd>help</span><span><kbd>' + PAUSE_KEY + '</kbd>pause</span>';
  if (platform.active) {
    document.querySelector('#pause .pkey kbd').textContent = PAUSE_KEY;
    $('showroom').hidden = true;
  }
  $('helpkeys').innerHTML = 'Teams and drivers are fictional. Engineer voice: Kokoro (Apache 2.0). Rendering: three.js (MIT). Circuit data includes the TUMFTM racetrack database (LGPL-3.0).'
    + (platform.active ? ' Pelican Banks and Cobalt Harbour map data © OpenStreetMap contributors (ODbL 1.0).'
      : ' Pelican Banks and Cobalt Harbour map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" style="color:inherit">OpenStreetMap contributors (ODbL 1.0)</a>.')
    // (on a games site the page may not open other pages, and the licence file is not part of that upload)
    + (platform.active ? '' : ' <a href="./NOTICE.md" target="_blank" rel="noopener" style="color:inherit">All credits and licences</a> · <a href="./sound/" style="color:inherit">Engine lab</a>')
    + (buildNote ? `<br><b>${esc(buildNote)}</b>` : '');
}
// The showroom's factory red on the Redshift travels through the existing two-colour multiplayer
// profile. Keep saved team paint and the driver's chosen number intact.
function driverPaint(vehicle, car) {
  if (vehicle !== 'formA' || car.custom || !car.showroom) return car;
  return { custom:true, color:SCUDERIA.color, color2:SCUDERIA.color2, number:car.number || SCUDERIA.number };
}
function isScuderia(paint) {
  return paint?.color === SCUDERIA.color && paint.color2 === SCUDERIA.color2;
}
function readSettings() {
  const on = (k) => cfg.get(k) === 'on';
  const custom = cfg.get('livery') === 'custom';
  return {
    ...fieldSettings(), track: selTrack, downforce: $('downforce').value, mode: cfg.get('mode'), laps: clamp(Math.round(+$('laps').value) || 5, 1, 50),
    diff: +$('diff').value, team: +$('team').value, grid: $('grid').value, gridPosition: +$('gridPosition').value, ...conditions.read(), tyres: cfg.get('tyres'),
    tc: on('tc'), abs: on('abs'), steerAssist: on('stability'), steerSpeed: cfg.get('steerSpeed') / 100, brakeAssist: on('brakeAssist'), pitAssist: on('pitAssist'), manual: cfg.get('gearbox') === 'manual', line: on('line'),
    driver: driverProfile(), car: { custom, showroom: cfg.get('livery') === 'showroom', color: cfg.get('color'), color2: cfg.get('color2'), number: +cfg.get('number') || 0 },
    quality: cfg.get('quality'), pits: cfg.get('pits'), pitLimit: cfg.get('pitLimit'), limits: cfg.get('limits'), safetyCar: 'off', /* (taken out: a crashed rival gets yellow flags and is cleared; ?sc=lap,frac still runs one for tests) */ damage: cfg.get('damage'), rotation: cfg.get('diffOpen'), mirror: on('mirror'), drsAuto: cfg.get('drs') === 'assist',
  };
}

// settings changed in the overlay while a session is running: apply the ones that can change live
function applyLive() {
  syncSharing();
  syncGhostVisibility();
  renderHelp();
  paintGarage();
  hud.mapMode = view.map; hud.towerStyle = cfg.get('tower');
  if (!running || !settings) return;
  const s = settings, on = (k) => cfg.get(k) === 'on';
  s.tc = on('tc'); s.abs = on('abs'); s.steerAssist = on('stability'); s.brakeAssist = on('brakeAssist'); s.drsAuto = cfg.get('drs') === 'assist';
  race.pitAssist = s.pitAssist = on('pitAssist');
  s.steerSpeed = cfg.get('steerSpeed') / 100; s.manual = cfg.get('gearbox') === 'manual';
  s.line = on('line');
  if (s.practice) Object.assign(s, practiceAids);
  const p = race.player;
  p.assists.tc = s.tc; p.assists.abs = s.abs; p.assists.esc = s.steerAssist; p.body.manual = s.manual;
  s.rotation = cfg.get('diffOpen'); p.body.diff = s.rotation;
  inputFilter.speed = s.steerSpeed;
  lineOn = s.line;
  if (on('mirror') !== mirrorOn && usesCenterGlass()) extraMirror = on('mirror');
  mirrorOn = on('mirror');
  if (s.quality !== cfg.get('quality')) {
    s.quality = cfg.get('quality'); quality = pickQuality(s.quality);
    if (!dyn.fixed) { dyn.scale = Math.max(1, minScale()); dyn.capped = false; dyn.probe = dyn.bad = dyn.good = dyn.slow = dyn.block = 0; window.__renderScale = dyn.scale; }
    onResize(); applyWorldQuality();
  }
}

// Everything a session holds on the graphics card: the circuit, the cars, the sun's shadow maps.
// Freed on the way to the menu as well as before the next session (which builds all of it again
// either way, so a restart costs the same): the menu used to sit on a whole circuit and its field.
function freeSession() {
  disposeWorldFx();
  if (headlights) { headlights.dispose(); headlights = null; }
  if (world) { world.dispose(); world = null; }
  flagFx?.dispose(); flagFx = null; scCar?.dispose(); scCar = null;
  for (const c of cars) { scene.remove(c.mesh); c.mesh.userData.dispose?.(); }
  playerRig = null;
  mirror.setWings(null);
  if (trialGhost) { scene.remove(trialGhost); trialGhost.userData.dispose?.(); trialGhost = null; }
  if (mfd) { mfd.tex.dispose(); mfd.mat.dispose(); mfd = null; }
  if (sideGlass) { for (const g of sideGlass) { g.geo.dispose(); g.mat.dispose(); } sideGlass = null; }
  effects?.clear();
  cars = [];
  rivalCars.length = 0;
  rivalSlot.fill(null); podium = null; pitFx = null;
}

function toMenu() {
  onlineTrial = null;
  syncSharing();
  running = false; resultsLive = false; resultsOpen = false; inAd = false; celebrated = false;
  platform.gameplay(false);
  music.play();
  $('pause').style.display = 'none'; paused = false;
  audio.silence();
  hud.show(false);
  $('results').style.display = 'none';
  $('podium').style.display = 'none';
  $('replaybar').style.display = 'none'; $('rewind').style.display = 'none';
  replay = null; rewind = null; radio.reset(null);
  if (flight) { flight.close(); flight = null; } // (an online race that ends while the free camera is open)
  camera.clearViewOffset();
  freeSession();
  $('tags').textContent = '';
  $('time').value = cfg.get('time');
  $('menu').classList.remove('hidden');
  checkBuildOnce();
}

// A page left open (or served from the browser's cache) can be a build behind. The lobby checked when
// it was opened; most players never open it, so the menu checks too, once it is first shown and not
// in a session. (lobby.checkBuild fetches the files afresh and reloads, once per build per tab.)
let buildChecked = false;
async function checkBuildOnce() {
  if (buildChecked || location.protocol === 'file:' || ['auto', 'host', 'room', 'bench'].some((k) => AUTO.has(k))) return;
  buildChecked = true;
  try {
    const got = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout?.(4000) })).json();
    // (only from the bare menu: never under a race that started meanwhile, a dialog or the lobby)
    if (got.build > BUILD && !running && !lobby.isOpen && !options.isOpen && !tutorial.isOpen && !leaders.dialog.open && $('loading').classList.contains('hidden')) lobby.checkBuild(() => !running && !lobby.isOpen && !options.isOpen && !tutorial.isOpen && !leaders.dialog.open && $('loading').classList.contains('hidden'));
  } catch (e) { /* offline, or no version file: carry on with what we have */ }
}

// ---------------------------------------------------------------- online
// (see net/session.js for how a race is shared between machines)
const net = new Net();
const netProfile = () => {
  const vehicle = vehicleId($('vehicle').value);
  const car = driverPaint(vehicle, { custom: cfg.get('livery') === 'custom', showroom: cfg.get('livery') === 'showroom', color: cfg.get('color'), color2: cfg.get('color2'), number: +cfg.get('number') || 0 });
  return { ...driverProfile(), vehicle, downforce: $('downforce').value, team: +$('team').value, car };
};
const lobby = new Lobby({
  net, tracks: TRACKS, teams: TEAMS, vehicleOptions, profile: netProfile, audio: () => audio.init(),
  setName(v) { prefs.set('driverName', String(v).trim()); syncSharing(); },
  notice(text) { buildNote = text; renderHelp(); },
  setTeam(i) { $('team').value = i; $('team').dispatchEvent(new Event('input', { bubbles: true })); },
  setVehicle(v) {
    $('vehicle').value = vehicleId(v);
    $('vehicle').dispatchEvent(new Event('input', { bubbles: true }));
  },
  roomDefaults: () => {
    const track = AUTO.get('track') || selTrack;
    const def = TRACKS.find((t) => t.id === track);
    const laps = clamp(Math.round(+(AUTO.get('laps') || $('laps').value)) || 5, 1, 50);
    const setup = conditions.read(def ?? TRACKS[0], laps);
    if (AUTO.has('time')) setup.time = AUTO.get('time');
    if (AUTO.has('wx')) setup.weather = AUTO.get('wx');
    return { fieldType: 'mixed', track, laps, ...conditionsFor(def ?? TRACKS[0], { ...setup, laps }), ai: AUTO.get('ai') || 'auto', diff: +$('diff').value };
  },
  trackConditions: conditions.read,
  start: netStart,
});

// host: seat everyone, fill the rest of the grid with AI if wanted, draw the grid order and send
// the event to the room
function netStart() {
  const c = net.cfg;
  const hostCar = vehicleId(net.players[0].vehicle);
  const rivals = roomRivals(c, hostCar, net.players.length);
  if (net.players.length + rivals.length > GRID_SIZE) return;
  if (c.ai === 'custom') shuffle(rivals);
  const seats = TEAMS.map(t => t.drivers.map(() => null)), grid = [];
  for (const p of net.players) {
    // your team if it has a free car (the number two seat first), otherwise the next team with one
    let t = p.team, seat = seats[t][1] == null ? 1 : seats[t][0] == null ? 0 : -1;
    if (seat < 0) { seat = 1; t = seats.findIndex((x) => x[1] == null); if (t < 0) { seat = 0; t = seats.findIndex((x) => x[0] == null); } }
    if (t < 0) continue;
    seats[t][seat] = p.id;
    const vehicle = roomVehicle(p.vehicle, hostCar, c.fieldType);
    const factory = p.vehicle === 'formA' && isScuderia(p.car);
    const car = factory && vehicle !== 'formA' ? { number:p.car.number === SCUDERIA.number ? 0 : p.car.number } : p.car;
    grid.push({ vehicle, downforce: p.downforce, o: p.id, ai: 0, team: t, seat, takeover: aiParams(c.diff, TEAMS[t].pace, seat),
      name: p.name, short: p.short, num: car.number || TEAMS[t].drivers[seat][2], custom: car.custom ? { color: car.color, color2: car.color2 } : null });
  }
  for (const { team, seat } of GRID_SEATS) {
    if (!rivals.length) break;
    if (seats[team][seat] != null) continue;
    grid.push({ vehicle: rivals.shift(), o: 0, ai: 1, team, seat, ...aiParams(c.diff, TEAMS[team].pace, seat % 2),
      c: ['S', 'S', 'M', 'M', 'M', 'H'][Math.floor(Math.random() * 6)] });
  }
  shuffle(grid);
  if (c.fieldType === 'mixed') grid.sort(byClass);
  const trackDef = TRACKS.find((t) => t.id === c.track);
  net.startRace({ track: c.track, laps: c.laps, ...conditionsFor(trackDef, c), seed: Math.floor(Math.random() * 4294967296),
    pits: cfg.get('pits'), pitLimit: cfg.get('pitLimit'), limits: cfg.get('limits'), grid });
}

// every machine: the grid of the event as this machine runs it (its own car driven here, the
// host's machine also drives the AI, everything else follows the network)
function netGrid(s) {
  return s.net.grid.map((g) => {
    const team = TEAMS[g.team], seat = g.seat;
    if (g.ai) {
      const [name, short, number] = team.drivers[seat];
      return { vehicle: vehicleId(g.vehicle), name, short, number, team: team.name, color: team.color, color2: team.color2, skill: g.skill, brake: g.brake, aggression: g.aggression, consistency: g.consistency,
        racecraft: g.racecraft, startDelay: g.startDelay, level: g.level, lineBias: g.lineBias, compound: g.c, remote: !net.isHost };
    }
    const p = cleanProfile({ name: g.name, short: g.short, car: g.custom ? { custom: true, ...g.custom } : {} });
    const base = { vehicle: vehicleId(g.vehicle), setup: { downforce: g.downforce }, name: p.name, short: p.short, number: clamp(g.num | 0, 0, 99), team: team.name, color: g.custom ? p.car.color : team.color, color2: g.custom ? p.car.color2 : team.color2,
      custom: g.custom ? { color: p.car.color, color2: p.car.color2 } : null };
    if (g.o !== net.id) return { ...base, remote: true, friend: true, compound: 'M' };
    return { ...base, isPlayer: true, compound: s.tyres, assists: { tc: s.tc, abs: s.abs, esc: s.steerAssist }, manual: s.manual, setup: { downforce: g.downforce, diff: s.rotation } };
  });
}

// names over friends' cars: near enough to matter, in front of the camera
function nameTags() {
  for (const c of cars) {
    if (!c.tag) continue;
    let show = !podium && c.mesh.visible && c.e.friend; // (a car the AI has taken over is no longer a friend's)
    if (show) {
      const d = c.mesh.position.distanceTo(camera.position);
      _v.copy(c.mesh.position); _v.y += 1.3; _v.project(camera);
      show = d < 160 && d > 3 && _v.z < 1 && Math.abs(_v.x) < 1 && Math.abs(_v.y) < 1;
      if (show) c.tag.style.transform = `translate(${((_v.x + 1) * innerWidth / 2 / (window.__fit || 1)).toFixed(1)}px, ${((1 - _v.y) * innerHeight / 2 / (window.__fit || 1)).toFixed(1)}px) translate(-50%, -100%)`;
      c.tag.style.opacity = d > 110 ? ((160 - d) / 50).toFixed(2) : '1';
    }
    const disp = show ? '' : 'none';
    if (c.tag.style.display !== disp) c.tag.style.display = disp;
  }
}

// leave an online race: the host takes everyone back to the room, anyone else leaves the room
function netQuit() {
  if (net.isHost) net.endRace();
  else { net.leave(); toMenu(); }
}

net.on.lobby = () => lobby.refresh();
net.on.say = (text) => { if (running) hud.toast(text); };
net.on.go = (m) => {
  lobby.hide();
  const s = readSettings();
  Object.assign(s, { mode: 'race', track: TRACKS.some((t) => t.id === m.track) ? m.track : TRACKS[0].id, laps: clamp(Math.round(+m.laps) || 5, 1, 50),
    pits: m.pits === 'off' ? 'off' : 'required', pitLimit: m.pitLimit === 'off' ? 'off' : 'on', limits: m.limits === 'off' ? 'off' : 'on', net: m });
  Object.assign(s, conditionsFor(TRACKS.find(t => t.id === s.track), { ...m, laps: s.laps }), { seed: Number.isInteger(m.seed) ? m.seed : 0 });
  startSession(s);
};
net.on.end = () => { if (running) toMenu(); lobby.show(); };
net.on.closed = (why) => { if (running && settings?.net) toMenu(); lobby.show(why); };

// ---------------------------------------------------------------- session
function playerEntry(s, compound = s.tyres) {
  const team = TEAMS[s.team];
  const d = s.driver || { name: 'You', short: 'YOU' };
  const car = driverPaint(s.vehicle, s.car || {});
  return { vehicle: s.vehicle, name: d.name, short: d.short, number: car.number || team.drivers[1][2], team: team.name, color: car.custom ? car.color : team.color, color2: car.custom ? car.color2 : team.color2, teamObj: team, isPlayer: true,
    custom: car.custom ? { color: car.color, color2: car.color2 } : null, compound, assists: { tc: s.tc, abs: s.abs, esc: s.steerAssist }, manual: s.manual, setup: { downforce: s.downforce, diff: s.rotation } };
}

// One-shot qualifying: every rival's flying lap is driven for real by its AI on an empty track
// (same rolling start as the player gets), so the times match the pace they will race at.
const QUALI_ROLL = { qualifying: true, rollBack: 280, rollV: 55 };
function simulateQuali(T, field, weather, vehicle) {
  const idle = { throttle: 0, brake: 0, steer: 0 };
  const eventField = [...field, { vehicle }];
  return field.map((f) => {
    const r = new Race(T, { laps: 99, mode: 'trial', grid: [{ ...f, compound: 'S' }], eventField, ...QUALI_ROLL, weather });
    const e = r.entries[0];
    for (let t = 0; e.lastLap == null && t < 260; t += 1 / 30) r.update(1 / 30, idle);
    return { vehicle: f.vehicle, name: f.name, short: f.short, team: f.team, color: f.color, time: e.lastLap != null ? e.lastLap + Math.random() * 0.12 : 999 };
  }).sort((a, b) => a.time - b.time);
}

function finishQuali() {
  const q = race.quali;
  q.done = true;
  const rows = qualifyingGrid(q.board, player, q.time);
  q.result = rows;
  player.autopilot = true;
  player.ai = new AIDriver(player, race, { skill: 0.85, aggression: 0, consistency: 1 });
  audio.silence();
  hud.qualiResults(rows, race.T.name, q.mixed);
  $('qRace').onclick = () => { settings.qualiResult = rows; startSession(settings); };
  $('qAgain').onclick = () => startSession(settings);
  $('qMenu').onclick = () => toMenu();
}

function qualiUpdate() {
  const q = race.quali;
  if (!q || q.done) return;
  if (player.lap > q.lapSeen) {
    q.lapSeen = player.lap;
    if (player.lap === 1) hud.toast('FLYING LAP: GO', 'go');
    if (player.lastLap != null && player.lap >= 2) {
      q.attempts++;
      if (player.lastLapValid) { q.time = player.lastLap; q.endT = race.time; }
      else if (q.attempts < 2) hud.toast('LAP DELETED · ONE MORE ATTEMPT', 'warn');
      else { q.time = null; q.endT = race.time; }
    }
  }
  if (q.endT != null && race.time - q.endT > 1.2) finishQuali();
}

// A retry has the same track, field, paint and weather plan. Keep those GPU
// resources, but create a fresh race (including AI, timing, wear and damage).
function restartSession() {
  const s = settings;
  if (!s.moment) { startSession(s); return; }
  race = new Race(getTrack(s.track), { ...race.opts, grid: buildGrid(s, playerEntry(s)), pitAssist: s.pitAssist });
  player = race.player;
  for (const c of cars) {
    c.e = race.entries[c.e.id];
    c.surfH = c.kerbRoll = c.brakeHeat = c.sparkT = 0;
    if (c.mesh.userData.flapPivot) c.mesh.userData.flapPivot.rotation.z = 0;
  }
  effects?.clear();
  rivalSlot.fill(null);
  mirror.reset();
  hud.setTrack(race.T);
  lineGrip = -1;
  drsWas = '';
  inputFilter.wheel = inputFilter.throttle = inputFilter.brake = 0;
  $('results').style.display = $('rewind').style.display = 'none';
  resultsOpen = false; celebrated = false;
  beginDriving(s);
}

function beginDriving(s) {
  // Reset with the new race in place, not when a restart is asked for: the old race draws a few more
  // frames while the circuit is built, and one of them could stamp its own lights-out time again.
  lightsOn = 0; guidePit = false;
  fifthLightShownAt = greenShownAt = throttleEdgeAt = pauseLaunchAt = null;
  if (s.moment) {
    keys.clear();
    pressed.clear();
    $('toast').classList.remove('show');
  }
  recorder = new Recorder(race.entries.length);
  snaps = []; snapT = 0; rewind = null; replay = null; radio.reset(null);
  holdT = 0; bottoming = 0; shake = 0; lastCamDist = null; pitCam = false; // (left over from the session before: a flashback's hold, a crash's shake)
  hud.mapMode = view.map; hud.towerStyle = cfg.get('tower');
  hud.lastEvt = 0;
  hud.show(true);
  introT = race.mode === 'race' && !s.moment ? FLYBY : 0;
  flyby = null;
  mirrorOn = s.mirror !== false;
  extraMirror = false;
  lineOn = s.line;
  layoutMirror();
  resultsShown = 0; resultsFrozen = false;
  paused = false;
  running = true;
  lastGear = s.moment ? player.body.gear : 1;
  syncCars(0);
  snapCamera();
}

function startSession(s, inspectionPose) {
  music.stop();
  settings = s;
  renderHelp();
  inputFilter.speed = s.steerSpeed || 1;
  inputFilter.wheel = inputFilter.throttle = inputFilter.brake = 0;
  quality = pickQuality(s.quality);
  $('menu').classList.add('hidden');
  $('results').style.display = 'none';
  $('podium').style.display = 'none';
  $('loading').classList.remove('hidden');
  resultsOpen = false; inAd = false; celebrated = false;
  platform.gameplay(false); platform.loading(true);
  if (s.mode === 'race' && !s.field && !s.net) s.field = makeField(s);
  // qualifying first, when the grid is to be earned
  const isQuali = s.mode === 'race' && !s.net && s.grid === 'quali' && s.field.length > 0 && !s.qualiResult;
  $('loadtxt').textContent = isQuali ? 'QUALIFYING · RIVALS ARE SETTING THEIR TIMES' : 'BUILDING CIRCUIT';
  setTimeout(() => {
    // (the room closed, or its host ended the race, while this screen was coming up: back to the menu, where
    // the lobby already says why, instead of starting a race nobody else is in)
    if (s.net && !net.inRace) { $('loading').classList.add('hidden'); platform.loading(false); toMenu(); return; }
    let T = getTrack(s.track);
    freeSession(); // teardown
    rendererStarted = true;
    onResize();
    if (renderer) renderer.shadowMap.needsUpdate = true;

    podium = null; podiumT = 0;
    // Qualifying and restarts keep the same draw. Only a Grand Prix runs the schedule.
    const forecast = s.forecast ??= forecastFor(T, s);
    const wetStart = forecast.start === 'rainy';
    if (isQuali) {
      // qualifying is run in the conditions the race will start in
      if (!s.qualiBoard) s.qualiBoard = simulateQuali(T, s.field, wetStart ? 'wet' : 'dry', s.vehicle);
      race = new Race(T, { laps: 99, mode: 'trial', grid: [playerEntry(s, 'S')], eventField: s.field, ...QUALI_ROLL, time: period(forecast.phase), weather: forecast.start, pitAssist: s.pitAssist, pitLimit: s.pitLimit, trackLimits: s.limits });
      const mixed = s.field.some(f => VEHICLES[f.vehicle].classId !== race.player.classId);
      race.quali = { board: s.qualiBoard, mixed, attempts: 0, lapSeen: 0, time: null, endT: null, done: false };
    } else {
      race = new Race(T, { laps: s.laps, mode: s.mode, grid: s.net ? netGrid(s) : buildGrid(s, playerEntry(s)), pits: s.pits, forecast, pitAssist: s.pitAssist, pitLimit: s.pitLimit, trackLimits: s.limits, safetyCar: s.safetyCar, damage: s.damage, moment: s.moment, practice: s.practice,
        ...(s.net ? { clock: net.clock() } : {}) });
    }
    T = race.T;
    player = race.player;
    $('radio').style.setProperty('--team', player.color || '#35b6ff');
    hud.setTrack(T);
    lineGrip = 1; drsWas = '';
    if (renderer) {
      const prof = race.profileFor(1.0).I.v;
      const teams = race.boxTeams.map(n => TEAMS.find(t => t.name === n));
      world = buildWorld(scene, renderer, T, { teams, conditions: race, pitLimit: race.pitLimit, profile: prof, lineProfile: race.humanProfile(), poleSide: race.poleSide(), gridSize: isQuali ? s.field.length + 1 : race.entries.length });
      if (fxOff.has('merge')) {
        // ?fx=merge: static scenery joined into one mesh per material, then cut into a few large pieces a
        // camera can cull (?fx=merge,nosplit: joined only). Measured on an M2 Pro it takes a third of the
        // draw calls away and makes under 2% difference to the frame, so it is off; it is here to try on a
        // weak graphics chip, with ?bench=40ab for the comparison.
        window.__merge = mergeStatic(world.root, { free: !FXQ.get('bench') });
        if (!fxOff.has('nosplit')) window.__merge.pieces = chunkForCulling(world.root, { only: (m) => m.userData.merged, trisPerPiece: +FXQ.get('piece') || 12000, minTris: 16000, minCell: 150 }).pieces;
      }
      pitFx = buildPitLane(world.root, T, { teams, pitLimit: race.pitLimit, night: race.forecast.hasNight, box: player.box });
      buildDrsMarkers(world.root, T);
      flagFx = buildFlagPanels(world.root, T);
      if (fxOff.has('chunk')) window.__chunks = chunkForCulling(world.root); // ?fx=chunk: cut site-wide meshes into pieces a camera can cull (no gain measured on an M2; meant for trying on a weak GPU)
      if (race.scOn) scCar = buildSafetyCar(scene, customTeam(TEAMS[0], { color: '#c9ced4', color2: '#d6ff3d' }));
      world.startWeather({ wet: race.forecast.canRain, wetness: race.wetness, rain: race.rain, effects }); // sets world.weather (null in settled dry weather)
      if (!fxOff.has('noruns')) cullByRuns(world.root);
      updateOncePerFrame(world.root);
      applyWorldQuality();
      lineOn = s.line;
      world.line.mesh.visible = s.line;
      // The picker only needs the venue. A paused driving session keeps its own car and recorder.
      if (s.preview) {
        running = paused = true;
        $('loading').classList.add('hidden'); platform.loading(false);
        inspectTrack(inspectionPose);
        return;
      }
      effects.setSmokeColor(T.def.scenery === 'desert' || T.def.scenery === 'sakhir' ? 0xd9c4a0 : 0xd8d8d8);
      const raceLivery = readLivery(player.vehicle);
      for (const e of race.entries) {
        let team = TEAMS.find((t) => t.name === e.team);
        const paint = race.opts.grid[e.id].custom; // a driver's own colours (the player's, or a friend's online)
        if (paint) team = customTeam(team, paint);
        // Everyone wears their team's design. The player can choose their showroom finish instead.
        const car = finishes[e.vehicle];
        const livery = car && e.isPlayer && s.car?.showroom ? studyLivery(e.vehicle, car.preferred, raceLivery) : undefined;
        if (livery != null && !paint) {
          const [,color,,color2] = car.options[livery];
          team = customTeam(team, {color,color2});
        }
        if (e.vehicle === 'formA' && isScuderia(paint)) {
          team = { ...team, ...SCUDERIA };
        }
        const factoryNumber = livery != null && e.isPlayer && e.vehicle === 'proto1' && !s.net && !paint && !s.car?.number;
        const mesh = buildCar(team, factoryNumber ? car.numbers[livery] : e.number, COMPOUNDS[e.body.compound].color, e.vehicle, !e.isPlayer, livery, e.isPlayer ? quality.carFine ?? 1 : 1);
        // Endurance number panels are backlit under the night lighting rig.
        if (race.forecast.hasNight && mesh.userData.numberBoards) for (const board of mesh.userData.numberBoards) {
          board.emissiveMap = board.map;
          board.emissive.setHex(0xffffff);
          board.emissiveIntensity = 1.25 * world.lamps;
        }
        scene.add(mesh);
        const c = { e, mesh, brakeHeat: 0, sparkT: 0 };
        cars.push(c);
        if (!e.isPlayer) rivalCars.push(c);
      }
      headlights = race.forecast.hasNight || race.forecast.canRain ? buildHeadlights(scene, cars, { pool: quality === QUALITY.low ? 2 : 4, floodlit: world.floodlit }) : null;
      // online: a name floats over each friend's car
      $('tags').textContent = '';
      for (const c of cars) if (c.e.friend) { c.tag = document.createElement('i'); c.tag.textContent = c.e.name; c.tag.style.borderColor = c.e.color; c.tag.style.display = 'none'; $('tags').appendChild(c.tag); }
      setupPlayerCar();
      // TV camera spots
      tvSpots = [];
      streetCamera = T.id === 'monaco' ? streetCameras(T) : null;
      pitRoadCamera = ['daytona', 'indianapolis', 'meadow'].includes(T.id) ? pitRoadCameras(T) : null;
      if (!streetCamera) for (let i = 0; i < T.N; i += Math.round(220 / T.ds)) {
        const k = T.id === 'indianapolis' && i === 0 ? Math.round(42 / T.ds) : i;
        let side = (i / Math.round(220 / T.ds)) % 2 ? 1 : -1;
        if (T.pit.zone[k]) side = -T.pit.side; // never from behind the pit building
        const wall = side === 1 ? T.wallL[k] : T.wallR[k];
        // Look over the lip of the speedway's tall catch fence, and stay trackside of Monza's trees.
        const d = side * (wall + (T.bankHeight ? -1.5 : T.id === 'monza' ? -1.2 : 6));
        const h = T.h[k] + (T.bankHeight?.(k, side * wall) ?? 0);
        tvSpots.push({ i, p: new THREE.Vector3(T.x[k] + T.nx[k] * d, h + (T.id === 'indianapolis' && i === 0 ? 11.5 : (T.bankHeight ? 9 : 5) + Math.random() * 4), -(T.y[k] + T.ny[k] * d)) });
      }
    } else {
      // Positional audio uses these transforms even when there are no 3D models.
      cars = race.entries.map(e => ({ e, mesh: new THREE.Object3D() }));
    }
    onlineTrial = recordRec = null;
    if (race.isTimeTrial) {
      trialRec = []; bestRec = null;
      setTrialGhost(s.record);
      onlineTrial = makeOnlineTrial(s);
    }
    beginDriving(s);
    if (renderer) compileScene();
    $('loading').classList.add('hidden');
    platform.loading(false);
    if (s.net) {
      net.attach(race); // tells the room this machine is ready; the host then sets the lights going for everyone
      if (LOCAL && AUTO.get('autopilot')) setTimeout(() => window.__apex.autopilot(), 300); // (two-browser tests on this machine only: never for a player in a real room)
    }
    const wxNote = (LABEL[period(forecast.phase)] + ' · ' + LABEL[forecast.start]).toUpperCase();
    if (s.moment) return;
    if (s.practice) hud.toast(`${race.isTimeTrial ? 'PRACTICE' : s.laps + ' LAPS'} · ${race.practiceKmh} km/h MAX`);
    else if (race.isTimeTrial && s.record) hud.toast(`RECORD GHOST${trialGhost ? '' : ' HIDDEN'} · ${s.record.name} · ${fmtTime(s.record.ms / 1000)}`);
    else if (race.isTimeTrial) hud.toast(`TIME TRIAL · ${wxNote}`);
    else if (isQuali) hud.toast(wetStart ? 'WET QUALIFYING · ONE FLYING LAP' : 'QUALIFYING · ONE FLYING LAP');
    else hud.toast(`${wxNote} · ${s.laps} LAPS`);
    // A saved view opens once in a real session, so leaving it works just like a manual pause.
    if (inspectionPose != null && canInspectSession()) {
      updateCamera(0);
      togglePause(true);
      inspectTrack(inspectionPose);
    }
  }, 30);
}

// Build every shader the session holds while the loading screen is still up, including those of
// things out of sight at the start (brake glow, pit crews, the far side of the circuit). Each one
// used to be built in the frame that first showed it, which held that frame up.
function compileScene() {
  const target = renderer.getRenderTarget();
  try {
    renderer.setRenderTarget(post.sceneRT); // (a shader depends on what it is drawn into)
    renderer.compile(scene, camera);
    renderer.setRenderTarget(null);
    renderer.compile(mirror.hud, mirror.hudCam); // the mirror strip goes straight to the canvas
  } finally { renderer.setRenderTarget(target); }
}

// The display and mirror glass share the current race instruments and rear camera.
function setupPlayerCar() {
  const ud = cars.find((c) => c.e === player).mesh.userData;
  playerRig = ud;
  if (!ud.cockpit) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    mfd = { cv, g: cv.getContext('2d'), tex, mat: new THREE.MeshBasicMaterial({ map: tex }), key: '' };
    ud.screen.material = mfd.mat;
  }
  const gt296 = ud.vehicle === 'volante' && ud.cockpit;
  mirror.setWings(ud.cockpit?.sf21 || ud.cockpit?.f2 || ud.cockpit?.oreca || ud.cockpit?.cadillac || ud.cockpit?.evo || gt296 || ud.cockpit?.vantage || ud.vehicle === 'mercedes' || (ud.vehicle === 'falke' && ud.cockpit) ? ud.mirrors : null);
  const views = [...ud.mirrors];
  if (ud.cockpit?.rightMonitor) views.push({mesh:ud.cockpit.rightMonitor, side:1});
  sideGlass = views.map(({ mesh, side }) => {
    // Dedicated wing cameras already have the correct horizontal framing.
    const wing = side && mirror.wings;
    const geo = mesh.geometry.clone(), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i), v = uv.getY(i);
      if (wing || side === 0) uv.setX(i, 1 - u);
      else uv.setXY(i, side === 1 ? 0.46 * (1 - u) : 1 - 0.46 * u, 0.12 + 0.76 * v);
    }
    const mat = new THREE.MeshBasicMaterial({ map: mirror.texture(side) });
    // Give the small mirror images enough exposure to resolve unlit road edges.
    const monitor = mesh === ud.cockpit?.rightMonitor;
    const nightGain = ud.cockpit?.oreca ? (monitor ? 3.8 : 1.35) : ud.cockpit?.vantage ? (monitor ? 2.15 : 1.4)
      : gt296 || ud.cockpit?.f2 || ud.cockpit?.cadillac ? 2.4 : 1;
    mesh.geometry = geo; mesh.material = mat;
    return { mesh, geo, mat, nightGain };
  });
}

function drawMfd() {
  if (!mfd) return;
  const b = player.body, g = mfd.g;
  const rev = Math.max(0, Math.min(15, Math.round(((b.rpm / b.p.rpmMax - 0.56) / 0.44) * 15)));
  const gear = b.gear === -1 ? 'R' : b.gear === 0 ? 'N' : String(b.gear);
  const kmh = Math.round(b.speed() * 3.6), ers = b.p.ersCap ? Math.round(b.ers / b.p.ersCap * 100) : '–';
  const rpm = (player.vehicle === 'volante' || player.vehicle === 'ashford' || player.vehicle === 'proto2' || player.vehicle === 'formB') ? Math.round(b.rpm / 10) * 10 : null;
  const key = `${rev}|${gear}|${kmh}|${rpm ?? ers}|${player.pos}|${player.lap}|${b.drsOpen}`;
  if (key === mfd.key) return;
  mfd.key = key;
  g.fillStyle = '#04060a'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 15; i++) { g.fillStyle = i >= rev ? '#1a1d24' : i < 5 ? '#00e676' : i < 10 ? '#ff1744' : '#7c4dff'; g.fillRect(10 + i * 16, 6, 12, 9); }
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#ffe600'; g.font = '900 78px Arial'; g.fillText(gear, 128, 92);
  g.fillStyle = '#ffffff'; g.font = '800 30px Arial'; g.fillText(String(kmh), 50, 62);
  g.fillStyle = '#8a93a0'; g.font = '700 13px Arial'; g.fillText('KM/H', 50, 80);
  g.fillStyle = b.deploying ? '#ffe600' : '#7fd4ff'; g.font = '800 30px Arial'; g.fillText(String(rpm ?? ers), 206, 62, 82);
  g.fillStyle = '#8a93a0'; g.font = '700 13px Arial'; g.fillText(rpm == null ? 'ERS %' : 'RPM', 206, 80);
  g.fillStyle = '#ffffff'; g.font = '800 18px Arial';
  g.fillText(race.mode === 'race' ? `P${player.pos}` : 'TT', 50, 116); g.fillText(`L${Math.max(1, player.lap)}`, 206, 116);
  if (b.drsOpen) { g.fillStyle = '#00e676'; g.fillRect(96, 100, 64, 20); g.fillStyle = '#000'; g.font = '900 15px Arial'; g.fillText('DRS', 128, 116); }
  else if (player.vehicle === 'proto1') { g.fillStyle = '#d6e1ea'; g.font = 'bold 13px Arial'; g.fillText('VESPERWEALD', 128, 116); }
  mfd.tex.needsUpdate = true;
}

function togglePause(force) {
  if (!running) return;
  redrawStatic = true;
  paused = force === undefined ? !paused : force;
  if (paused) radio.stop();
  $('pause').style.display = paused ? 'flex' : 'none';
  // online the race cannot stop for one player: the menu opens over a race that carries on
  const mp = !!settings?.net;
  $('pTitle').textContent = mp ? 'RACE MENU' : 'PAUSED';
  $('pNote').style.display = mp ? '' : 'none';
  $('pRestart').style.display = $('pReplay').style.display = mp ? 'none' : '';
  $('pRestart').textContent = settings.moment ? 'RETRY MOMENT' : 'RESTART SESSION';
  if ($('pInspect')) $('pInspect').hidden = !canInspect();
  $('pSkipQ').hidden = !race?.quali || mp;
  $('pMenu').textContent = !mp ? 'QUIT TO MENU' : net.isHost ? 'END THE RACE FOR EVERYONE' : 'LEAVE THE ROOM';
  if (!mp) {
    if (paused) { audio.silence(); if (greenShownAt != null && player.launchPending) pauseLaunchAt = performance.now(); }
    else if (pauseLaunchAt != null) { greenShownAt += performance.now() - pauseLaunchAt; pauseLaunchAt = null; }
  }
}

let wideView = false;
function cycleCamera() {
  if (flat) {
    wideView = !wideView;
    hud.toast(wideView ? 'WIDE OVERHEAD' : 'OVERHEAD');
    return;
  }
  camMode = (camMode + 1) % CAMS.length;
  hud.toast(`CAMERA: ${camLabel(CAMS[camMode])}`);
  snapCamera();
}

// ---------------------------------------------------------------- per-frame visuals
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();

// Apply absolute angles only when a camera needs the animated rig. The
// simulation keeps advancing wheel angles and brake heat at every distance.
function poseWheels({mesh, e, brakeHeat}) {
  const ud = mesh.userData, b = e.body;
  // Convert the simulated rolling distance to the SF21's 670 mm tyres.
  // Leave physics, telemetry and replay angles in their existing units.
  const scale = ud.vehicle === 'formA' ? b.p.wheelR / ud.tyreRadius : 1;
  for (const w of ud.wheels) {
    if (w.front) w.steer.rotation.y = b.delta;
    w.spin.rotation.z = -scale * (w.front ? b.frontWheelAng || 0 : b.wheelAng);
    w.disc.material.emissiveIntensity = brakeHeat * 2.5;
  }
  const angle = -b.delta * 5.5;
  ud.steeringWheel.rotation.x = ud.cockpit?.wheelAngle?.(angle) ?? angle;
}

function inCockpit(entry) {
  return entry === player && CAMS[camMode] === 'COCKPIT' && !lookBack && !flight
    && !pitCam && (!podium || !!replay) && !showroom && introT <= 0;
}

function syncCars(dt) {
  if (flat) {
    for (const { e, mesh } of cars) mesh.position.set(e.rX ?? e.body.X, e.h ?? 0, -(e.rY ?? e.body.Y));
    return;
  }
  world.setConditions(race);
  if (sideGlass) for (const g of sideGlass) g.mat.color.setScalar(1 + (g.nightGain - 1) * world.lamps);
  const T = race.T, now = performance.now();
  const blink = Math.floor(now / 120) % 2 === 0;
  for (const c of cars) {
    const { e, mesh } = c;
    const b = e.body;
    c.poseDetail = null;
    if ((e.dsq || e.gone) && !replay) { mesh.visible = false; continue; }
    if (c.parked && !replay) { // parc ferme in front of the podium
      mesh.position.copy(c.parked.pos); mesh.rotation.set(0, c.parked.rotY, 0); mesh.visible = true;
      mesh.userData.driver.visible = false;
      for (const w of mesh.userData.wheels) if (w.front) w.steer.rotation.y = 0;
      continue;
    }
    const herr = b.psi - roadHeading(T, e);
    // A car crossing a steep bank pitches as well as rolling. Keep the
    // road pose for the cameras, separate from suspension movement.
    if (T.bankHeight) c.tilt = carTilt(e.grade, e.camber, herr);
    const grade = c.tilt?.grade ?? (e.grade || 0) * Math.cos(herr);
    const camber = c.tilt?.camber ?? (e.camber || 0) * Math.cos(herr);
    // ride height follows the surface the car is on: raised kerbs and anti-cut sausages lift the
    // chassis, verges fall away by a few centimetres, and the pit apron stays level with the track
    const over = Math.abs(e.d) - (T.halfWidth?.[e.idx] ?? T.width / 2) - 1.4;
    const inPits = e.pit || e.replayPit || (T.pit.zone[e.idx] && e.d * T.pit.side > 0);
    const axleH = ((e.surfF?.h || 0) + (e.surfR?.h || 0)) * 0.5;
    const surfH = T.contactIncludesVerge ? axleH : Math.max(0, axleH);
    c.surfH = (c.surfH || 0) + (surfH - (c.surfH || 0)) * Math.min(1, dt * 28);
    const off = T.contactIncludesVerge || c.surfH > 0.002 ? c.surfH : over <= 0 ? 0 : inPits ? -0.012 : -0.012 - Math.min(0.06, over * 0.008);
    const onKerb = (e.surfF?.kerb || 0) > 0 || (e.surfR?.kerb || 0) > 0;
    const kBump = Math.max(e.surfF?.bump || 0, e.surfR?.bump || 0);
    const kerbBump = !T.contactHeight && onKerb && b.speed() > 5 ? Math.sin(e.s * 2.8) * 0.012 * Math.min(2.0, kBump) : 0; // kerb ridges, not noise
    mesh.position.set(e.rX ?? b.X, (e.rH ?? e.h ?? 0) + off + kerbBump, -(e.rY ?? b.Y));
    mesh.rotation.order = 'YZX';
    mesh.rotation.y = e.rPsi ?? b.psi;
    // stiff race suspension: a few millimetres of dive and roll, plus track cross-slope banking
    mesh.rotation.z = Math.atan(grade) + clamp(b.axS * 0.00022, -0.011, 0.007);
    mesh.rotation.x = camber + clamp(b.ayS * 0.00038, -0.019, 0.019);
    if (T.contactHeight) {
      const roll = ((e.surfF?.roll || 0) + (e.surfR?.roll || 0)) * 0.5;
      c.kerbRoll = (c.kerbRoll || 0) + (roll - (c.kerbRoll || 0)) * Math.min(1, dt * 24);
      mesh.rotation.x += c.kerbRoll;
      mesh.rotation.z += ((e.surfF?.h || 0) - (e.surfR?.h || 0)) / b.p.L;
    }
    const ud = mesh.userData;
    // DRS flap (pivots about its trailing edge: the leading edge lifts to open the slot)
    const target = b.drsOpen ? 0.46 : 0;
    if (ud.flapPivot) ud.flapPivot.rotation.z += (target - ud.flapPivot.rotation.z) * Math.min(1, dt * 14);
    // GT brake strips, harvesting blink and a separate rain lamp where fitted.
    // Both open-wheel cars warn in spray. The SF21 also flashes when harvesting.
    const spray = race.rain > .02 || race.wetness > .3;
    const warning = ud.vehicle === 'formB' ? spray : b.harvest > .2 || (ud.vehicle === 'formA' && spray);
    const bright = ud.eye ? (e.input?.brake || 0) > 0.12 : warning && blink;
    if (ud.headlamp) ud.headlamp.emissiveIntensity = 2.5 * world.headlights;
    if (race.forecast.hasNight && ud.numberBoards) for (const board of ud.numberBoards) board.emissiveIntensity = 1.25 * world.lamps;
    const runningLight = ud.rainLight ? .9 + 1.5 * world.headlights : .4 + 1.1 * world.headlights;
    ud.rearLight.material.emissiveIntensity = bright ? 5 : runningLight;
    if (ud.rainLight) ud.rainLight.material.emissiveIntensity = race.rain > 0.02 || race.wetness > 0.3 ? 9 : 0;
    // brake glow
    c.brakeHeat = clamp(c.brakeHeat + ((e.input?.brake || 0) * b.speed() * 0.02 - 0.35) * dt, 0, 1);
    // A tyre change overrides the driving pose, so set it before pitAnim.
    if (ud.rival && !e.pit && !c.pitAnim) c.poseDetail = poseWheels;
    else poseWheels(c);
    // hide own helmet in cockpit cam
    const inside = inCockpit(e);
    ud.driver.visible = !inside;
    const podDisplay = (ud.cockpit?.sf21 || ud.cockpit?.f2) && e === player && CAMS[camMode] === 'TV POD' && !lookBack;
    if (inside || podDisplay) ud.cockpit?.update(race, e, !!replay, world.night, dt);
    ud.wiper?.(dt, waterOnGlass(b.speed(), shelteredAt(mesh.position)), inside);
    if (!!e.crashed !== !!c.wrecked) { // a wreck has lost a front corner (and gets it back if a flashback undoes the crash)
      c.wrecked = !!e.crashed; const pick = (front) => { const k = ud.wheels.map((w, i) => (w.front === front ? i : -1)).filter((i) => i >= 0); return k[Math.floor(Math.random() * k.length)]; };
      c.lost = c.wrecked ? [pick(true), Math.random() < 0.4 ? pick(false) : -1] : [];
      ud.wheels.forEach((w, k) => { (w.steer || w.spin).visible = !c.lost.includes(k); });
    }
    if (c.wrecked) { mesh.rotation.x += 0.035; mesh.rotation.z -= 0.02; }
    mesh.visible = !(e.ghost > 0 && Math.floor(now / 100) % 2 === 0) && !(podium && e.pit);
    pitAnim(c);
  }
}

// Tyre change: the car goes up on its jacks, the four old wheels are pulled off and carried out,
// the new set (in its compound colour) comes in and goes on, and the car drops.
function pitAnim(c) {
  const { e, mesh } = c, p = e.pit, wheels = mesh.userData.wheels;
  if (!(p && p.stop && p.phase === 'stop' && p.stopT > 0)) {
    if (c.pitAnim) {
      for (const w of wheels) { w.steer.position.copy(w.home); w.steer.rotation.x = 0; w.steer.visible = true; }
      c.pitAnim = false; c.pitFresh = false; c.pitSnd = 0;
      const crew = pitFx.crews[e.box];
      crew.position.copy(crew.userData.home);
      crew.rotation.y = crew.userData.heading;
      crew.userData.pose(-1);
    }
    return;
  }
  if (!c.pitAnim) { c.pitAnim = true; c.oldHex = (COMPOUNDS[e.body.compound] || COMPOUNDS.M).color; }
  const f = clamp(p.stopT / p.dur, 0, 1);
  const newHex = (COMPOUNDS[p.to] || COMPOUNDS.M).color;
  const lift = jackLift(f);
  mesh.position.y += lift;
  // the sidewalls take the new compound's colour once every corner has its new wheel in hand
  if (f >= 0.47 && !c.pitFresh) { c.pitFresh = true; setCompound(mesh, newHex); } // (all four are in the crew's hands at that moment)
  wheels.forEach((w, k) => {
    if (!w.home) w.home = w.steer.position.clone();
    // the car's own wheel plays the old wheel until it is clear, then the new one from when it arrives;
    // in between, the crew's stand-in wheels are the ones on show (same positions, so nothing jumps)
    const s = wheelSwap(clamp(f - STAGGER[k], 0, 1)), sg = Math.sign(w.home.z);
    const q = s.showOld ? s.old : s.neu;
    w.steer.visible = s.showOld || s.showNew;
    w.steer.position.set(w.home.x + q.x, w.home.y + q.h - lift, w.home.z + sg * q.z);
    w.steer.rotation.set(sg * q.tilt, 0, 0);
    w.spin.rotation.z += q.roll;
  });
  // the crew moves with the wheels
  const crew = pitFx.crews[e.box];
  crew.position.set(mesh.position.x, crew.userData.home.y, mesh.position.z);
  crew.rotation.y = mesh.rotation.y;
  crew.userData.pose(f, newHex, c.oldHex);
  // wheel guns: off, then on (four guns, never quite together)
  if (e.isPlayer) { const stage = f > 0.68 ? 2 : f > 0.09 ? 1 : 0; if (stage > (c.pitSnd || 0)) { c.pitSnd = stage; for (let k = 0; k < 4; k++) setTimeout(() => { audio.crack(0.13); setTimeout(() => audio.crack(0.1), 70); }, STAGGER[k] * p.dur * 1000 + k * 12); } }
}

function emitEffects(dt) {
  const T = race.T;
  for (const c of cars) {
    const { e, mesh } = c;
    const b = e.body;
    const v = b.speed();
    const dCam = mesh.position.distanceTo(camera.position);
    const hv = e.hitFx || 0; e.hitFx = 0;
    if (dCam > 320) continue;
    // contact: sparks, and bodywork from a hard hit; a wreck goes on smoking for a while
    if (hv > 2.5) effects.impact(_v.set(2.2, 0.1, 0).applyQuaternion(mesh.quaternion).add(mesh.position), _w.set(b.vx * Math.cos(b.psi) - b.vy * Math.sin(b.psi), 0, -(b.vx * Math.sin(b.psi) + b.vy * Math.cos(b.psi))), hv, e.color, mesh.position.y + 0.01);
    if (e.crashed && !e.gone && (replay ? replay.t : race.time) - e.wreckT < 30 && Math.random() < dt * 14) effects.wreckSmoke(mesh.position); // (a replay runs on its own clock: race.time stays at the present)
    if (e.dmg > 0.15 && !e.dnf && v > 25 && Math.random() < dt * 40 * e.dmg) effects.spark(_v.set(2.6, 0.04, (Math.random() - 0.5) * 1.2).applyQuaternion(mesh.quaternion).add(mesh.position), _w.set(b.vx * Math.cos(b.psi), 0, -b.vx * Math.sin(b.psi)), mesh.position.y + 0.02); // the broken wing drags
    if (v < 3 || dCam > 220) continue;
    const vel = _w.set(b.vx * Math.cos(b.psi) - b.vy * Math.sin(b.psi), 0, -(b.vx * Math.sin(b.psi) + b.vy * Math.cos(b.psi)));
    const at = (lx, lz) => _v.set(lx, 0.05, lz).applyQuaternion(mesh.quaternion).add(mesh.position);
    if (b.lockF || b.slideF > 0.85) { for (const s of [-1, 1]) effects.tyreSmoke(at(1.98, s * 0.8), vel, b.lockF ? 1 : b.slideF * 0.6); }
    if (b.spinR || b.slideR > 0.85) { for (const s of [-1, 1]) effects.tyreSmoke(at(-1.62, s * 0.78), vel, b.spinR ? 1 : b.slideR * 0.6); }
    if ((e.surfR.drag > 0.1 || e.surfF.drag > 0.1) && v > 6 && Math.random() < 0.7) effects.dust(at(-1.62, (Math.random() - 0.5) * 1.6), vel);
    // sparks: high speed, heavy load, kerbs, crests
    // the floor touches down where the car is squashed: compressions, heavy braking at speed, kerbs
    const g1 = e.grade || 0;
    const comp = dt > 0 ? ((g1 - (c.grade0 ?? g1)) / dt) * v : 0; // vertical acceleration from the road's shape
    c.grade0 = g1;
    c.comp = (c.comp || 0) + (comp - (c.comp || 0)) * Math.min(1, dt * 10);
    const load = v > 60 ? Math.min(1.3, (v - 60) / 30) : 0;
    const kSpark = (e.surfF?.kerb >= 2 || e.surfR?.kerb >= 2) && v > 14 ? 0.95 : ((e.surfF?.kerb || 0) > 0 && (e.surfF?.bump || 0) >= 0.9 && v > 28 ? 0.42 * e.surfF.bump : 0);
    const p = load * (0.06 + (c.comp > 2.2 ? 0.9 : 0) + (b.axS < -32 ? 0.45 : 0)) + kSpark;
    if (e === player) bottoming = Math.max(bottoming * Math.exp(-dt * 9), Math.min(1, p));
    if (Math.random() < p * dt * 30) effects.spark(at(-1.0 - Math.random() * 0.8, (Math.random() - 0.5) * 0.9), vel, mesh.position.y + 0.02);
  }
  effects.update(dt);
}

// ---------------------------------------------------------------- camera
function canInspectSession() {
  return !!renderer && running && supportsBirdsEye(race, settings) && !showroom && !rewind && !replay
    && !podium && !resultsFrozen && !flight && !!$('birdsEye');
}

function canInspect() { return paused && canInspectSession(); }

function inspectTrack(pose) {
  if (flight || (!settings.preview && !canInspect())) return;
  $('flightExit').firstChild.textContent = settings.preview ? 'Back to menu ' : 'Back to pause ';
  const line = world.line.mesh.visible, guide = pitFx.guide.visible, box = pitFx.boxGuide.visible;
  world.line.mesh.visible = pitFx.guide.visible = pitFx.boxGuide.visible = false;
  $('pause').style.display = 'none';
  hud.show(false);
  keys.clear(); pressed.clear();
  flight = new BirdsEye({
    camera, canvas, hud, start: settings.preview ? 0 : player.idx, pose,
    time: period(race.dayPhase),
    weather: race.sky, mode: settings.practice ? 'practice' : race.mode, vehicle: player.vehicle, mixed: settings.mixed,
    opponents: race.entries.length - 1,
    rivals: settings.rivalCounts && settings.field?.map(e => vehicleSlug(e.vehicle)),
    exit() {
      flight.close();
      flight = null;
      keys.clear(); pressed.clear();
      if (settings.preview) return toMenu();
      // Stay paused. In particular, don't restart the clock for a pending race launch.
      world.line.mesh.visible = line;
      pitFx.guide.visible = guide; pitFx.boxGuide.visible = box;
      hud.show(true);
      layoutMirror();
      syncCars(0);
      followSun();
      $('pause').style.display = 'flex';
      redrawStatic = true;
    },
  });
  syncCars(0);
}

const camDir = new THREE.Vector3(1, 0, 0); let camDirSet = false;
const upAxis = new THREE.Vector3(0, 1, 0);
function snapCamera() {
  camDirSet = false;
  cameraLook.reset();
  if (!player || flat) return;
  const m = cars.find((c) => c.e === player).mesh;
  const fwd = _v.set(1, 0, 0).applyQuaternion(m.quaternion);
  camPos.copy(m.position).addScaledVector(fwd, -6.5).add(new THREE.Vector3(0, 2.0, 0));
  camLook.copy(m.position);
}

function updateCamera(dt) {
  if (flat) {
    camera.position.set(player.body.X, player.h ?? 0, -player.body.Y);
    camera.rotation.set(0, player.body.psi - Math.PI / 2, 0);
    return;
  }
  const pc = cars.find((c) => c.e === player);
  if (!pc) return;
  const m = pc.mesh, b = player.body;
  const v = b.speed();
  const yawQ = _q.setFromAxisAngle(upAxis, player.rPsi ?? b.psi);
  const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(yawQ);
  let fov = 60 + clamp(v / 90, 0, 1) * 9;
  const T = race.T;
  if (podium && !replay) { podium.camera(camera, podiumT); return; }

  // Keep the orbit and chase rigs above the road, even during a glance
  // across the banking or when the car spins through ninety degrees.
  let roadUp = upAxis;
  if (pc.tilt) {
    camRig.rotation.set(pc.tilt.camber, player.rPsi ?? b.psi, Math.atan(pc.tilt.grade), 'YZX');
    roadUp = _w.copy(upAxis).applyQuaternion(camRig.quaternion);
  }

  if (showroom) {
    const a = showroom.ang * Math.PI / 180 + b.psi;
    camera.position.set(m.position.x + Math.cos(a) * showroom.r, m.position.y + showroom.h, m.position.z - Math.sin(a) * showroom.r);
    camera.lookAt(m.position.x, m.position.y + (showroom.ty ?? 0.45), m.position.z);
    camera.fov = showroom.fov ?? 38; camera.updateProjectionMatrix();
    return;
  }
  if (introT > 0) {
    // grid flyby: orbit around the player's car, on the arc with the best view from this grid slot
    const yaw = player.rPsi ?? b.psi;
    flyby ??= planFlyby(T, player, m.position, yaw, cars.filter(c => c !== pc && c.mesh.visible).map(c => c.mesh.position),
      _sunDir.copy(world.sun.position).sub(world.sun.target.position).normalize());
    flybyCamera(T, player, m.position, yaw, flyby, introT, camera);
    camera.fov = 50; camera.updateProjectionMatrix();
    snapCamera();
    return;
  }
  // pit stop: watch the tyre change from the pit lane, front three-quarter
  {
    const p = player.pit;
    if (p?.assisted && p.stop && (p.phase === 'stop' || (!p.serviced && p.box - p.r < 16) || (p.serviced && p.r - p.box < 5))) {
      const yaw = player.rPsi ?? b.psi;
      if (!pitCam) { pitCam = true; pitView.begin(m.position, yaw, -(T.pit.boxSide ?? T.pit.side), camera.position); camLook.copy(m.position); }
      pitView.place(m.position, yaw, dt, camPos);
      camLook.lerp(m.position.clone().add(new THREE.Vector3(0, 0.55, 0)), 1 - Math.exp(-dt * 10));
      camera.position.copy(camPos); camera.up.set(0, 1, 0); camera.lookAt(camLook);
      camera.near = 0.3; camera.fov += (48 - camera.fov) * Math.min(1, dt * 4); camera.updateProjectionMatrix();
      return;
    }
    if (pitCam) { pitCam = false; snapCamera(); }
  }
  const mode = lookBack ? 'back' : CAMS[camMode];
  let lookYaw = 0;
  if (replay || rewind || mode === 'back' || mode === 'TRACKSIDE') cameraLook.reset();
  else lookYaw = cameraLook.update(dt, T, player, lookSide, cfg.get('apexLook'));
  let wantNear = 0.5;
  camera.up.set(0, 1, 0);
  if (mode === 'CHASE' || mode === 'FAR CHASE' || mode === 'back') {
    const far = mode === 'FAR CHASE';
    fov = view.fov(far ? 'FAR CHASE' : 'CHASE') + clamp(v / 90, 0, 1) * 9;
    // chase sits low and tight on the rear wing; far chase stands well back and above
    // The distance behind the car is set outright, growing with speed. (It used to come from the camera
    // lagging a smoothed position: that lag depends on the frame time, so every uneven frame threw the
    // car forward or back on screen.) Only the direction the camera trails in is smoothed.
    const dist = (far ? 8.5 : 4.7) + v * (far ? 0.06 : 0.032);
    // high enough to see the road and the racing line over the car, not just its rear wing
    const hgt = far ? 2.9 : 1.85;
    // blend heading toward velocity direction (shows slides)
    const velDir = new THREE.Vector3(b.vx * Math.cos(b.psi) - b.vy * Math.sin(b.psi), 0, -(b.vx * Math.sin(b.psi) + b.vy * Math.cos(b.psi)));
    const dir = v > 5 ? fwd.clone().lerp(velDir.normalize(), 0.35).normalize() : fwd.clone();
    const sign = mode === 'back' ? -1 : 1;
    if (!camDirSet) { camDir.copy(dir); camDirSet = true; }
    camDir.lerp(dir, 1 - Math.exp(-dt * (mode === 'back' ? 30 : far ? 5 : 8))).normalize();
    // Orbit the car without feeding the glance back into the chase damper.
    const facing = dir.copy(camDir).applyAxisAngle(upAxis, lookYaw);
    if (pc.tilt) {
      facing.y = -facing.dot(roadUp) / roadUp.y;
      facing.normalize();
      camera.up.lerp(roadUp, .42).normalize();
    }
    camPos.copy(m.position).addScaledVector(facing, -dist * sign).addScaledVector(roadUp, hgt);
    if (pc.tilt && !player.pit && !player.replayPit) {
      // A sideways look can move the camera past the hinge onto the flat
      // apron, or put it behind the catch fence on the high side.
      const p = project(T, camPos.x, -camPos.z, player.idx);
      const d = clamp(p.d, 1.2 - p.wallR, p.wallL - 1.2);
      camPos.x += p.nx * (d - p.d);
      camPos.z -= p.ny * (d - p.d);
      camPos.y = Math.max(camPos.y, T.h[p.i] + T.bankHeight(p.i, d) + .85 * hgt);
    }
    // look down the road ahead of the car, low, so the track surface fills the lower half of the view
    camLook.copy(m.position).addScaledVector(facing, (far ? 10 : 9) * sign).addScaledVector(roadUp, far ? 0.6 : 0.45);
    camera.position.copy(camPos);
    if (T.id === 'monaco') keepStreetView(T, player, camera.position);
    camera.lookAt(camLook);
  } else if (mode === 'TV POD' || mode === 'COCKPIT') {
    // rigidly mounted on the car: TV pod sits on top of the airbox, cockpit is the driver's eye
    const pod = mode === 'TV POD';
    // Mounted on the chassis: follows heading, road gradient and subtle track banking. The view never
    // swings with the steering input, and pedal-induced dive / roll is left to the bodywork you see.
    if (pc.tilt) {
      camGrade = pc.tilt.grade; camCamber = pc.tilt.camber;
    } else {
      camGrade += ((player.grade || 0) - camGrade) * Math.min(1, dt * 6);
      camCamber += ((player.camber || 0) - camCamber) * Math.min(1, dt * 6);
    }
    camRig.position.copy(m.position);
    camRig.rotation.order = 'YZX';
    camRig.rotation.set(camCamber, player.rPsi ?? b.psi, Math.atan(camGrade));
    camRig.updateMatrix();
    const { eye, roofHeight, pod: podAt } = m.userData;
    // closed cars carry the camera on the front of the roof; open-wheel cars on the airbox
    const local = pod ? (podAt ? new THREE.Vector3(...podAt) : new THREE.Vector3(-0.38, roofHeight ? roofHeight + 0.23 : 1.17, 0))
      : new THREE.Vector3(...(eye || m.userData.driverEye || [0.34, 0.80, 0]));
    const instruments = !pod && m.userData.cockpit;
    const amg = instruments && m.userData.vehicle === 'mercedes';
    const oreca = instruments?.oreca;
    let orecaAim;
    if (oreca) {
      const pitch = seatMotion(local, b);
      orecaAim = local.y + (20 - local.x) * Math.tan(pitch * Math.PI / 180);
    } else if (instruments) {
      // A few mm of harness travel under load. Keep the view down the
      // road even when crossing up the steering to catch a slide.
      local.x -= clamp(b.axS * .00055, -.012, .006);
      local.z += clamp(b.ayS * .00065, -.014, .014);
      if (instruments.f2) local.y += clamp(b.axS * .00016, -.005, .002);
      if (instruments.sf21) local.y += .007 + clamp(b.axS * .00018, -.004, .002);
    }
    const customSeat = instruments?.fov != null;
    // Harness compression and helmet dip follow filtered chassis loads.
    // Keep the horizon stable over kerbs and limit travel under braking.
    const dive = customSeat ? clamp(-b.axS / 17, -.5, 1) : 0;
    local.y -= .005 * dive;
    const lateral = local.z - (instruments?.evo ? clamp(b.ayS * .015, -.28, .28) : 0);
    wantNear = pod ? (podAt ? 0.12 : 0.5) : 0.12; // the pod's own housing / airbox is clipped out of view
    camera.position.copy(local).applyMatrix4(camRig.matrix);
    // Use filtered chassis loads for small head movements inside the harness.
    const roll = camCamber * (pc.tilt ? .92 : .55) + (amg ? clamp(b.ayS * .00043, -.013, .013) : 0);
    const targetY = instruments?.f2 ? local.y + (20 - local.x) * Math.tan(instruments.pitch * Math.PI/180 + clamp(b.axS * .00024, -.009, .004))
      : amg ? eye[1] + (20 - eye[0]) * Math.tan(instruments.pitch * Math.PI/180 + clamp(b.axS * .00039, -.008, .005))
      : oreca ? orecaAim : customSeat ? eye[1] + (20-eye[0])*Math.tan(instruments.pitch*Math.PI/180) - .13*dive
      : pod ? -.75 : instruments?.sf21 ? -2.63 : instruments ? -1.16 : .32;
    camera.up.set(0, Math.cos(roll), Math.sin(roll)).applyQuaternion(yawQ);
    // Pivot at the eye around the car's up axis, preserving pitch and bank.
    camLook.set(20, targetY, lateral).sub(local).applyAxisAngle(upAxis, lookYaw).add(local);
    camera.lookAt(camLook.applyMatrix4(camRig.matrix));
    fov = instruments?.sf21 ? sf21Fov(view.fov(mode),camera.aspect) : view.fov(mode);
    if (customSeat) fov = instruments.fov(camera.aspect, fov);
    if (oreca) fov = seatFov(fov, camera.aspect);
    if (instruments?.f2) {
      camera.rotateZ(clamp(b.ayS * .00036, -.014, .014));
      fov = Math.min(112, fov + instruments.fovOffset(camera.aspect) + 2 * clamp(v / 90, 0, 1));
    } else fov += clamp(v / 90, 0, 1) * (pod ? 7 : oreca || instruments?.evo ? 2 : customSeat || amg ? 3 : instruments?.sf21 ? 2.5 : 6);
    // Cut directly to the fitted lens after the grid flyby or a pit stop.
    // Interpolating from the broadcast lens temporarily crops both monitors.
    if ((instruments?.cadillac || instruments?.vantage || instruments?.evo) && Math.abs(camera.fov - fov) > 5) camera.fov = fov;
  } else if (mode === 'TRACKSIDE') {
    let best = streetCamera ? streetCamera(player) : tvSpots[0], bd = 1e9;
    for (const s of tvSpots) {
      let di = player.idx - s.i;
      if (di < -T.N / 2) di += T.N; if (di > T.N / 2) di -= T.N;
      const score = Math.abs(di + 25);
      if (score < bd) { bd = score; best = s; }
    }
    const inLane = pitRoadCamera?.(player), close = streetCamera || inLane;
    if (inLane) best = inLane;
    if (best !== tvSpot) { tvSpot = best; lastCamDist = null; } // (a cut to the next camera is not the car moving: no Doppler jump)
    camera.position.copy(best.p);
    // From a pole inside the fence even a few metres of tracking lag
    // can put the whole car out of frame at the closest pass.
    camLook.lerp(m.position.clone().add(new THREE.Vector3(0, 0.6, 0)), close ? 1 : 1 - Math.exp(-dt * 12));
    camera.lookAt(camLook);
    const dist = best.p.distanceTo(m.position);
    fov = clamp(2 * Math.atan(14 / dist) * 57.3, 6, close ? 72 : 55);
    if (close) camera.fov = fov;
  }
  // vibration: kerbs, anti-cut sausage jolts and impacts (smooth, decaying), plus a whisper at very high speed
  const maxKBump = Math.max((player.surfF?.kerb ? player.surfF.bump : 0), (player.surfR?.kerb ? player.surfR.bump : 0));
  const kerb = maxKBump > 0 && v > 6 ? Math.min(1.25, maxKBump * 0.52) : 0;
  shake = Math.max(shake * Math.exp(-dt * 7), kerb);
  const onboard = mode === 'TV POD' || mode === 'COCKPIT';
  const amp = shake * 0.012 + (onboard ? clamp((v - 70) / 30, 0, 1) * 0.0015 : 0);
  if (mode !== 'TRACKSIDE' && amp > 0.0005) {
    const tt = performance.now() * 0.001;
    camera.position.y += Math.sin(tt * 61) * amp;
    camera.position.x += Math.sin(tt * 47 + 1.3) * amp * 0.4;
  }
  camera.near = wantNear;
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
  camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- audio mix
let lastCamDist = null, tvSpot = null;
const rivalSlot = [null, null, null];
function updateAudio(dt) {
  if (!audio.ctx || paused || (player.dsq && !replay)) return;
  const b = player.body;
  // where the sound is heard from follows the camera; from trackside the car is at a distance and moving past
  const camName = flat ? 'CHASE' : CAMS[camMode], pMesh = cars.find((c) => c.e === player)?.mesh;
  audio.camera = camName;
  let pDist, pPitch = 1, pPan = 0;
  if (camName === 'TRACKSIDE' && pMesh) {
    pDist = pMesh.position.distanceTo(camera.position);
    if (lastCamDist != null) pPitch = clamp(343 / (343 + (pDist - lastCamDist) / Math.max(dt, 1e-3)), 0.75, 1.35); // (closing speed from the real frame time, not an assumed 60 Hz)
    pPan = pMesh.position.clone().sub(camera.position).normalize().dot(new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion));
  }
  lastCamDist = pDist ?? null;
  audio.setEngine(audio.player, b.rpm, player.input?.throttle ?? 0, camMode <= 1 ? 0.85 : 0.7, pPan, pPitch, player.vehicle,
    { gear: b.gear, speed: b.speed(), brake: player.input?.brake ?? 0, drs: !!b.drsOpen, hybrid: b.p.ersP > 0, dist: pDist });
  if (b.gear !== lastGear) {
    if (b.gear > lastGear && lastGear >= 1) audio.upshift(0.2);
    else if (b.gear < lastGear && b.gear >= 1) audio.downshift(0.3);
    lastGear = b.gear;
  }
  audio.setTurbo(b.rpm, player.input?.throttle ?? 0, dt);
  // the two ends of the car sound different: the rear squeals, the front scrubs
  const rolling = b.speed() > 6;
  audio.setSqueal(rolling && player.surfR.drag === 0 ? Math.max(b.spinR ? 0.8 : 0, b.slideR * 0.9) : 0);
  audio.setScrub(rolling && player.surfF.drag === 0 ? Math.max(b.lockF ? 1 : 0, b.slideF * 0.9) : 0);
  audio.setSurface(race, player, pDist, pPan);
  audio.setScrape(bottoming > 0.3 ? bottoming : 0);
  if (bottoming > 0.6) shake = Math.max(shake, 0.35);
  audio.setWind(b.speed());
  audio.setRain(!shelteredAt(camera.position) && race.rain > 0.02 ? race.rain * (0.6 + Math.min(0.4, b.speed() / 200)) : 0);
  if (player.impact > 2.5) { audio.thump(player.impact / 14); shake = Math.max(2, Math.min(7, player.impact * 0.4)); if (player.impact > 7) audio.crash(Math.min(1, player.impact / 20)); }
  player.impact = 0;
  for (const c of cars) if (!c.e.isPlayer) c.e.impact = 0;
  // nearest rivals
  // each rival keeps the engine slot it was given for as long as it stays among the nearest: slots are
  // not reshuffled every time two of them swap places (a slot that changes car has to rebuild its voice)
  const near = [null, null, null];
  const ranked = cars.filter((c) => !c.e.isPlayer && !c.e.dsq && !c.e.dnf).map((c) => ({ c, d: c.mesh.position.distanceTo(camera.position) })).sort((a, b2) => a.d - b2.d);
  const nearest = ranked.slice(0, 3); // (one sort of the field a frame: this list used to be filtered, measured and sorted a second time)
  // (a car keeps its slot until it has dropped to sixth nearest or is well out of earshot: two cars trading fourth place do not trade engines)
  for (let k = 0; k < 3; k++) { const i = ranked.findIndex((n) => n.c === rivalSlot[k]); if (i >= 0 && i < 5 && ranked[i].d < 160) { near[k] = ranked[i]; const j = nearest.findIndex((n) => n.c === rivalSlot[k]); if (j >= 0) nearest.splice(j, 1); } }
  for (let k = 0; k < 3; k++) { if (!near[k]) { while (nearest.length && near.some((n) => n && n.c === nearest[0].c)) nearest.shift(); if (nearest.length) near[k] = nearest.shift(); } rivalSlot[k] = near[k]?.c || null; }
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  audio.rivals.forEach((eng, k) => {
    const n = near[k];
    if (!n) { audio.setEngine(eng, 4000, 0, 0); return; }
    const rel = n.c.mesh.position.clone().sub(camera.position);
    const pan = rel.clone().normalize().dot(right);
    const ob = n.c.e.body;
    const ov = new THREE.Vector3(ob.vx * Math.cos(ob.psi), 0, -ob.vx * Math.sin(ob.psi));
    const pv = new THREE.Vector3(b.vx * Math.cos(b.psi), 0, -b.vx * Math.sin(b.psi));
    const radial = rel.clone().normalize().dot(ov.clone().sub(pv));
    const doppler = clamp(1 - radial / 343, 0.8, 1.25);
    const g = 1 / Math.pow(1 + n.d / 12, 1.3);
    audio.setEngine(eng, ob.rpm, n.c.e.input?.throttle ?? 0.5, g * 1.4, pan, doppler, n.c.e.vehicle, { gear: ob.gear, speed: ob.speed(), brake: n.c.e.input?.brake ?? 0, hybrid: ob.p.ersP > 0 });
  });
}

// ---------------------------------------------------------------- main loop
let last = performance.now();
const HANDS_OFF = { throttle: 0, brake: 0, steer: 0, drs: false, ers: false, shiftUp: false, shiftDown: false };
let resultsLive = false, resultsT = 0, resultsOpen = false, siteMuted = false, inAd = false, celebrated = false;
const syncSiteMute = () => { const m = siteMuted || inAd; audio.setSiteMuted(m); music.setMuted(m); };
function makeOnlineTrial(s) {
  if (!race?.isTimeTrial || s?.practice || !prefs.get('postLaps', true) || s?.preview || s?.net || AUTO.has('at') || AUTO.has('bench') || AUTO.has('autopilot')) return null;
  const session = race;
  return new OnlineTrial(race, publicDriver(), message => {
    if (running && race === session) hud.toast(message);
  });
}
let recorder = null, snaps = [], snapT = 0, rewind = null, replay = null, holdT = 0;

// The AMG centre glass is in view at the default FOV. An explicit toggle
// can still bring back the virtual strip without changing saved settings.
function usesCenterGlass() {
  const dash = $('hud').classList;
  return dash.contains('fittedGT') || dash.contains('fullDash') || dash.contains('cadillacDash') || (dash.contains('amgDash') && camera.fov >= 62);
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  nextFrame();
  window.__fps = (window.__fps || 60) * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
  if (tutorial.isOpen) { tutorial.keys(pressed); pressed.clear(); }
  if (!running || inAd) { pressed.clear(); padFlash = false; return; }
  // tells the hosting site when the player is actually driving (online the race carries on behind the pause menu)
  platform.gameplay(!flight && !replay && !podium && !resultsOpen && !waitingForPedal() && (!paused || !!settings?.net));
  if (flight) {
    if (pressed.has('Escape')) { flight.exit(); return; }
    flight.update(dt, keys, pressed);
    world.weather?.update(dt, camera);
    followSun();
    updatePost(now);
    composer.render();
    pressed.clear();
    return;
  }
  const hit = (id) => bindings.hit(id, pressed);
  lookBack = false;
  lookSide = 0;
  if (replay) replayFrame(dt);
  else {
    if (pressed.has('Escape')) togglePause();
    if (hit('camera')) cycleCamera();
    if (hit('line')) { lineOn = !lineOn; hud.toast(`RACING LINE ${lineOn ? 'ON' : 'OFF'}`); }
    if (hit('help')) { togglePause(true); tutorial.open(); }
    if (hit('mute')) { audio.setMaster(audio.volume > 0 ? 0 : 0.7); hud.toast(audio.volume > 0 ? 'SOUND ON' : 'MUTED'); }
    if (renderer && hit('mirror')) {
      const fitted = usesCenterGlass();
      if (fitted) extraMirror = !extraMirror;
      else mirrorOn = !mirrorOn;
      hud.toast(`MIRROR ${(fitted ? extraMirror : mirrorOn) ? 'ON' : 'OFF'}`);
    }
    if (hit('map')) { view.map = { full: 'follow', follow: 'off', off: 'full' }[view.map]; hud.mapMode = view.map; hud.towerStyle = cfg.get('tower'); hud.toast(`TRACK MAP: ${{ full: 'WHOLE CIRCUIT', follow: 'FOLLOW', off: 'OFF' }[view.map]}`); }
    if (renderer && (hit('fovUp') || hit('fovDown')) && CAMS[camMode] !== 'TRACKSIDE') { const v = view.setFov(CAMS[camMode], view.fov(CAMS[camMode]) + (hit('fovUp') ? 2 : -2)); hud.toast(`${camLabel(CAMS[camMode])} FIELD OF VIEW ${v}°`); }
    if (!paused && !tutorial.isOpen && !options.isOpen && (!resultsFrozen || settings.net)) {
      if (rewind) rewindFrame(dt);
      else liveFrame(dt, hit);
    } else if (settings?.net) liveFrame(dt, hit, true); // online: a menu is open, the race goes on (hands off the controls)
  }
  if ((paused || resultsFrozen) && !settings.net && !replay) {
    if (!redrawStatic) { pressed.clear(); padFlash = false; return; }
    redrawStatic = false;
  } else redrawStatic = true;
  if (flat) {
    overhead.draw(flat, race, player, {
      wideView, lookBack, lookSide, ghost: replay ? null : trialGhost,
      line: lineOn && !replay && !player.pit && !guidePit && race.pitEntryDistance(player) == null,
      guidePit: !replay && guidePit,
    });
  } else render3D(now, dt);
  if (fifthLightShownAt == null && race.state === 'lights' && race.lightsOn === 5) fifthLightShownAt = performance.now();
  if (greenShownAt == null && race.mode === 'race' && race.racing && race.player.launchPending) greenShownAt = performance.now();
  pressed.clear(); padFlash = false;
}

function render3D(now, dt) {
  // rear-view image: the strip at the top of the screen and the player's mirrors
  const driving = !podium && !replay && !showroom && introT <= 0 && !pitCam && !race.quali?.done;
  // Keep the HUD readout when the fitted instruments are cropped or too small.
  const onDash = driving && !!playerRig?.cockpit && inCockpit(race.player) && camera.fov >= 54 && camera.fov <= (playerRig.cockpit.cadillac ? 91 : 86);
  $('hud').classList.toggle('onDash', onDash);
  const amgDash = driving && inCockpit(race.player) && playerRig?.vehicle === 'mercedes';
  $('hud').classList.toggle('amgDash', amgDash);
  const sf21Dash = onDash && !!playerRig.cockpit.sf21;
  $('hud').classList.toggle('sf21Dash', sf21Dash);
  const f2View = driving && !!playerRig?.cockpit?.f2 && inCockpit(race.player);
  $('hud').classList.toggle('f2View', f2View);
  const cadillacDash = onDash && !!playerRig.cockpit.cadillac;
  $('hud').classList.toggle('cadillacDash', cadillacDash);
  const orecaDash = driving && !!playerRig?.cockpit?.oreca && inCockpit(race.player);
  $('hud').classList.toggle('orecaCabin', orecaDash);
  // Keep a backup when the wheel-mounted display is too far from upright.
  const turn = Math.abs(playerRig?.steeringWheel?.rotation.x ?? 0);
  $('hud').classList.toggle('wheelOnly', (sf21Dash && innerHeight >= 600 &&
    camera.aspect >= 1.3 && camera.fov >= 60 && camera.fov <= 84 && turn < 1)
    || (onDash && f2View && innerHeight >= 640 && camera.fov <= 76 && turn < .72)
    || (cadillacDash && innerHeight >= 600 && camera.aspect >= 1.3 && camera.fov >= 60 && turn < 1)
    || (onDash && orecaDash && innerHeight >= 540 && camera.fov >= 62 && turn < .65));
  const fittedGT = onDash && (playerRig.vehicle === 'volante' || !!playerRig.cockpit.evo);
  const evo = fittedGT && playerRig.cockpit.evo;
  $('hud').classList.toggle('fittedGT', fittedGT);
  $('hud').classList.toggle('evoView', !!evo);
  // A crossed-up glove can mask one side of the panel. Restore the small
  // readout for tight turns, narrow windows and custom camera extremes.
  const clear = $('hud').classList.contains('clearDash');
  const turnLimit = evo ? (clear ? .52 : .42) : (clear ? .32 : .23);
  const clearAmg = amgDash && onDash && innerHeight >= 600 && camera.fov <= 76;
  $('hud').classList.toggle('clearDash', clearAmg || fittedGT && camera.aspect >= 1.32 &&
    camera.fov >= 62 && innerHeight >= 540 && turn < turnLimit);
  // Use the saved FOV for this decision. Speed-dependent widening must
  // not toggle the HUD on a straight, particularly on narrower displays.
  const fullDash = onDash && playerRig.cockpit.vantage && innerHeight >= 600 && camera.aspect >= 1.3
    && view.fov('COCKPIT') >= 62 && view.fov('COCKPIT') <= 76;
  $('hud').classList.toggle('fullDash', !!fullDash);
  const showMirror = driving && (usesCenterGlass() ? extraMirror : mirrorOn) && mirrorRect && race.entries.length > 1 && !lookBack && CAMS[camMode] !== 'TRACKSIDE';
  $('mirror').style.visibility = showMirror ? 'visible' : 'hidden';
  const inSeat = (driving || replay) && inCockpit(race.player);
  const wings = mirror.wings && (inSeat || (!mirror.hasCenter && !playerRig.cockpit?.cadillac && (driving || replay) && CAMS[camMode] === 'TV POD' && !lookBack));
  if (!showMirror && !inSeat && !wings) mirror.reset();
  else if (!paused) {
    // AUTO may change tiers during the main pass. Resize just before the
    // next mirror refresh, never between drawing a view and sampling it.
    if (mirror.preset !== quality.mirrors) mirror.configure(quality.mirrors);
    const pm = cars.find((c) => c.e === race.player).mesh;
    for (const g of sideGlass) g.mesh.visible = false;
    try {
      mirror.update(scene, pm, race.player.rPsi ?? race.player.body.psi, camGrade,
        prepareMirror, showMirror || !wings, wings, !!race.T.bankHeight);
    } finally {
      for (const g of sideGlass) g.mesh.visible = true;
    }
  }
  updateProbe(dt, mirror.canProbe);
  updatePost(now);
  composer.render();
  if (showMirror) mirror.draw(mirrorRect.x, mirrorRect.y, mirrorRect.w, mirrorRect.h, innerWidth, innerHeight);
}

// Let the driver read the controls before practice or a rolling handover.
function waitingForPedal() {
  return (settings.moment || (settings.practice && race.isTimeTrial)) && race.time === 0 && !player.autopilot;
}

// one frame of normal play
function liveFrame(dt, hit, handsOff = false) {
  const mp = !!settings.net;
  const inp = handsOff ? HANDS_OFF : readInput(dt, player.body.speed());
  const waiting = waitingForPedal() && inp.rawThrottle < .1 && inp.rawBrake < .1;
  if (race.isTimeTrial && hit('pit')) race.requestPit(player);
  if (!handsOff && race.mode === 'race' && hit('tower')) hud.toggleTower();
  if (!waiting && !handsOff && hit('reset') && race.racing && !player.launchPending && player.finishedAt == null && !player.pit && !player.autopilot) { race.recover(player); hud.toast('RESET TO TRACK'); }
  if (!handsOff && (hit('flashback') || padFlash)) { if (mp) hud.toast('NO FLASHBACK IN AN ONLINE RACE'); else startRewind(); }
  if (introT > 0) {
    introT -= dt;
    if (introT <= 0 && race.state === 'grid' && !mp) race.start(); // (online the host starts the lights for everyone)
  }
  if (holdT > 0) holdT -= dt; // a beat to get your hands back on the wheel after a flashback
  else if (!waiting) {
    race.update(dt, inp);
    if (podium && !mp) { for (let k = 0; k < 3; k++) race.update(dt, inp); } // the rest of the field finishes while the ceremony runs
    if (mp) net.frame(dt); // send this machine's cars to the room
    // flashback buffer (last ~16 s) and the replay recording
    const live = race.racing && !podium && player.finishedAt == null && !race.quali?.done && !mp;
    if (live) { snapT += dt; if (snapT >= 0.2) { snapT = 0; snaps.push(takeSnapshot(race)); if (snaps.length > 82) snaps.shift(); } }
    if (!podium && !race.quali?.done && race.state !== 'grid') recorder.sample(race, dt);
  }
  if (podium) { podiumT += dt; podium.update(dt); }
  qualiUpdate();
  sessionFx(dt);
  if (race.state === 'lights') {
    if (race.lightsOn > lightsOn) audio.beep(660, 0.15, 0.2);
    lightsOn = race.lightsOn;
  }
  world?.setLights(race.lightsOn, race.state !== 'lights');
  if (race.state === 'racing' && lightsOn) { lightsOn = 0; audio.beep(1320, 0.3, 0.25); }
  syncCars(dt); flagFx?.update(race, performance.now() / 1000); scCar?.update(race, dt, performance.now() / 1000);
  if (renderer) {
    drawMfd();
    const pitGuide = pitFx.guide.visible && player.pitReq;
    world.line.mesh.visible = lineOn && !player.pit && !podium && !pitGuide && race.pitEntryDistance(player) == null;
    if (world.line.mesh.visible) world.line.update(player.idx, player.body.speed());
    emitEffects(dt);
    world.weather?.update(dt, camera, cars); // rain + spray
  }
  updateCamera(dt);
  if (!waiting && !podium && !race.quali?.done) updateAudio(dt);
  followSun();
  hud.boost = boosting;
  hud.update(race, player, dt);
  radio.voice = cfg.get('radio') !== 'off';
  radio.update(race, player, dt, !waiting && !handsOff && !replay && !rewind && !paused && !podium, inp.engineer);
  timeTrial();
  if (player.finishedAt == null) resultsShown = 0; // (a flashback out of a crash)
  if (race.mode === 'race' && player.finishedAt != null && !podium) {
    resultsShown += dt;
    if (settings.moment) {
      const result = momentResult(race);
      if (result && resultsShown > (player.dnf ? 5 : 1)) {
        resultsFrozen = true;
        audio.silence();
        hud.show(false);
        showResults(result);
      }
    } else if (player.dsq || player.dnf) {
      // (a crash: a few seconds to take it in, or to use a flashback)
      if (!resultsFrozen && (player.dsq || resultsShown > 5)) { resultsFrozen = true; audio.silence(); hud.show(false); showResults(); }
    } else {
      const top = race.order.filter((e) => !e.dsq && !e.dnf).slice(0, 3);
      if (!resultsFrozen && resultsShown > 2.5 && (top.every((e) => e.finishedAt != null) || resultsShown > 14)) startPodium(top);
    }
  }
  if (mp) nameTags();
  // online: the classification on screen fills in as the others come home
  if (mp && resultsLive && $('results').style.display !== 'none') { resultsT += dt; if (resultsT > 1) { resultsT = 0; showResults(); } }
}

function followSun() {
  if (flat) return;
  if (flight) {
    // Keep the shadow maps on the ground under the view, even high above the road.
    camera.getWorldDirection(_v).multiplyScalar(25).add(camera.position);
    _v.y = race.T.h[flight.index];
  } else {
    const pm = cars.find((c) => c.e === player).mesh.position, pb = player.body;
    _v.set(pm.x + Math.cos(pb.psi) * 30, pm.y, pm.z - Math.sin(pb.psi) * 30);
  }
  world.followSun(_v);
  world.updateFloodlights?.(flight ? flight.index * race.T.ds : player.s, world.lamps);
  world.root.userData.updatePylon?.(race);
  sunShadows?.update(frameNo++);
  headlights?.update(camera, cars.find((c) => c.e === player).mesh, world.headlights);
}

// reflection probe: re-captured from just above the player's car, one cube face per frame, with every car hidden
const probeHide = [];
function updateProbe(dt, mayDraw) {
  if (!probe.enabled || paused) return;
  probeHide.length = 0;
  for (const c of cars) probeHide.push(c.mesh);
  probeHide.push(trialGhost, effects.smoke.points, effects.sparks.points, effects.sprayPool.points, effects.trails);
  const pm = cars.find((c) => c.e === player).mesh.position;
  probe.update(dt, _v.set(pm.x, pm.y + 1.1, pm.z), probeHide, mayDraw);
}

// ---------------------------------------------------------------- flashback
// Rewind about ten seconds: the buffered snapshots are played backwards quickly, then the race
// carries on from there as if the last ten seconds had not happened.
function startRewind() {
  if (rewind || podium || !race.racing || (player.finishedAt != null && !player.dnf) || resultsFrozen || race.quali?.done) return;
  if (race.quali) { hud.toast('NO FLASHBACK IN QUALIFYING', 'warn'); return; } // one lap means one lap
  if (snaps.length < 8) { hud.toast('FLASHBACK: NOTHING TO REWIND YET', 'warn'); return; }
  let to = 0;
  for (let i = snaps.length - 1; i >= 0; i--) if (snaps[i].t <= race.time - 10) { to = i; break; }
  rewind = { i: snaps.length - 1, to, acc: 0 };
  radio.stop();
  audio.silence(); audio.blowOff?.(0.9);
  effects?.clear();
  $('rewind').style.display = 'flex';
}

function rewindFrame(dt) {
  rewind.acc += (dt * 12) / 0.2; // snapshots are 0.2 s apart: run back at about 12x
  while (rewind.acc >= 1 && rewind.i > rewind.to) { rewind.acc -= 1; rewind.i--; }
  restoreSnapshot(race, snaps[rewind.i]);
  syncCars(dt); flagFx?.update(race, performance.now() / 1000); scCar?.update(race, dt, performance.now() / 1000);
  updateCamera(dt);
  followSun();
  if (rewind.i > rewind.to) return;
  // arrived: drop the future and hand the car back
  snaps.length = rewind.to + 1;
  recorder.truncate(race.time);
  rewind = null; holdT = 0.7; snapT = 0;
  $('rewind').style.display = 'none';
  inputFilter.wheel = 0; inputFilter.throttle = inputFilter.brake = 0;
  hud.lastEvt = race.events.length; radio.reset(race);
  lastGear = player.body.gear; drsWas = ''; lineGrip = -1;
  for (const c of cars) setCompound(c.mesh, (COMPOUNDS[c.e.body.compound] || COMPOUNDS.M).color);
  onlineTrial?.cancel();
  trialRec = []; trialRec.lapStart = player.lapStart; trialRec.partial = true; // this lap's ghost recording is no longer complete
  if (CAMS[camMode] === 'CHASE' || CAMS[camMode] === 'FAR CHASE') snapCamera();
  hud.toast('FLASHBACK', 'go');
}

// ---------------------------------------------------------------- replay
// The session so far, played back from the recording with free choice of camera and car.
const fmtClock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function startReplay(from) {
  if (!recorder || recorder.count < 60 || replay) return;
  // (what the replay hides is put back as it was by endReplay: the session is paused behind it, nothing else would)
  replay = { t: recorder.start, speed: 1, playing: true, focus: race.player.id, save: takeSnapshot(race), cam: camMode, from, hud: $('hud').style.display, paused,
    pod: $('podium').style.display, line: world?.line.mesh.visible, guide: pitFx?.guide.visible, box: pitFx?.boxGuide.visible, crews: pitFx?.crews.map((g) => g.visible), sc: scCar?.mesh.visible,
    surf: race.entries.map((e) => [e.surfF, e.surfR]) };
  paused = false;
  camMode = CAMS.indexOf('TRACKSIDE');
  $('pause').style.display = 'none'; $('results').style.display = 'none'; $('podium').style.display = 'none';
  hud.show(false);
  for (const c of cars) { c.parkedWas = c.parked; c.parked = null; c.shown = null; }
  if (podium) podium.group.visible = false;
  if (world) {
    for (const g of pitFx.crews) g.visible = false;
    pitFx.guide.visible = pitFx.boxGuide.visible = false;
    world.line.mesh.visible = false;
  }
  $('replaybar').style.display = 'flex';
  audio.silence();
  // smoke, dust and noises of the present do not belong to the recording
  effects?.clear(); bottoming = 0; shake = 0; lastCamDist = null;
  for (const e of race.entries) e.impact = e.hitFx = 0;
}

function endReplay() {
  const r = replay;
  replay = null;
  restoreSnapshot(race, r.save);
  player = race.player;
  camMode = r.cam;
  for (const c of cars) { c.parked = c.parkedWas; setCompound(c.mesh, (COMPOUNDS[c.e.body.compound] || COMPOUNDS.M).color); }
  race.entries.forEach((e, k) => { [e.surfF, e.surfR] = r.surf[k]; }); // (surfaces are not part of a snapshot)
  if (podium) podium.group.visible = true;
  if (world) {
    world.line.mesh.visible = r.line; pitFx.guide.visible = r.guide; pitFx.boxGuide.visible = r.box;
    pitFx.crews.forEach((g, k) => { g.visible = r.crews[k]; });
  }
  if (scCar) scCar.mesh.visible = r.sc;
  $('replaybar').style.display = 'none';
  $('hud').style.display = r.hud;
  $('podium').style.display = r.pod;
  audio.silence(); effects?.clear(); bottoming = 0; shake = 0; lastCamDist = null;
  lastGear = player.body.gear;
  syncCars(0); snapCamera();
  updateCamera(1); followSun(); // (the paused picture behind the menu is the player's own view again, not the replay's last camera)
  if (r.from === 'results') $('results').style.display = 'block';
  else { paused = true; $('pause').style.display = 'flex'; }
}

function replayFrame(dt) {
  const r = replay, end = recorder.start + recorder.duration;
  if (pressed.has('Escape')) { endReplay(); return; }
  if (pressed.has('Space')) { if (r.t >= end - 0.05) r.t = recorder.start; r.playing = !r.playing; }
  if (pressed.has('ArrowLeft')) r.t -= 5;
  if (pressed.has('ArrowRight')) r.t += 5;
  if (pressed.has('Home')) r.t = recorder.start;
  const n = race.entries.length;
  if (pressed.has('ArrowUp') || pressed.has('Tab')) { r.focus = race.order ? race.order[(race.order.indexOf(race.entries[r.focus]) + n - 1) % n].id : (r.focus + n - 1) % n; snapSoon = true; }
  if (pressed.has('ArrowDown')) { r.focus = race.order ? race.order[(race.order.indexOf(race.entries[r.focus]) + 1) % n].id : (r.focus + 1) % n; snapSoon = true; }
  if (bindings.hit('camera', pressed)) cycleCamera();
  if (pressed.has('Digit1')) r.speed = 0.25; if (pressed.has('Digit2')) r.speed = 0.5; if (pressed.has('Digit3')) r.speed = 1; if (pressed.has('Digit4')) r.speed = 2;
  const step = r.playing ? dt * r.speed : 0;
  r.t = clamp(r.t + step, recorder.start, end);
  if (r.t >= end) r.playing = false;
  recorder.apply(race, r.t, step);
  // The recording holds no surfaces: each car is given the one under it at the recorded moment, or it
  // kept the one it stood on when the replay was opened (gravel dust and rumble down the main straight).
  for (const e of race.entries) e.surfF = e.surfR = e.replayPit ? race.surf.track : race.surfaceAt(e.idx, e.d);
  player = race.entries[r.focus];
  for (const c of cars) if (c.shown !== c.e.replayCompound) { c.shown = c.e.replayCompound; setCompound(c.mesh, (COMPOUNDS[c.shown] || COMPOUNDS.M).color); }
  syncCars(step); if (scCar) scCar.mesh.visible = false; // (the replay does not record the safety car)
  if (snapSoon) { snapSoon = false; snapCamera(); }
  if (renderer) emitEffects(step);
  world?.weather?.update(step, camera, cars);
  updateCamera(Math.max(step, 1e-3));
  if (r.playing) updateAudio(dt); else audio.silence();
  followSun();
  const el = $('replaybar');
  const key = `${Math.floor(r.t)}|${r.playing}|${r.speed}|${r.focus}|${camMode}`;
  if (key !== r.key) {
    r.key = key;
    const e = race.entries[r.focus];
    el.innerHTML = `<b>REPLAY</b><span class="rt">${fmtClock(r.t - recorder.start)} / ${fmtClock(recorder.duration)}</span><div class="rbar"><i style="width:${(((r.t - recorder.start) / Math.max(1, recorder.duration)) * 100).toFixed(1)}%"></i></div>`
      + `<span class="rc" style="border-color:${esc(e.color)}">${esc(e.name)}</span><span>${flat ? 'OVERHEAD' : CAMS[camMode]}</span><span>${r.playing ? r.speed + '×' : 'PAUSED'}</span>`
      + `<small><kbd>SPACE</kbd> play/pause · <kbd>←</kbd><kbd>→</kbd> 5 s · <kbd>↑</kbd><kbd>↓</kbd> car · <kbd>${esc(bindings.text('camera'))}</kbd> camera · <kbd>1</kbd>–<kbd>4</kbd> speed · <kbd>ESC</kbd> exit</small>`;
  }
}
let snapSoon = false;

// Time Trial drivers can request guidance at any time. A Grand Prix request is
// automatic at the pit-side white line while a stop is due.
function pitFlow() {
  const T = race.T, P = T.pit;
  const r = P.rel(player.s), dl = player.d * P.side;
  const entering = race.pitEntryDistance(player) != null;
  const approach = r < P.lim0 && r > P.e0 - 260;
  pitFx?.updateBox(player, entering && race.pitRule !== 'off');
  if (race.isTimeTrial) {
    hud.pitBanner = null;
    guidePit = !player.pit && (entering || (player.pitReq && approach));
    return guidePit;
  }
  const wrong = race.wrongTyres(player) && player.lap < race.laps; // the weather has turned: these tyres no longer suit the track
  // (a stop is only owed under the one-stop rule; 'optional', a race of one or two laps, asks for one only when the weather has turned)
  const due = race.mode === 'race' && race.pitRule !== 'off' && race.racing && ((race.pitRule === 'required' && player.stops === 0) || wrong) && player.finishedAt == null && !player.pit && !player.autopilot;
  const lap = Math.max(1, player.lap), [w0, w1] = player.plan.window;
  const penalty = player.driveThroughDue && player.finishedAt == null;
  const open = !!penalty || due && (wrong || lap >= w0);
  if (!player.autopilot && !player.pit) player.pitReq = (open || (race.pitRule !== 'off' && race.changingTyres(player))) && r > P.e0 - 30 && approach && (entering || dl > (T.halfWidth?.[player.idx] ?? T.width / 2) - 1.3);
  guidePit = !player.pit && (entering || (open && approach));
  // banner: when the window opens, and again on the approach to the pit entry
  const side = P.side === 1 ? 'LEFT' : 'RIGHT';
  const win = w1 > w0 ? `LAPS ${w0}–${w1}` : `LAP ${w0}`;
  let b = null;
  const wxWhat = wrong ? (race.wantWets() ? 'WET TRACK · PIT FOR WET TYRES' : 'DRYING TRACK · PIT FOR SLICK TYRES') : null;
  const guide = `Keep <b>${side}</b> and follow the arrows. ` + (race.pitAssist ? 'Assist takes over at the sign.'
    : race.pitLimit ? 'The limiter holds 60 km/h in the lane.' : 'Turn into your marked box.');
  if (penalty && race.racing && !player.pit) b = ['DRIVE-THROUGH · BY END OF LAP ' + player.driveThroughDue, `Keep <b>${side}</b> at pit entry and follow the blue arrows. Missing the deadline means disqualification.`];
  else if (wrong && due && r > P.e0 - 750 && r < P.e0 + 40) b = [`${wxWhat} · ENTRY AHEAD`, guide];
  else if (wrong && due && (race.time % 14) < 7) b = [wxWhat, `These tyres do not suit the track any more. At the end of the lap keep <b>${side}</b> and follow the blue arrows.`];
  else if (open && r > P.e0 - 750 && r < P.e0 + 40) b = [lap > w1 ? 'PIT NOW · ENTRY AHEAD' : 'PIT ENTRY AHEAD', guide];
  else if (open && lap === w0 && race.time - (player.lapStart ?? race.time) < 8) b = [`PIT STOP DUE · ${win}`, `At the end of the lap keep <b>${side}</b> and follow the blue arrows into the pit lane.`];
  else if (due && lap > w1 && race.time - (player.lapStart ?? race.time) < 6) b = ['YOU STILL NEED TO PIT', `Head for the pit lane at the end of this lap: keep <b>${side}</b>, follow the blue arrows.`];
  hud.pitBanner = entering ? null : b;
  return open;
}

function layoutMirror() {
  const r = $('mirror').getBoundingClientRect();
  mirrorRect = r.width > 10 ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null;
}
addEventListener('resize', () => { if (running) layoutMirror(); });

// podium ceremony: the top three cars are parked in front of the podium in the pit lane
function startPodium(top) {
  const T = race.T;
  if (flat) {
    resultsFrozen = true;
    audio.silence();
    hud.show(false);
    showResults();
    return;
  }
  podium = buildPodium(world.root, T, top.map((e) => ({ team: TEAMS.find((t) => t.name === e.team), name: e.name })), T.name);
  podiumT = 0;
  top.forEach((e, k) => { cars.find((c) => c.e === e).parked = podium.cars[k]; });
  for (const g of pitFx.crews) g.visible = false;
  hud.show(false);
  audio.silence();
  [523, 659, 784, 1047].forEach((f, k) => setTimeout(() => audio.beep(f, k === 3 ? 0.5 : 0.16, 0.16), 300 + k * 170)); // fanfare
  const lead = top[0];
  const card = (e, k) => `<div class="pc p${k + 1}${e.isPlayer ? ' me' : ''}"><i>${k + 1}</i><b>${esc(e.name)}</b><span style="border-color:${esc(e.color)}">${esc(e.team)}</span><em>${k === 0 ? fmtTime(e.finishedAt - race.raceStart) : (lead.finLaps ?? 0) > (e.finLaps ?? 0) ? '+1 LAP' : fmtTime(e.finishedAt - lead.finishedAt, true)}</em></div>`;
  const order = [top[1], top[0], top[2]].filter(Boolean);
  $('podium').innerHTML = `<h2>${T.name.toUpperCase()} · PODIUM</h2><div class="pcs">${order.map((e) => card(e, top.indexOf(e))).join('')}</div>`
    + `<div class="pyou">${player.pos <= 3 ? 'YOU ARE ON THE PODIUM' : `YOU FINISHED P${player.pos}`}</div><button id="podGo">CLASSIFICATION ▸</button>`;
  $('podium').style.display = 'flex';
  $('podGo').onclick = () => { $('podium').style.display = 'none'; showResults(); };
}

function showResults(momentOutcome) {
  if (momentOutcome) showMomentResult($('results'), race, momentOutcome);
  else hud.results(race);
  resultsOpen = true;
  const won = momentOutcome ? momentOutcome.success : race.mode === 'race' && player.pos === 1 && !player.dsq;
  if (!celebrated && won) { celebrated = true; platform.celebrate(); }
  if (settings.net) {
    resultsLive = race.entries.some((e) => e.finishedAt == null); resultsT = 0;
    $('resRestart').style.display = $('resReplay').style.display = 'none';
    $('resMenu').textContent = net.isHost ? 'BACK TO THE ROOM · EVERYONE' : 'LEAVE THE ROOM';
    $('resMenu').onclick = netQuit;
    if (!net.isHost) $('resMenu').insertAdjacentHTML('beforebegin', '<span class="qnote" style="margin:0 12px 0 0;font-size:13px">The host takes everyone back to the room for the next race.</span>');
    return;
  }
  // on a games site a single-player race ends with a break before the next thing (never online: everyone restarts together)
  let leaving = false;
  const finishWith = (fn) => {
    if (leaving) return;
    leaving = true;
    for (const button of $('results').querySelectorAll('button')) button.disabled = true;
    platform.adBreak({ mute: (m) => { inAd = m; syncSiteMute(); } }).then(() => { inAd = false; syncSiteMute(); fn(); });
  };
  $('resRestart').onclick = () => finishWith(restartSession);
  $('resMenu').onclick = () => finishWith(toMenu);
  if (momentOutcome) {
    $('resMoments').onclick = () => finishWith(() => { toMenu(); openMoments(); });
    $('resRestart').focus();
  } else $('resReplay').onclick = () => { if (!leaving) startReplay('results'); };
  // A career round is scored here, once. It cannot be run again for a better result:
  // the restart button becomes the way on to the next round.
  if (settings.career && race.mode === 'race' && !momentOutcome) {
    const c = championship(settings.career.id);
    const out = showCareerResult($('results'), race, settings, careerDriver(settings.team));
    const next = $('resRestart');
    next.classList.add('go');
    next.textContent = out && !out.done ? 'NEXT ROUND' : 'CAREER';
    next.onclick = () => finishWith(() => {
      const season = careerSeason(c.id);
      if (out && !out.done && season && season.round < c.rounds.length) driveCareer(c, season);
      else { toMenu(); openCareer(c.id); }
    });
  }
}

// things that follow the session state: markers, tyre colours after a stop, DRS tones
function sessionFx(dt) {
  const T = race.T;
  for (const c of cars) if (c.e.tyreChanged) { c.e.tyreChanged = false; setCompound(c.mesh, COMPOUNDS[c.e.body.compound].color); }
  player.pitExit = false;
  const pitOpen = pitFlow();
  if (pitFx) {
    pitFx.guide.visible = guidePit;
    // crews stand ready while their car is due in or being serviced
    for (let k = 0; k < pitFx.crews.length; k++) pitFx.crews[k].visible = false;
    if (!podium) for (const e of race.entries) { const r = T.pit.rel(e.s); if ((e.pit && !e.pit.serviced) || ((e.pitReq || (e === player && pitOpen)) && r < 0 && r > -900)) pitFx.crews[e.box].visible = true; }
    // the racing line and brake assist follow the grip the tyres have left
    const g = Math.floor(player.body.gripMul * tyreGrip(player.body.tyreWear) * 50 + 1e-6) / 50; // rounded down: the line errs on the safe side
    const line = race.drivingLine();
    if (g !== lineGrip || world.line.path !== line) {
      lineGrip = g;
      world.line.setProfile(race.humanProfile(g), line);
    }
  }
  // DRS tones: two beeps when it becomes available in the zone, one when the flap opens
  const st = player.body.drsOpen ? 'open' : player.drsAvail && race.inDrsZone(player.idx) ? 'avail' : '';
  if (st !== drsWas) {
    if (st === 'avail') { audio.beep(1250, 0.07, 0.16); setTimeout(() => audio.beep(1250, 0.07, 0.16), 130); }
    else if (st === 'open') audio.beep(1700, 0.09, 0.14);
    drsWas = st;
  }
}

// Centre the stationary car in the space beside the menu on wider screens.
function frameGarage() {
  const panel = garage.dialog.getBoundingClientRect();
  const shift = innerWidth > 800 ? panel.right / 2 : 0;
  camera.setViewOffset(innerWidth, innerHeight, -shift, 0, innerWidth, innerHeight);
}
addEventListener('resize', () => { if (garage.isOpen) frameGarage(); });

function syncGhostVisibility() {
  const show = cfg.get('showGhost') === 'on';
  $('showGhost').checked = $('showGlobalGhost').checked = show;
  if (running && race.isTimeTrial && show !== !!trialGhost) setTrialGhost(settings.record);
}

function setTrialGhost(record) {
  const show = cfg.get('showGhost') === 'on';
  const vehicle = record?.vehicle ?? player.vehicle;
  settings.record = record;
  recordRec = show && record ? ghostFrames(record) : null;
  if (trialGhost) {
    if (show && trialGhost.userData.vehicle === vehicle) return;
    scene.remove(trialGhost);
    trialGhost.userData.dispose?.();
    if (renderer) rivalCars.splice(rivalCars.findIndex(c => c.mesh === trialGhost), 1);
    trialGhost = null;
  }
  if (!show) return;
  if (flat) {
    trialGhost = new THREE.Object3D();
    trialGhost.userData.vehicle = vehicle;
    trialGhost.visible = false;
    return;
  }
  trialGhost = buildCar(TEAMS[settings.team], player.number, '#ffffff', vehicle, true, settings.car?.showroom ? readLivery(vehicle) : undefined);
  rivalCars.push({ mesh: trialGhost });
  const ghostMaterials = new Map();
  trialGhost.traverse((o) => {
    if (!o.material) return;
    if (!ghostMaterials.has(o.material)) {
      const m = o.material.clone(); m.transparent = true; m.opacity = 0.28; m.depthWrite = false;
      ghostMaterials.set(o.material, m);
    }
    o.material = ghostMaterials.get(o.material); o.castShadow = false;
  });
  const disposeGhost = trialGhost.userData.dispose;
  trialGhost.userData.dispose = () => { for (const m of ghostMaterials.values()) m.dispose(); disposeGhost(); };
  trialGhost.userData.blob.visible = false;
  trialGhost.visible = false;
  scene.add(trialGhost);
}

function timeTrial() {
  if (!race.isTimeTrial) return;
  if (!rewind) onlineTrial?.update();
  if (race.inGarage && !rewind) {
    paused = true;
    redrawStatic = true;
    keys.clear();
    pressed.clear();
    inputFilter.wheel = inputFilter.throttle = inputFilter.brake = 0;
    audio.silence();
    radio.stop();
    hud.show(false);
    garage.open(race, () => settings.record);
    frameGarage();
  }
  const b = player.body;
  if (player.lapStart == null) {
    // Discard the in-lap and keep the existing best ghost for the next flying lap.
    if (trialRec.length) trialRec = [];
    if (trialGhost) trialGhost.visible = false;
    return;
  }
  const t = race.time - player.lapStart;
  if (!trialRec.lapStart || trialRec.lapStart !== player.lapStart) {
    // new lap started: if last lap was the best, keep its recording as the ghost
    if (trialRec.length && !trialRec.partial && player.lastLap != null && player.lastLap === player.bestLap && player.lastLapValid) bestRec = trialRec;
    trialRec = []; trialRec.lapStart = player.lapStart;
  }
  if (!trialRec.length || t - trialRec[trialRec.length - 1][0] > 1 / 30) trialRec.push([t, b.X, b.Y, b.psi, player.h]);
  const frames = recordRec ?? bestRec;
  if (frames && trialGhost) {
    let k = 0;
    while (k < frames.length - 1 && frames[k + 1][0] < t) k++;
    const a = frames[k], c = frames[Math.min(frames.length - 1, k + 1)];
    const f = c[0] > a[0] ? clamp((t - a[0]) / (c[0] - a[0]), 0, 1) : 0;
    let dpsi = c[3] - a[3]; dpsi = Math.atan2(Math.sin(dpsi), Math.cos(dpsi));
    trialGhost.visible = t < frames[frames.length - 1][0];
    trialGhost.position.set(a[1] + (c[1] - a[1]) * f, a[4] + (c[4] - a[4]) * f, -(a[2] + (c[2] - a[2]) * f));
    const yaw = a[3] + dpsi * f;
    const tilt = race.T.bankHeight && ghostTilt(race.T, trialGhost.position.x, -trialGhost.position.z, yaw);
    trialGhost.rotation.set(tilt?.camber ?? 0, yaw, Math.atan(tilt?.grade ?? 0), 'YZX');
  }
}

setupMenu();
checkBuildOnce();
// menu music: on unless switched off with the button beside Settings (remembered)
{
  const btn = $('musicBtn'), show = () => { btn.textContent = music.enabled ? 'Music on' : 'Music off'; btn.setAttribute('aria-pressed', music.enabled); };
  music.enabled = prefs.get('music', 1) !== 0;
  btn.onclick = () => { music.enabled = !music.enabled; prefs.set('music', music.enabled ? 1 : 0); if (music.enabled) music.play(); else music.stop(0.2); show(); };
  show();
  if (!AUTO.has('auto') && !AUTO.has('host')) music.arm();
}
requestAnimationFrame(frame);
// an invite link (?room=CODE) opens the join screen with the code filled in
// (tests: ?host=CODE&players=n creates a room and starts when n drivers are in; ?room=CODE&autojoin=1 joins unasked)
// (These three act without a click, so they only work on a page served from this machine: a link must
// not be able to rename the player, open a room or join one unasked. ?room=CODE alone fills in the code.)
if (LOCAL && AUTO.get('name')) lobby.api.setName(AUTO.get('name'));
if (LOCAL && AUTO.get('host')) {
  lobby.open();
  net.host(netProfile(), lobby.api.roomDefaults(), AUTO.get('host')).then(() => {
    const t = setInterval(() => { if (net.players.length >= (+AUTO.get('players') || 1) && !net.inRace) { clearInterval(t); setTimeout(netStart, 1500); } }, 300);
  });
} else if (AUTO.get('room')) { lobby.open(AUTO.get('room')); if (LOCAL && AUTO.get('autojoin')) lobby.join(AUTO.get('room')); }
else {
  const invite = platform.inviteCode();
  if (invite) { lobby.open(invite); lobby.join(invite, true); } // opened from a friend's invite on the site
  else if (platform.instantMultiplayer) { lobby.open(); lobby.create(); }
}
platform.onJoin((code) => { if (!running && !net.active) { lobby.open(code); lobby.join(code, true); } });
platform.onMute((m) => { siteMuted = m; syncSiteMute(); });
// ?auto=<trackId>[&cam=n][&mode=trial] starts a session. Meadow also accepts mode=practice[&opps=5]. Bird's Eye links add &inspect=x,y,z,heading,pitch.
{
  const q = AUTO;
  if (q.get('auto') && !q.get('host') && !q.get('room')) {
    const s = readSettings();
    const opps = q.has('opps') ? clamp(parseInt(q.get('opps'), 10) || 0, 0, GRID_SIZE - 1) : null;
    if (q.get('mode') === 'practice') {
      if (TRACKS.find(t => t.id === selTrack)?.practiceKmh) Object.assign(s, practiceSettings(s, opps ?? 0));
    } else if (q.get('mode')) s.mode = q.get('mode');
    const pose = q.get('inspect');
    if (pose != null && !q.has('mode')) {
      s.mode = q.get('field') === 'mixed' ? 'race' : 'trial';
      s.preview = !!renderer && s.mode === 'trial' && !!$('birdsEye');
    }
    if (q.has('field')) Object.assign(s, fieldSettings(q.get('field') === 'mixed'));
    if (q.has('vehicle')) s.vehicle = vehicleId(q.get('vehicle'));
    // The actual grid determines Ardennes's exit. Older mixed views omitted
    // the count, so include enough rivals to reach a non-Formula class.
    if (s.mode === 'race' && (q.has('opps') || q.has('rivals') || (pose != null && q.get('field') === 'mixed'))) {
      s.opps = opps ?? Math.max(2, s.opps);
      s.rivalCounts = q.has('rivals') ? modelCounts(q.get('rivals').split(',', GRID_SIZE - 1).map(id => vehicleId(id, null)).filter(Boolean)) : null;
    }
    if (q.get('q')) s.quality = q.get('q');
    if (q.get('cam')) camMode = +q.get('cam');
    if (q.get('time')) s.time = q.get('time');
    if (q.get('laps')) s.laps = +q.get('laps');
    if (q.get('team')) s.team = +q.get('team');
    // driving-model test hooks: ?wet=1 (rain), ?diff=0..100 (differential), ?limits=off (no track limits)
    s.timeSteps = []; s.weatherSteps = [];
    s.weather = q.get('wx') || (q.get('wet') === '1' ? 'wet' : 'dry'); // test shortcut sessions are dry unless asked (?wx=raining|drying|wet)
    if (q.get('wxat')) s.changeAt = clamp(+q.get('wxat') || .4, 0, .8);
    if (q.get('diff')) s.rotation = +q.get('diff');
    if (q.get('limits')) s.limits = q.get('limits');
    if (q.get('sc')) { const [l, f] = q.get('sc').split(','); s.safetyCar = { lap: +l || 2, frac: +f || 0.3 }; } // ?sc=2,0.4: a safety car on that lap, that far round it
    if (q.has('pitAssist')) s.pitAssist = q.get('pitAssist') !== 'off';
    if (q.has('pitLimit')) s.pitLimit = q.get('pitLimit');
    if (q.get('pits')) s.pits = q.get('pits');
    if (q.get('damage')) s.damage = q.get('damage');
    s.grid = q.get('grid') || 'mid'; // test shortcut: straight to the race unless ?grid=quali
    if (q.get('show')) { const [ang, r, h, fov, ty] = q.get('show').split(',').map(Number); showroom = { ang, r, h, fov: fov || 38, ty: ty || 0.45 }; }
    setTimeout(() => {
      startSession(s, pose);
      if (s.preview) return;
      if (q.get('at')) setTimeout(() => { const T = race.T, i = +q.get('at') % T.N; race.place(player, i * T.ds, T.rl.alpha[i], 0); }, 300); // test: drop the car at a track index
      if (q.get('autopilot')) setTimeout(() => { player.autopilot = true; player.ai = new AIDriver(player, race, { skill: 0.99, aggression: 0.7, consistency: 0.99 }); if (q.get('box')) player.plan.lap = +q.get('box'); if (q.get('boxnow')) player.pitReq = true; }, 200);
      if (q.get('finish')) setTimeout(() => { race.laps = +q.get('finish'); }, 400); // test: shorten the race
    }, 100);
  }
}
// rendering test hooks: ?q=low|med|high preset, ?rs=<scale> pins the internal resolution, ?fxspeed=<m/s> shows motion
// blur while standing still, ?fxdemo=smoke|dust|sparks|spray makes the player's car emit that effect, ?fx=noao,nobloom,nocontact,noprobe switches effects off, ?bench=<frames> times the
// renderer (prints "BENCH ..." to the console: ms per frame with the GPU drained, draw calls, triangles)
if (renderer && FXQ.get('bench')) {
  const wait = setInterval(() => {
    if (!running || !world || frameNo < 90 || race.time < (+FXQ.get('benchat') || 0)) return; // ?benchat=<race seconds> benches mid-race instead of on the grid
    clearInterval(wait);
    const n = parseInt(FXQ.get('bench')) || 40, gl = renderer.getContext(), px = new Uint8Array(4), info = renderer.info;
    const drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const full = () => { nextFrame(); sunShadows?.update(frameNo++); updatePost(performance.now()); composer.render(); };
    const run = (what = full) => { drain(); const t0 = performance.now(); for (let i = 0; i < n; i++) { what(); drain(); } return (performance.now() - t0) / n; };
    // each variant is the same frame with one thing switched off; the best of four rounds is kept (other programs use the GPU too)
    const r0 = world.sun.shadow.radius;
    const variants = { frame: [() => {}, full] };
    if (/parts|ab/.test(FXQ.get('bench'))) variants.noMerge = [(on) => { setMerged(world.root, on); }, full]; // ?bench=60ab: only this pair, many rounds
    if (FXQ.get('bench').includes('parts')) Object.assign(variants, {
      ...(fxOff.has('chunk') ? { noChunk: [(on) => { setChunking(world.root, on); }, full] } : {}),
      noShadowDraw: [(on) => { renderer.shadowMap.autoUpdate = on; }, full],
      stockShadowFilter: [(on) => { world.sun.shadow.radius = on ? r0 : 1; }, full],
      noAO: [(on) => { if (post.ao) post.ao.enabled = on; }, full],
      noBloom: [(on) => { if (post.bloom) post.bloom.enabled = on; }, full],
      postOnly: [() => {}, () => { updatePost(performance.now()); post.renderPost(); }],
      noCars: [(on) => { for (const c of cars) c.mesh.visible = on; }, full],
      noRivals: [(on) => { for (const c of cars) if (c.e !== player) c.mesh.visible = on; }, full],
      noWorld: [(on) => { world.root.visible = on; }, full],
    });
    const best = {};
    for (let round = 0; round < (FXQ.get('bench').includes('ab') ? 14 : 4); round++) for (const [k, [toggle, what]] of Object.entries(variants)) { toggle(false); const ms = run(what); toggle(true); best[k] = Math.min(best[k] ?? 1e9, ms); }
    let probeNote = '';
    if (probe.enabled && probe.ok) {
      // one full reflection capture: six cube faces and the prefilter, each step timed with the GPU drained
      let face = 0, filter = 0;
      for (let c = 0; c < 4; c++) { probe.t = 1e9; probe.fade = 1; for (let k = 0; k < 8; k++) { const t0 = performance.now(); updateProbe(0, true); drain(); const ms = performance.now() - t0; if (k >= 1 && k <= 6) face = Math.max(face, ms); if (k === 7) filter = Math.max(filter, ms); } }
      probeNote = ` probeFace=${face.toFixed(2)}ms probeFilter=${filter.toFixed(2)}ms`;
    }
    // CPU share: the same frames submitted back to back without waiting for the GPU
    drain(); let cpu = performance.now(); for (let i = 0; i < n; i++) full(); cpu = (performance.now() - cpu) / n; drain();
    let sim = performance.now(); for (let i = 0; i < 120; i++) race.update(1 / 120, {}); sim = (performance.now() - sim) / 60; // two sim steps per displayed frame
    info.autoReset = false; info.reset(); culled.triangles = 0; full(); const calls = info.render.calls, tris = info.render.triangles - culled.triangles; info.autoReset = true;
    const sz = renderer.getDrawingBufferSize(new THREE.Vector2());
    console.log(`BENCH q=${settings.quality} fx=${FXQ.get("fx") || "-"} track=${settings.track} wx=${race.sky} canvas=${sz.x}x${sz.y} scale=${dyn.scale} calls=${calls} tris=${tris} ` + Object.entries(best).map(([k, v]) => `${k}=${v.toFixed(2)}ms`).join(' ') + ` cpu=${cpu.toFixed(2)}ms sim=${sim.toFixed(2)}ms` + probeNote);
    window.__benchDone = true;
  }, 200);
}
// test hook: only for local development and automated runs (a page served from this machine, or a link
// that starts its own session with ?auto=). Ordinary players do not get the race, the room and an
// AI driver for their car on the console; and the AI never drives a car in a real online race.
if (LOCAL || AUTO.has('auto')) window.__apex = { get race() { return race; }, mergeCheck: () => (world ? mergeCheck(world.root) : []), net, get cars() { return cars; }, renderer, scene, camera, audio, radio, cfg,
  autopilot() { if (settings?.net && !LOCAL) return; onlineTrial = null; player.autopilot = true; player.ai = new AIDriver(player, race, { skill: 0.99, aggression: 0.7, consistency: 0.99 }); } }; // (onlineTrial: a lap the AI drove is not posted to the leaderboard)
