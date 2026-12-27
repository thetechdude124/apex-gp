import { STRIP } from './sim/kerbs.js';

// Free flight uses the simulation's heading (zero along +X). The world axes are
// (x, height, -y). Keep heading separate from pitch so steering works straight down.
const HALF_PI = Math.PI / 2;
const TILT = -0.55;
const HEIGHT = 36;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Qualifying uses the trial simulation. Online races keep running under the pause menu.
export function supportsBirdsEye(race, settings) {
  return !!race?.player && !settings.net && !race.quali && race.player.finishedAt == null
    && (race.mode === 'trial' || race.mode === 'race');
}

export class FlyCamera {
  constructor(camera, track, start, pose) {
    this.camera = camera;
    this.saved = camera.clone(false);
    this.track = track;
    this.start = start;
    this.speed = 20;
    camera.near = 0.1;
    camera.fov = 60;
    camera.updateProjectionMatrix();
    this.jump(start);
    const spot = track.def?.antiCuts?.find(k => 't' + k.turn === pose);
    const landmark = track.def?.landmarks?.find(view => view.id === pose);
    const pit = track.def?.pitViews?.find(view => 'pit-' + view.id === pose);
    if (spot) this.inspectKerb(spot);
    else if (pit) this.inspect(pit);
    else if (landmark) this.inspectWorld(landmark);
    else if (pose === 'overview') this.overview();
    else if (pose) {
      const values = pose.split(',').map(n => n.trim() ? Number(n) : NaN);
      if (values.length === 5 && values.every(n => Number.isFinite(n) && Math.abs(n) < 1e6)) {
        camera.position.fromArray(values);
        this.heading = values[3];
        this.pitch = values[4];
        this.look(0, 0);
      }
    }
  }

  get overhead() { return this.pitch <= -HALF_PI + 1e-6; }

  overview() {
    const { x, y, h } = this.track;
    const x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y);
    const span = Math.max((x1 - x0) / this.camera.aspect, y1 - y0);
    const height = Math.max(...h) + 0.65 * span / Math.tan(this.camera.fov * Math.PI / 360);
    this.camera.position.set((x0 + x1) / 2, height, -(y0 + y1) / 2);
    this.heading = HALF_PI;
    this.pitch = -HALF_PI;
    this.look(0, 0);
  }

  inspectKerb({ start, end, side, profile }) {
    const t = this.track, mid = (start + end) / 2;
    const offset = t.width / 2 + STRIP + profile.width / 2;
    this.inspect({ eye: [mid - 5, side * (offset - 3), 2.3], target: [mid, side * offset, profile.height] });
  }

  inspect({ eye: [s, d, height], target: [at, offset, lift] }) {
    const eye = this.track.pit.pos(s, d);
    const target = this.track.pit.pos(at, offset);
    this.inspectWorld({ eye: [eye.x, eye.h + height, -eye.y], target: [target.x, target.h + lift, -target.y] });
  }

  inspectWorld({ eye, target }) {
    this.camera.position.fromArray(eye);
    const dx = target[0] - eye[0], dz = target[2] - eye[2];
    this.heading = Math.atan2(-dz, dx);
    this.pitch = Math.atan2(target[1] - eye[1], Math.hypot(dx, dz));
    this.look(0, 0);
  }

  toggleOverhead() {
    if (this.overhead) this.pitch = this.previousPitch ?? TILT;
    else { this.previousPitch = this.pitch; this.pitch = -HALF_PI; }
    this.look(0, 0);
  }

  jump(i, overhead = true) {
    const t = this.track;
    const back = overhead ? 0 : HEIGHT / Math.tan(-TILT);
    this.camera.position.set(t.x[i] - back * t.tx[i], t.h[i] + HEIGHT, -t.y[i] + back * t.ty[i]);
    this.heading = Math.atan2(t.ty[i], t.tx[i]);
    this.pitch = overhead ? -HALF_PI : TILT;
    this.look(0, 0);
  }

  look(right, up) {
    this.heading = (this.heading - right) % (2 * Math.PI);
    this.pitch = clamp(this.pitch + up, -HALF_PI, HALF_PI);
    this.camera.rotation.set(this.pitch, this.heading - HALF_PI, 0, 'YXZ');
  }

  changeSpeed(factor) {
    this.speed = clamp(this.speed * factor, 1, 160);
  }

  move(dt, keys) {
    const axis = (pos, neg) => Number(keys.has(pos)) - Number(keys.has(neg));
    this.look(axis('ArrowRight', 'ArrowLeft') * dt * 1.6, axis('ArrowUp', 'ArrowDown') * dt * 1.6);
    const f = axis('KeyW', 'KeyS'), r = axis('KeyD', 'KeyA'), u = axis('KeyE', 'KeyQ');
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const speed = this.speed * (boost ? 5 : 1);
    const step = dt * speed / Math.max(1, Math.hypot(f, r, u));
    const c = Math.cos(this.heading), s = Math.sin(this.heading), p = this.camera.position;
    // Level movement lets you sweep across a kerb without diving into it.
    p.x += (f * c + r * s) * step;
    p.z += (r * c - f * s) * step;
    p.y += u * step;
    return speed;
  }

  pose() {
    return [...this.camera.position.toArray(), this.heading, this.pitch].map(n => +n.toFixed(6)).join(',');
  }

  restore() {
    const aspect = this.camera.aspect; // the window may have resized during flight
    this.camera.copy(this.saved, false);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }
}

