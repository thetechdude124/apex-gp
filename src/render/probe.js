// A reflection probe that travels with the player's car.
//
// world.js bakes one environment map per session: the sky, a flat ground colour and a dark
// horizon band. Car paint and glass reflecting only that look as if they were parked in an empty
// field. This probe re-captures the real surroundings (grandstands, barriers, trees, the road
// itself, bridges overhead) into a small cube map every so often, prefilters it exactly as
// three.js does for scene.environment, and cross-fades from the previous capture so nothing pops.
//
// scene.environment keeps its meaning: it is still a prefiltered (PMREM) environment texture with
// the same layout and size as the one world.js made, so materials and environmentIntensity work
// unchanged, and no shader is recompiled when the probe takes over.
//
//   const probe = new EnvProbe(renderer, scene);
//   probe.attach(world.envRT.texture);      // after buildWorld (which sets scene.environment)
//   probe.update(dt, position, hideList);   // every frame; draws at most one cube face per call
//   probe.detach();                         // before the world is disposed
import * as THREE from 'three';
import { SAFE } from './post.js';

const SIZE = 256; // cube face size: must match PMREMGenerator.fromScene's default so the layouts are identical
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class EnvProbe {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene;
    this.interval = 0.6;   // seconds from one capture to the next
    this.enabled = true;
    this.base = null;      // the world's own environment (what the first capture fades in from)
    this.cubeRT = null; this.pmrem = null; this.maps = []; this.blendRT = null;
    this.phase = -1; this.t = 0; this.fade = 1; this.have = 0;
    this.pos = new THREE.Vector3();
    this._hidden = [];
  }

  _init() {
    this.cubeRT = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cam = new THREE.CubeCamera(0.4, 30000, this.cubeRT);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    // the capture is cleaned as it is read for filtering: a bad pixel filtered into the
    // environment map would turn every reflective surface black until the next capture
    this.pmrem.compileCubemapShader();
    const cm = this.pmrem._cubemapMaterial, read = 'gl_FragColor = vec4( textureCube(';
    if (cm && cm.fragmentShader.includes(read)) {
      cm.fragmentShader = cm.fragmentShader.replace('void main()', SAFE + 'void main()').replace(/gl_FragColor = vec4\( (textureCube\([^;]*\)\.rgb), 1\.0 \);/, 'gl_FragColor = vec4( apxSafe( $1 ), 1.0 );');
      cm.needsUpdate = true;
    }
    this.mix = new THREE.ShaderMaterial({
      uniforms: { a: { value: null }, b: { value: null }, t: { value: 0 } },
      vertexShader: VS,
      fragmentShader: 'uniform sampler2D a; uniform sampler2D b; uniform float t; varying vec2 vUv; ' + SAFE + 'void main(){ gl_FragColor = vec4(apxSafe(mix(texture2D(a, vUv), texture2D(b, vUv), t).rgb), 1.0); }',
      depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mix);
    this.quad.frustumCulled = false;
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  attach(baseTexture) {
    this.base = baseTexture;
    this.phase = -1; this.t = this.interval; this.fade = 1; this.have = 0; this.from = baseTexture; this.to = baseTexture;
    if (!this.enabled || !baseTexture?.image) return;
    if (!this.cubeRT) this._init();
    const { width, height } = baseTexture.image;
    if (!this.blendRT || this.blendRT.width !== width || this.blendRT.height !== height) {
      this.blendRT?.dispose();
      this.blendRT = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false, colorSpace: THREE.LinearSRGBColorSpace });
      this.blendRT.texture.mapping = THREE.CubeUVReflectionMapping;
      this.blendRT.texture.name = 'apx.probe';
    }
    this.ok = height === SIZE * 4; // a different layout would mean a different shader: leave the world's map alone
    if (!this.ok) return;
    this._blend(0);
    this.scene.environment = this.blendRT.texture;
  }

  detach() {
    if (this.scene.environment === this.blendRT?.texture) this.scene.environment = this.base;
    this.base = null; this.phase = -1;
  }

  _blend(t) {
    const r = this.renderer, prev = r.getRenderTarget();
    this.mix.uniforms.a.value = this.from; this.mix.uniforms.b.value = this.to; this.mix.uniforms.t.value = t;
    r.setRenderTarget(this.blendRT);
    r.render(this.quad, this.quadCam);
    r.setRenderTarget(prev);
  }

  // pos: where to capture from (just above the player's car). hide: objects that must not appear
  // (the cars themselves: a capture is reused for a while, and a car would be reflected where it
  // no longer is). mayDraw: false on frames that are already busy (the mirror's turn).
  update(dt, pos, hide = [], mayDraw = true) {
    if (!this.enabled || !this.ok || !this.base) return;
    this.t += dt;
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / Math.max(0.15, this.interval * 0.5));
      this._blend(this.fade * this.fade * (3 - 2 * this.fade));
    }
    if (this.phase < 0) {
      if (this.t < this.interval || this.fade < 1) return;
      this.t = 0; this.phase = 0;
      this.pos.copy(pos);
    }
    if (!mayDraw) return;
    const r = this.renderer, scene = this.scene;
    if (this.phase < 6) {
      const cam = this.cam;
      if (cam.coordinateSystem !== r.coordinateSystem) { cam.coordinateSystem = r.coordinateSystem; cam.updateCoordinateSystem(); }
      cam.position.copy(this.pos);
      cam.updateMatrixWorld(true);
      const hidden = this._hidden; hidden.length = 0;
      for (const o of hide) if (o && o.visible) { o.visible = false; hidden.push(o); }
      const prev = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, xr = r.xr.enabled;
      r.shadowMap.autoUpdate = false; r.xr.enabled = false; // reuse this frame's shadow maps
      r.setRenderTarget(this.cubeRT, this.phase);
      r.render(scene, cam.children[this.phase]);
      r.setRenderTarget(prev);
      r.shadowMap.autoUpdate = auto; r.xr.enabled = xr;
      for (const o of hidden) o.visible = true;
      this.phase++;
      return;
    }
    // all six faces are in: prefilter into the spare map and start fading to it
    const spare = this.maps.length < 2 ? null : this.maps.find((m) => m.texture !== this.to);
    const out = this.pmrem.fromCubemap(this.cubeRT.texture, spare);
    if (!spare) this.maps.push(out);
    this.from = this.have ? this.to : this.base;
    this.to = out.texture;
    this.have++;
    this.fade = 0; this.phase = -1;
  }

  dispose() {
    this.detach();
    this.cubeRT?.dispose(); this.pmrem?.dispose(); this.blendRT?.dispose();
    for (const m of this.maps) m.dispose();
    this.mix?.dispose(); this.quad?.geometry.dispose();
    this.cubeRT = null; this.maps = [];
  }
}