// Search the full lap. A free camera can cross the infield or jump to another
// section instantly, so the car's local projection hint doesn't apply here.
function nearest(t, x, y) {
  let best = Infinity, index = 0;
  for (let i = 0; i < t.N; i++) {
    const d = (t.x[i] - x) ** 2 + (t.y[i] - y) ** 2;
    if (d < best) { best = d; index = i; }
  }
  return index;
}

export class BirdsEye {
  constructor({ camera, canvas, hud, start, pose, time, weather, mode, vehicle, mixed, opponents, rivals, exit }) {
    const $ = id => document.getElementById(id);
    const t = hud.T;
    this.hud = hud;
    this.exit = exit;
    this.fly = new FlyCamera(camera, t, start, pose);
    this.canvas = canvas;
    this.panel = $('birdsEye');
    this.panel.hidden = false;
    this.map = $('flightMap');
    this.distance = $('flightDistance');
    this.speed = $('flightSpeed');
    $('flightTrack').textContent = t.name;
    canvas.classList.add('flying');

    this.events = new AbortController();
    const on = (el, type, fn) => el.addEventListener(type, fn, { signal: this.events.signal });
    let drag = null;
    on(canvas, 'pointerdown', e => {
      if (e.button !== 0 || !e.isPrimary) return;
      canvas.setPointerCapture(e.pointerId);
      drag = e;
    });
    on(canvas, 'pointermove', e => {
      if (e.pointerId !== drag?.pointerId) return;
      const scale = Math.PI / canvas.clientHeight;
      this.fly.look((e.clientX - drag.clientX) * scale, (drag.clientY - e.clientY) * scale);
      drag = e;
    });
    on(canvas, 'lostpointercapture', () => { drag = null; });
    on(window, 'blur', () => { drag = null; });
    on(canvas, 'wheel', e => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      this.fly.changeSpeed(Math.exp(-e.deltaY * (e.deltaMode === 0 ? 0.003 : 0.1)));
    });
    on(this.map, 'click', e => {
      const rect = this.map.getBoundingClientRect();
      const x = (e.clientX - rect.left) * this.map.width / rect.width;
      const y = (e.clientY - rect.top) * this.map.height / rect.height;
      const scale = hud.mx(1) - hud.mx(0);
      this.fly.jump(nearest(t, (x - hud.mx(0)) / scale, (hud.my(0) - y) / scale), this.fly.overhead);
    });
    on($('flightExit'), 'click', exit);
    on($('flightOverview'), 'click', () => this.fly.overview());
    const spots = $('flightSpots');
    spots.replaceChildren();
    function addSpot(label, detail, title, visit) {
      const button = document.createElement('button');
      const heading = document.createElement('b');
      heading.textContent = label;
      button.append(heading, detail);
      button.title = title;
      on(button, 'click', visit);
      spots.append(button);
    }
    for (const k of t.def.antiCuts ?? []) {
      addSpot('T' + k.turn, k.profile.name, 'Inspect the raised kerb at turn ' + k.turn, () => this.fly.inspectKerb(k));
    }
    for (const view of t.def.pitViews ?? []) {
      addSpot('PIT', view.label, 'Inspect ' + view.label, () => this.fly.inspect(view));
    }
    for (const view of t.def.landmarks ?? []) {
      addSpot(view.label, view.detail, 'Fly to ' + view.label, () => this.fly.inspectWorld(view));
    }
    const copy = $('flightCopy');
    copy.textContent = 'Copy view';
    on(copy, 'click', async () => {
      const link = new URL(location.pathname, location.origin);
      link.search = new URLSearchParams({ auto: t.id, mode, vehicle, time, wx: weather, inspect: this.fly.pose() });
      if (mode === 'practice' && opponents) link.searchParams.set('opps', opponents);
      if (mode === 'race') {
        link.searchParams.set('field', mixed ? 'mixed' : 'single');
        if (mixed) link.searchParams.set('opps', opponents);
        if (mixed && rivals) link.searchParams.set('rivals', rivals.join(','));
      }
      try {
        await navigator.clipboard.writeText(link.href);
        copy.textContent = 'Link copied';
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { copy.textContent = 'Copy view'; }, 1600);
      } catch {
        window.prompt('Copy this view link', link.href);
      }
    });
  }

  update(dt, keys, pressed) {
    const f = this.fly;
    if (pressed.has('KeyR')) f.jump(f.start);
    if (pressed.has('KeyF')) f.overview();
    if (pressed.has('KeyT')) f.toggleOverhead();
    if (pressed.has('KeyH')) this.panel.hidden = !this.panel.hidden;
    if (pressed.has('Equal')) f.changeSpeed(1.5);
    if (pressed.has('Minus')) f.changeSpeed(1 / 1.5);
    const speed = f.move(dt, keys);
    const p = f.camera.position, t = f.track;
    const moved = p.x !== this.lastX || p.z !== this.lastZ;
    if (moved) {
      this.index = nearest(t, p.x, -p.z);
      this.lastX = p.x; this.lastZ = p.z;
    }
    if (this.panel.hidden) { this.lastHeading = null; return; }
    if (speed !== this.lastSpeed) {
      this.speed.textContent = Math.round(speed) + ' m/s';
      this.lastSpeed = speed;
    }
    if (!moved && f.heading === this.lastHeading) return;
    this.lastHeading = f.heading;
    this.distance.textContent = Math.round(this.index * t.ds) + ' m';
    const { mx, my, path } = this.hud;
    const ctx = this.map.getContext('2d');
    ctx.clearRect(0, 0, this.map.width, this.map.height);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7; ctx.strokeStyle = '#e6e8ec'; ctx.stroke(path);
    ctx.fillStyle = '#e10600'; ctx.fillRect(mx(t.x[0]) - 6, my(t.y[0]) - 6, 12, 12);
    ctx.save();
    ctx.translate(mx(p.x), my(-p.z)); ctx.rotate(-f.heading);
    ctx.beginPath(); ctx.moveTo(21, 0); ctx.lineTo(-12, 13); ctx.lineTo(-6, 0); ctx.lineTo(-12, -13); ctx.closePath();
    ctx.fillStyle = '#ffe600'; ctx.strokeStyle = '#090a0e'; ctx.lineWidth = 5;
    ctx.stroke(); ctx.fill();
    ctx.restore();
  }

  close() {
    this.events.abort();
    clearTimeout(this.timer);
    this.canvas.classList.remove('flying');
    this.panel.hidden = true;
    this.fly.restore();
  }
}
