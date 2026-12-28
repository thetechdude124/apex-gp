// The post-processing chain. One HDR scene render (multisampled, with a depth texture) feeds:
//
//   scene -> ambient occlusion + contact shadows   (a third of the resolution)
//         -> wet-road reflections                  (half resolution, only while the track is wet)
//         -> bloom                                 (quarter resolution and below)
//         -> lens pass    full resolution, HDR in, 8-bit out: composites the three above, then rain on
//                         the lens, heat haze, per-pixel motion blur, the tone curve and the grade
//         -> output pass  canvas resolution: edge anti-aliasing, sharpening, vignette, grain (and the
//                         upscale when the internal resolution is below the canvas's)
//
// Only the last two passes touch every pixel, and only one of them reads the float image: at
// laptop-retina sizes the cost of a post chain is how many times the full frame is copied.
// Sizes are physical pixels of the INTERNAL resolution; the output pass alone draws at the
// canvas resolution, so adaptive resolution never has to resize the canvas itself.
//
//   const post = createPipeline(renderer, scene, camera, preset);
//   post.setSize(w, h);                    // internal size in pixels
//   post.frame({ ... });                   // per-frame inputs (see frame() below)
//   post.render();
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// One bad pixel must stay one pixel. Some graphics chips return "not a number" or infinity where
// others return a plain value (a zero-length normal, a mirror-sharp sun glint in a half-float
// buffer). Bloom, the motion blur and the reflection probe all average their neighbours, so a
// single such pixel becomes a black patch, or a black world once it has been filtered into the
// environment map. SAFE is applied where the scene image is read; every built-in material also
// cleans its own output.
export const SAFE = /* glsl */`
  vec3 apxSafe(vec3 c){ if (any(isnan(c))) return vec3(0.0); return clamp(c, vec3(0.0), vec3(4096.0)); }
`;
if (!THREE.ShaderChunk.opaque_fragment.includes('apx: finite')) {
  THREE.ShaderChunk.opaque_fragment += `
  // apx: finite output only
  if ( any( isnan( gl_FragColor.rgb ) ) ) gl_FragColor.rgb = vec3( 0.0 );
  gl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 4096.0 ) );`;
}
const MAXC = 6; // cars the lens pass knows about (motion-blur mask, heat haze)

// Ground-truth ambient occlusion from the scene's own depth buffer, at a fraction of the
// resolution: darkens the creases light cannot reach (under the cars, inside the cockpit and
// wheel arches, the foot of the barriers) without drawing the scene twice. In the same shader a
// short ray toward the sun adds the contact shadow the shadow map is too coarse (or too biased)
// to draw where rubber meets road.
function buildAO(scene, camera, depth, opt) {
  const ao = new GTAOPass(scene, camera, 4, 4, undefined,
    { radius: opt.radius ?? 1.1, distanceExponent: 1.0, thickness: 1.4, scale: opt.scale ?? 1.6, samples: opt.samples, distanceFallOff: 1.0, screenSpaceRadius: false });
  ao._renderGBuffer = false;
  const gm = ao.gtaoMaterial;
  gm.defines.NORMAL_VECTOR_TYPE = 0; gm.defines.DEPTH_SWIZZLING = 'x';
  gm.uniforms.tNormal.value = null; gm.uniforms.tDepth.value = depth;
  gm.uniforms.sunView = { value: new THREE.Vector3(0, 1, 0) };
  gm.uniforms.contact = { value: 0 };
  // - depth precision runs out far away, where the radius is sub-pixel anyway: fade AO out
  // - contact shadow: march a few steps toward the sun; a hit close by means the pixel is tucked
  //   under something (stored in g, the AO in r)
  // - keep the view distance in alpha so the blur below can respect edges with a single texture
  gm.fragmentShader = gm.fragmentShader
    .replace('void main() {', `uniform vec3 sunView; uniform float contact;
      float apxContact(vec3 viewPos, vec3 viewNormal, float jitter) {
        float len = clamp(-viewPos.z * 0.045, 0.12, 0.6), hit = 0.0;
        vec3 p0 = viewPos + viewNormal * (0.012 - viewPos.z * 0.0016);
        for (int i = 1; i <= 5; i++) {
          float t = (float(i) - jitter) / 5.0;
          vec3 p = p0 + sunView * (len * t);
          vec4 c = cameraProjectionMatrix * vec4(p, 1.0);
          vec2 suv = c.xy / c.w * 0.5 + 0.5;
          if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) break;
          float dz = getViewPosition(suv, getDepth(suv)).z - p.z; // > 0: something sits in front of the ray point
          if (dz > 0.012 && dz < 0.35) hit = max(hit, 1.0 - t * 0.7);
        }
        return hit;
      }
      void main() {`)
    .replace('ao = pow(ao, scale);', `ao = pow(ao, scale); ao = mix(ao, 1., smoothstep(90., 240., -viewPos.z));
      float apxCs = 0.0;
      if (contact > 0.0 && -viewPos.z < 70.0) apxCs = apxContact(viewPos, viewNormal, noiseTexel.b) * contact * (1.0 - smoothstep(45.0, 70.0, -viewPos.z)) * smoothstep(0.0, 0.25, dot(viewNormal, sunView));`)
    // (past 240 m the line above makes the answer exactly 1: do not work it out first)
    .replace('vec3 viewNormal = getViewNormal(vUv);', 'vec3 viewNormal = getViewNormal(vUv); if (-viewPos.z >= 240.0) { gl_FragColor = vec4(1.0, 1.0, 0.0, -viewPos.z); return; }')
    .replace('gl_FragColor = FRAGMENT_OUTPUT;', 'gl_FragColor = vec4(ao, 1.0 - apxCs, 0.0, -viewPos.z);');
  gm.needsUpdate = true;
  // The stock Poisson denoiser rebuilds normals from depth for every tap (~80 fetches a pixel).
  // The AO noise is a 5x5 dither, so a 5x5 depth-aware box blur removes it at a fraction of the cost.
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tAO: { value: ao.gtaoRenderTarget.texture }, px: { value: new THREE.Vector2() } },
    vertexShader: VS,
    fragmentShader: `uniform sampler2D tAO; uniform vec2 px; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tAO, vUv);
        float z = c.a, w = 1.0, tol = 1.0 / (0.03 * z + 0.06);
        vec2 sum = c.rg;
        for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) {
          if (i == 0 && j == 0) continue;
          vec4 s = texture2D(tAO, vUv + vec2(float(i), float(j)) * px);
          float k = max(0.0, 1.0 - abs(s.a - z) * tol);
          sum += s.rg * k; w += k;
        }
        gl_FragColor = vec4(sum / w, 0.0, 1.0);
      }`,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  });
  ao.gtaoRenderTarget.texture.minFilter = ao.gtaoRenderTarget.texture.magFilter = THREE.NearestFilter;
  const div = opt.div;
  ao.setSize = (W, H) => {
    const w2 = Math.ceil(W / div), h2 = Math.ceil(H / div); // AO is soft: a third of the frame each way is ~8x cheaper than half
    ao.width = w2; ao.height = h2;
    ao.gtaoRenderTarget.setSize(w2, h2); ao.pdRenderTarget.setSize(w2, h2);
    gm.uniforms.resolution.value.set(w2, h2);
    blurMat.uniforms.px.value.set(1 / w2, 1 / h2);
  };
  ao.render = (rnd) => {
    const g = gm.uniforms;
    g.cameraNear.value = camera.near; g.cameraFar.value = camera.far;
    g.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
    g.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
    g.cameraWorldMatrix.value.copy(camera.matrixWorld);
    ao.renderPass(rnd, gm, ao.gtaoRenderTarget, 0xffffff, 1.0);
    ao.renderPass(rnd, blurMat, ao.pdRenderTarget, 0xffffff, 1.0);
  };
  const aoDispose = ao.dispose.bind(ao);
  ao.dispose = () => { blurMat.dispose(); aoDispose(); };
  ao.apx = { gm };
  return ao;
}

// ---------------------------------------------------------------- lens pass
// HDR in, display-referred out. In order: refraction through rain drops on the lens and through
// hot air, motion blur from the camera's own movement (every pixel is reprojected into the last
// frame using its depth, so the road streaks past while the horizon and the car you follow stay
// sharp), then exposure, the filmic curve and the grade.
const LensShader = {
  uniforms: {
    tDiffuse: { value: null }, tDepth: { value: null }, tAO: { value: null }, tBloom: { value: null }, time: { value: 0 }, px: { value: new THREE.Vector2() },
    aoK: { value: 1 }, sunShare: { value: 0.5 },
    reproj: { value: new THREE.Matrix4() }, invProj: { value: new THREE.Matrix4() },
    blur: { value: 0 }, maxBlur: { value: 0.03 },
    carC: { value: Array.from({ length: MAXC }, () => new THREE.Vector3()) }, carF: { value: Array.from({ length: MAXC }, () => new THREE.Vector3()) }, carU: { value: Array.from({ length: MAXC }, () => new THREE.Vector3()) }, carN: { value: 0 },
    tRefl: { value: null }, reflK: { value: 0 }, frame: { value: 0 },
    heat: { value: Array.from({ length: MAXC }, () => new THREE.Vector4()) }, heatN: { value: 0 },
    upView: { value: new THREE.Vector3(0, 1, 0) }, shimmer: { value: 0 },
    rain: { value: 0 }, visor: { value: false }, rainFlow: { value: new THREE.Vector2(0, -1) },
    exposure: { value: 1 }, ca: { value: 0 }, sat: { value: 1 }, con: { value: 1.1 },
    tintLo: { value: new THREE.Vector3(1, 1, 1) }, tintHi: { value: new THREE.Vector3(1, 1, 1) },
  },
  vertexShader: VS,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform sampler2D tAO; uniform sampler2D tBloom; uniform float time; uniform vec2 px;
    uniform float aoK; uniform float sunShare;
    uniform mat4 reproj; uniform mat4 invProj; uniform float blur; uniform float maxBlur;
    uniform vec3 carC[${MAXC}]; uniform vec3 carF[${MAXC}]; uniform vec3 carU[${MAXC}]; uniform int carN;
    uniform sampler2D tRefl; uniform float reflK; uniform float frame;
    uniform vec4 heat[${MAXC}]; uniform int heatN; uniform vec3 upView; uniform float shimmer;
    uniform float rain; uniform bool visor; uniform vec2 rainFlow;
    uniform float exposure; uniform float ca; uniform float sat; uniform float con; uniform vec3 tintLo; uniform vec3 tintHi;
    varying vec2 vUv;
    ${SAFE}
    vec3 src(vec2 u){ return apxSafe(texture2D(tDiffuse, u).rgb); }

    float h11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
    float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }

    vec3 viewPos(vec2 uv, float d){ vec4 v = invProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
    // distance (m) from a view-space point to the nearest car's bounding box (the road under it is outside)
    float carDist(vec3 p, int count){
      float m = 1e3;
      for (int i = 0; i < ${MAXC}; i++) { if (i >= count) break;
        vec3 d = p - carC[i];
        vec3 l = vec3(dot(d, carF[i]), dot(d, carU[i]), dot(d, cross(carF[i], carU[i])));
        vec3 q = abs(l - vec3(0.0, 0.76, 0.0)) - vec3(2.8, 0.72, 1.2);
        m = min(m, length(max(q, 0.0))); }
      return m;
    }
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    // Water on the glass, in units of one grid cell: xy is how far the view through the drop is
    // displaced (a drop is a tiny lens: it shows the scene upside down), z how much water there is.
    vec3 h23(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
    // beads: sit where they landed, swell, and are blown off
    vec3 beads(vec2 p, float scale, float amount){
      vec2 g = p * scale, id = floor(g), f = fract(g) - 0.5;
      vec3 r = h23(id + scale);
      if (r.z > amount) return vec3(0.0);
      float life = fract(time * (0.05 + 0.1 * r.x) + r.y);
      float rad = (0.1 + 0.22 * r.x) * smoothstep(0.0, 0.2, life) * (1.0 - smoothstep(0.8, 1.0, life));
      vec2 d = f - (r.xy - 0.5) * 0.45;
      float m = (1.0 - smoothstep(rad * 0.25, rad, length(d)));
      return vec3(-d / max(rad, 1e-3) * m * rad * 1.6, m) / vec3(scale, scale, 1.0);
    }
    #ifdef RAIN_LENS
    // runners: heavier drops dragged across the glass by gravity or by the airflow, with a thin trail
    vec3 runners(vec2 p, float scale, float amount){
      vec2 s = vec2(dot(p, vec2(-rainFlow.y, rainFlow.x)), dot(p, rainFlow)) * scale;
      float col = floor(s.x), rc = h11(col * 1.73 + scale);
      float y = s.y * 0.3 - time * (0.35 + 0.5 * rc) - rc * 17.0;      // cells are long in the direction of travel
      vec2 r = h22(vec2(col, floor(y)) + scale);
      if (r.x > amount) return vec3(0.0);
      float fy = fract(y);                                            // 0 at the tail .. 1 at the leading end
      float fx = fract(s.x) - 0.5 - (r.y - 0.5) * 0.5 - sin(y * 9.0 + r.y * 30.0) * 0.07;
      vec2 d = vec2(fx, (fy - 0.82) / 0.3);
      float rad = 0.13 + 0.1 * r.y;
      float head = (1.0 - smoothstep(rad * 0.25, rad, length(d)));
      float trail = (1.0 - smoothstep(0.0, rad * 0.45, abs(fx))) * smoothstep(0.1, 0.82, fy) * step(fy, 0.82) * 0.4;
      vec2 off = -d / rad * head * rad * 1.6 - vec2(fx, 0.0) * trail * 1.2;
      // back from (across, along) to screen axes
      return vec3((vec2(-rainFlow.y, rainFlow.x) * off.x + rainFlow * off.y) / scale, max(head, trail));
    }
    #endif

    vec3 RRTAndODTFit(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
    // ACES filmic (the same fit three.js uses, so scene exposure values keep their meaning)
    vec3 filmic(vec3 color){
      const mat3 inM = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
      const mat3 outM = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
      color = inM * (color * (exposure / 0.6));
      color = RRTAndODTFit(color);
      return clamp(outM * color, 0.0, 1.0);
    }

    void main(){
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float wetLens = 0.0;
      // A helmet visor curves away from the airstream under the eyes.
      // Keep droplets out of the wheel display. Low uses one bead layer.
      #ifdef RAIN_LENS
      if (rain > 0.0) {
      #else
      if (rain > 0.0 && visor) {
      #endif
        vec2 asp = vec2(px.y / px.x, 1.0), p = uv * asp;
        float amt = min(1.0, rain * 1.5);
        float mask = visor ? smoothstep(.40, .61, uv.y) : 1.0;
        if (visor) p.x += .16 * c.x * c.x * c.x;
        vec3 w = beads(p, visor ? 34.0 : 26.0, 0.5 * amt);
        #ifdef RAIN_LENS
        w += beads(p + 7.3, 54.0, 0.6 * amt) + runners(p, 15.0, 0.38 * amt) + runners(p + 3.1, 27.0, 0.3 * amt);
        #endif
        uv += w.xy * mask / asp;
        wetLens = min(1.0, w.z) * amt * mask;
      }
      float d0 = texture2D(tDepth, uv).x;
      vec3 vp = viewPos(uv, d0);
      #ifdef HEAT_HAZE
      {
        // hot exhaust behind each car, and on a sunny day the air shimmering low over distant tarmac
        vec3 ray = normalize(vp);
        float hz = 0.0;
        for (int i = 0; i < ${MAXC}; i++) { if (i >= heatN) break;
          vec3 hp = heat[i].xyz; float along = dot(hp, ray);
          if (along <= 0.0 || -vp.z < -hp.z + 0.3) continue;            // only what lies behind the hot air is bent
          float rr = 0.55 + 0.02 * along;
          hz += (1.0 - smoothstep(rr * 0.2, rr, length(hp - ray * along))) * heat[i].w * clamp(14.0 / along, 0.15, 1.0); }
        float dist = -vp.z;
        hz += shimmer * smoothstep(90.0, 260.0, dist) * (1.0 - smoothstep(0.0, 0.035, abs(dot(ray, upView)))) * step(d0, 0.99999);
        hz = min(hz, 1.5);
        if (hz > 0.002) {
          vec2 q = uv / px.yx * px.y * 420.0;
          vec2 n = vec2(vnoise(q * vec2(0.5, 1.0) + vec2(0.0, -time * 3.2)), vnoise(q * vec2(0.5, 1.0) + vec2(17.0, -time * 2.6))) - 0.5;
          uv += n * hz * 0.006;
          d0 = texture2D(tDepth, uv).x; vp = viewPos(uv, d0);
        }
      }
      #endif
      vec3 col = src(uv);
      #if BLUR_TAPS > 0
      if (blur > 0.0) {
        vec4 pc = reproj * vec4(uv * 2.0 - 1.0, d0 * 2.0 - 1.0, 1.0);
        vec2 vel = pc.w > 0.0 ? (uv - (pc.xy / pc.w * 0.5 + 0.5)) * blur : vec2(0.0);
        // cars travel with the camera (near enough): they are not smeared, and neither is the cockpit
        float own = smoothstep(0.0, 0.3, carDist(vp, carN));
        vel *= own;
        float len = length(vel);
        if (len > maxBlur) { vel *= maxBlur / len; len = maxBlur; }
        if (len > px.y * 0.8) {
          float j = ign(gl_FragCoord.xy + frame * 5.588238);
          vec3 sum = col; float wsum = 1.0;
          for (int i = 0; i < BLUR_TAPS; i++) {
            float t = (float(i) + j) / float(BLUR_TAPS) - 0.5;
            vec2 u2 = uv + vel * t;
            float w = 1.0;
            #ifdef BLUR_MASK_TAPS
            // do not drag a car's colours out over the road beside it
            w = smoothstep(0.0, 0.3, carDist(viewPos(u2, texture2D(tDepth, u2).x), min(carN, 2)));
            #endif
            sum += src(u2) * w; wsum += w;
          }
          col = sum / wsum;
        }
      }
      #endif
      // a trace of lens fringing toward the corners
      if (ca > 0.0) {
        vec2 off = c * ca * dot(c, c) * 4.0;
        col.r = mix(col.r, src(uv + off).r, 0.5);
        col.b = mix(col.b, src(uv - off).b, 0.5);
      }
      #ifdef USE_AO
      {
        // occlusion tints toward a dark bounce colour rather than black (a crease on a sunlit road
        // is still lit by the road); the contact shadow takes out the sun's share of the light only
        vec2 a = texture2D(tAO, uv).rg;
        col *= mix(vec3(0.06, 0.055, 0.05), vec3(1.0), mix(1.0, a.r, aoK)) * mix(1.0, a.g, sunShare);
      }
      #endif
      #ifdef USE_REFL
      if (reflK > 0.0) {
        // wet road: what stands on it is mirrored in it (and its dark shape hides the sky's glare)
        vec4 r = texture2D(tRefl, uv) * 0.5 + 0.25 * (texture2D(tRefl, uv + vec2(0.0, px.y * 3.0)) + texture2D(tRefl, uv - vec2(0.0, px.y * 3.0)));
        col = col * (1.0 - 0.45 * r.a * reflK) + r.rgb * reflK;
      }
      #endif
      #ifdef USE_BLOOM
      col += apxSafe(texture2D(tBloom, uv).rgb);
      #endif
      col = apxSafe(col);                                              // (whatever an earlier stage handed over, the picture stays a picture)
      col *= 1.0 + wetLens * 0.1;                                      // drops catch the light
      col = filmic(col);
      col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col)); // display encoding (the grade works on display values)
      // grade: contrast about a mid-grey pivot on a curve that cannot clip (the pivot stays put,
      // so the picture gets depth without getting darker), shadows a touch cool and highlights a
      // touch warm, saturation trimmed so that painted kerbs and grass sit in the picture
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, sat);
      // no paint, cloth or plastic outdoors is as pure as a screen primary: the purest colours give a little back to grey,
      // so kerbs, run-off paint and banners sit in the daylight with everything else (ordinary colours are untouched)
      float purity = max(col.r, max(col.g, col.b)) - min(col.r, min(col.g, col.b));
      col = mix(col, vec3(l), smoothstep(0.42, 0.95, purity) * 0.2);
      // vegetation: real grass and leaves are far less pure than a screen's green. Where green leads the
      // other two channels the colour is pulled toward its own grey and a little toward olive, in
      // proportion to how far it leads, so turf and trees stop glowing while paint, cars and sky are untouched.
      float veg = clamp((col.g - max(col.r, col.b)) * 4.0, 0.0, 1.0);
      veg *= 1.0 - smoothstep(0.62, 0.82, col.g);                      // (bright greens are paint and lights, not plants: the racing line, green runoff, flags)
      vec3 nat = mix(vec3(l), col, 0.6) * vec3(1.03, 0.93, 0.92);
      col = mix(col, nat, veg * 0.85);
      vec3 x = clamp(col, 0.0, 1.0);
      const float pivot = 0.42;
      vec3 lo = pivot * pow(x / pivot, vec3(con)), hi = 1.0 - (1.0 - pivot) * pow((1.0 - x) / (1.0 - pivot), vec3(con));
      col = mix(lo, hi, step(pivot, x));
      col *= mix(tintLo, tintHi, smoothstep(0.0, 0.75, l));
      col += (h21(gl_FragCoord.xy + 7.0) - 0.5) / 255.0;                // (dither: this target is 8 bits)
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

// ---------------------------------------------------------------- output pass
// Edge anti-aliasing on the finished picture (what multisampling cannot reach: alpha-tested
// fences and foliage, specular sparkle, and everything on the preset without MSAA), contrast-
// adaptive sharpening (restores the crispness lost to the anti-aliasing and to upscaling), a mild
// vignette and a fine film grain that also dithers away banding in the sky.
const OutputShader = {
  uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2() }, time: { value: 0 }, sharp: { value: 0.3 }, vig: { value: 0.22 }, grain: { value: 0.012 }, aa: { value: 1 } },
  vertexShader: VS,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform vec2 px; uniform float time; uniform float sharp; uniform float vig; uniform float grain; uniform float aa;
    varying vec2 vUv;
    float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
    float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec3 m = texture2D(tDiffuse, vUv).rgb;
      vec3 nw = texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * px).rgb, ne = texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * px).rgb;
      vec3 sw = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * px).rgb, se = texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * px).rgb;
      float lM = luma(m), lNW = luma(nw), lNE = luma(ne), lSW = luma(sw), lSE = luma(se);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      vec3 col = m;
      float edge = 0.0;
      float range = lMax - lMin;
      if (range > max(0.035, lMax * 0.11) / aa) {
        // FXAA: blend along the edge direction
        vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
        float reduce = max((lNW + lNE + lSW + lSE) * 0.03125, 1.0 / 128.0);
        dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -8.0, 8.0) * px;
        vec3 a = 0.5 * (texture2D(tDiffuse, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
        vec3 b = a * 0.5 + 0.25 * (texture2D(tDiffuse, vUv - dir * 0.5).rgb + texture2D(tDiffuse, vUv + dir * 0.5).rgb);
        float lB = luma(b);
        col = mix(m, (lB < lMin || lB > lMax) ? a : b, aa);
        edge = clamp(range * 6.0, 0.0, 1.0) * aa;
      }
      // sharpen: add back the detail above the local average, limited where it would clip (CAS-style)
      vec3 avg = (nw + ne + sw + se) * 0.25;
      float amp = sqrt(clamp(min(lMin, 1.0 - lMax) / max(lMax, 1e-3), 0.0, 1.0));
      col += (m - avg) * sharp * amp * (1.0 - edge);
      vec2 c = vUv - 0.5;
      col *= 1.0 - vig * smoothstep(0.3, 0.95, length(c));
      col += (h21(gl_FragCoord.xy + fract(time * 7.0) * 113.0) - 0.5) * grain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

// ---------------------------------------------------------------- wet-road reflections
// Screen-space reflections for soaked tarmac, at reduced resolution. A pixel takes part when it
// is flat ground and looks like wet asphalt (dark, grey); its view ray is mirrored in the road
// and marched through the depth buffer, and whatever it lands on (a car, tail lights, a barrier,
// a grandstand) is added to the picture with a Fresnel weight: strong at the grazing angles a
// driver sees the road from.
const ReflShader = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, px: { value: new THREE.Vector2() }, proj: { value: new THREE.Matrix4() }, invProj: { value: new THREE.Matrix4() },
    camWorld: { value: new THREE.Matrix4() }, upView: { value: new THREE.Vector3(0, 1, 0) }, wet: { value: 0 }, frame: { value: 0 } },
  vertexShader: VS,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform vec2 px; uniform mat4 proj; uniform mat4 invProj; uniform mat4 camWorld;
    uniform vec3 upView; uniform float wet; uniform float frame;
    varying vec2 vUv;
    vec3 vpos(vec2 uv){ vec4 v = invProj * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).x * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
    float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main(){
      gl_FragColor = vec4(0.0);
      if (texture2D(tDepth, vUv).x >= 0.99999) return;
      vec3 P = vpos(vUv);
      float dist = -P.z;
      if (dist > 260.0) return;
      // surface normal from the depth buffer (taking, on each axis, the neighbour on the same surface)
      vec3 xa = vpos(vUv + vec2(px.x, 0.0)), xb = vpos(vUv - vec2(px.x, 0.0)), ya = vpos(vUv + vec2(0.0, px.y)), yb = vpos(vUv - vec2(0.0, px.y));
      vec3 dx = abs(xa.z - P.z) < abs(P.z - xb.z) ? xa - P : P - xb, dy = abs(ya.z - P.z) < abs(P.z - yb.z) ? ya - P : P - yb;
      vec3 N = normalize(cross(dx, dy));
      float flat_ = smoothstep(0.93, 0.985, dot(N, upView));
      if (flat_ <= 0.0) return;
      vec3 c0 = texture2D(tDiffuse, vUv).rgb;
      float mx = max(c0.r, max(c0.g, c0.b)), mn = min(c0.r, min(c0.g, c0.b));
      float tarmac = (1.0 - smoothstep(0.22, 0.45, (mx - mn) / max(mx, 1e-3))) * (1.0 - smoothstep(0.55, 1.1, mx));
      if (tarmac <= 0.0) return;
      // standing water comes in patches: between them the road is only damp
      vec3 W = (camWorld * vec4(P, 1.0)).xyz;
      float puddle = smoothstep(0.35, 0.7, vnoise(W.xz * 0.22) * 0.65 + vnoise(W.xz * 0.9 + 9.0) * 0.35);
      float j = ign(gl_FragCoord.xy + frame * 5.588238);
      vec3 V = normalize(P);
      vec3 Nr = normalize(mix(upView, N, 0.6) + (vec3(ign(gl_FragCoord.yx + 13.0), j, ign(gl_FragCoord.xy + 31.0)) - 0.5) * mix(0.05, 0.012, puddle));
      vec3 R = reflect(V, Nr);
      if (R.z > -0.03) return;                                         // heading back toward the camera: nothing on screen to find
      float fres = 0.03 + 0.97 * pow(1.0 - max(dot(-V, Nr), 0.0), 5.0);
      float stepLen = max(0.25, dist * 0.035), t = stepLen * (0.4 + 0.6 * j), last = 0.0;
      vec2 hit = vec2(-1.0);
      float used = 0.0;
      for (int i = 0; i < REFL_STEPS; i++) {
        vec3 p = P + R * t;
        vec4 c = proj * vec4(p, 1.0);
        vec2 u = c.xy / c.w * 0.5 + 0.5;
        if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) break;
        float diff = vpos(u).z - p.z;                                  // > 0: the scene is in front of the ray here
        if (diff > 0.0 && diff < 1.2 + stepLen * 1.6) {
          // close in on the surface
          float a = last, b = t;
          for (int k = 0; k < 4; k++) { float m = 0.5 * (a + b); vec3 q = P + R * m; vec4 qc = proj * vec4(q, 1.0); vec2 qu = qc.xy / qc.w * 0.5 + 0.5; if (vpos(qu).z - q.z > 0.0) b = m; else a = m; }
          vec4 hc = proj * vec4(P + R * b, 1.0);
          hit = hc.xy / hc.w * 0.5 + 0.5; used = float(i) / float(REFL_STEPS);
          break;
        }
        last = t; t += stepLen; stepLen *= 1.25;
      }
      if (hit.x < 0.0) return;
      vec2 e = smoothstep(vec2(0.0), vec2(0.06), hit) * (1.0 - smoothstep(vec2(0.94), vec2(1.0), hit));
      float k = fres * flat_ * tarmac * wet * mix(0.3, 1.0, puddle) * e.x * e.y * (1.0 - smoothstep(0.75, 1.0, used)) * (1.0 - smoothstep(180.0, 260.0, dist));
      gl_FragColor = vec4(min(texture2D(tDiffuse, hit).rgb, vec3(6.0)) * k, k);
    }`,
};

function quad(shader, defines = {}) {
  const material = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(shader.uniforms), vertexShader: shader.vertexShader, fragmentShader: shader.fragmentShader, defines, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  return { material, uniforms: material.uniforms, fsq: new FullScreenQuad(material), dispose() { material.dispose(); this.fsq.dispose(); } };
}

const _m = new THREE.Matrix4(), _vp = new THREE.Matrix4(), _prevVP = new THREE.Matrix4(), _pv = new THREE.Matrix4();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3(), _f = new THREE.Vector3(), _q = new THREE.Quaternion(), _lastQ = new THREE.Quaternion(), _lastP = new THREE.Vector3();

// preset: { samples, ao: { div, samples, ... } | null, bloom, blurTaps, blurMask, rainLens, heat, contact }
export function createPipeline(renderer, scene, camera, preset) {
  // the scene's own target: multisampled when the preset asks for it (only this target pays for
  // MSAA), with a depth texture that every later stage reads
  const depth = new THREE.DepthTexture(4, 4);
  depth.type = THREE.UnsignedIntType;
  const sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: preset.samples, depthTexture: depth });
  const ldrRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, depthBuffer: false });
  let ao = null, bloom = null;
  if (preset.ao) ao = buildAO(scene, camera, depth, preset.ao);
  // threshold is in HDR units: only emissive lights, sparks and sun glare bloom, not the whole sky
  if (preset.bloom) {
    bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.22, 0.4, 2.6);
    {
      const hp = bloom.materialHighPassFilter, read = 'vec4 texel = texture2D( tDiffuse, vUv );';
      if (hp.fragmentShader.includes(read)) { hp.fragmentShader = hp.fragmentShader.replace('void main()', SAFE + 'void main()').replace(read, read + ' texel.rgb = apxSafe( texel.rgb );'); hp.needsUpdate = true; }
    }
    // bloom is a soft glow: a quarter-resolution first mip is indistinguishable and much cheaper
    const full = bloom.setSize.bind(bloom);
    bloom.setSize = (W, H) => full(Math.ceil(W / 2), Math.ceil(H / 2));
    // the pass ends by adding its result onto the frame: skip that draw, the lens pass adds it
    const draw = bloom.fsQuad.render.bind(bloom.fsQuad);
    bloom.fsQuad.render = (r) => { if (bloom.fsQuad.material !== bloom.blendMaterial) draw(r); };
  }
  const defines = { BLUR_TAPS: preset.blurTaps | 0 };
  if (preset.blurMask) defines.BLUR_MASK_TAPS = 1;
  if (preset.rainLens) defines.RAIN_LENS = 1;
  if (preset.heat) defines.HEAT_HAZE = 1;
  if (ao) defines.USE_AO = 1;
  if (bloom) defines.USE_BLOOM = 1;
  const lens = quad(LensShader, defines);
  lens.uniforms.tDiffuse.value = sceneRT.texture;
  lens.uniforms.tDepth.value = depth;
  if (ao) { lens.uniforms.tAO.value = ao.pdRenderTarget.texture; lens.uniforms.aoK.value = preset.ao.intensity ?? 1; }
  if (bloom) lens.uniforms.tBloom.value = bloom.renderTargetsHorizontal[0].texture;
  let refl = null, reflRT = null, wetNow = 0;
  if (preset.wetRefl) {
    reflRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    refl = quad(ReflShader, { REFL_STEPS: preset.wetRefl <= 2 ? 20 : 14 });
    refl.uniforms.tDiffuse.value = sceneRT.texture; refl.uniforms.tDepth.value = depth;
    lens.material.defines.USE_REFL = 1;
    lens.uniforms.tRefl.value = reflRT.texture;
  }
  const out = quad(OutputShader);
  out.uniforms.tDiffuse.value = ldrRT.texture;
  out.uniforms.aa.value = preset.samples > 0 ? 0.55 : 1; // multisampling has done the geometry edges: only the strongest remaining ones are touched

  let havePrev = false, lastT = 0;
  return {
    sceneRT, depth, ao, bloom, lens, out, preset,
    setSize(w, h) {
      sceneRT.setSize(w, h); ldrRT.setSize(w, h);
      ao?.setSize(w, h); bloom?.setSize(w, h);
      lens.uniforms.px.value.set(1 / w, 1 / h); out.uniforms.px.value.set(1 / w, 1 / h);
      if (refl) { reflRT.setSize(Math.ceil(w / preset.wetRefl), Math.ceil(h / preset.wetRefl)); refl.uniforms.px.value.set(1 / w, 1 / h); }
    },
    render() {
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);
      this.renderPost();
    },
    renderPost() {
      if (ao && ao.enabled) ao.render(renderer);
      if (bloom && bloom.enabled) bloom.render(renderer, null, sceneRT);
      const wetRoad = refl && wetNow > 0.04;
      if (wetRoad) { renderer.setRenderTarget(reflRT); refl.fsq.render(renderer); }
      lens.uniforms.reflK.value = wetRoad ? 1 : 0;
      renderer.setRenderTarget(ldrRT);
      lens.fsq.render(renderer);
      renderer.setRenderTarget(null);
      out.fsq.render(renderer);
    },
    dispose() { depth.dispose(); sceneRT.dispose(); ldrRT.dispose(); ao?.dispose(); bloom?.dispose(); lens.dispose(); out.dispose(); refl?.dispose(); reflRT?.dispose(); },
    // Per-frame inputs. Call after the camera has been placed for this frame.
    //   now (s), blur (0..1 strength, 0 while paused), fakeSpeed (m/s, test hook), cars: [{ mesh, heat }] nearest first,
    //   sunDir (world, toward the sun) + contact (0..1), rain (0..1 drops on the lens) + rainFlow, shimmer (0..1), grade { sat, con, tintLo, tintHi, ca, sharp, vig, grain }
    frame(f) {
      const u = lens.uniforms, o = out.uniforms;
      u.time.value = o.time.value = f.now % 1000;
      u.frame.value = (u.frame.value + 1) % 64;
      u.exposure.value = renderer.toneMappingExposure;
      camera.updateMatrixWorld();
      _vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      u.invProj.value.copy(camera.projectionMatrixInverse);
      // --- motion blur: where was each pixel one frame ago?
      camera.getWorldPosition(_p); camera.getWorldQuaternion(_q);
      const cut = !havePrev || _p.distanceToSquared(_lastP) > 64 || _q.angleTo(_lastQ) > 0.35; // a camera change, not movement
      let strength = cut ? 0 : f.blur ?? 0;
      if (f.fakeSpeed) {
        // test hook: pretend the camera was this far back along the car's heading a frame ago
        _f.copy(f.fakeDir || camera.getWorldDirection(_f)).multiplyScalar(-f.fakeSpeed / 60);
        _m.copy(camera.matrixWorld); _m.elements[12] += _f.x; _m.elements[13] += _f.y; _m.elements[14] += _f.z;
        _pv.copy(_m).invert();
        _prevVP.multiplyMatrices(camera.projectionMatrix, _pv);
        strength = f.blur ?? 0;
      }
      // (current clip -> world -> previous clip, in one matrix; the product is done in doubles)
      u.reproj.value.multiplyMatrices(_prevVP, _m.copy(_vp).invert());
      // shutter open for half the frame, as a film camera; long frames do not blur more than 30 fps would
      const dt = f.now - lastT || 1 / 60;
      u.blur.value = strength * 0.5 * Math.min(1, (1 / 60) / Math.max(dt, 1e-3)); // (an exposure of 1/120 s whatever the frame rate)
      u.maxBlur.value = f.maxBlur ?? 0.03;
      lastT = f.now;
      if (!f.fakeSpeed) _prevVP.copy(_vp);
      _lastP.copy(_p); _lastQ.copy(_q); havePrev = true;
      // --- cars in view space: a capsule along each car for the blur mask, a hot spot behind it for the haze
      const cars = f.cars || [];
      let n = 0, hn = 0;
      for (const c of cars) {
        if (n >= MAXC) break;
        const m = c.mesh;
        if (!m.visible) continue;
        _f.set(1, 0, 0).applyQuaternion(m.quaternion);
        u.carC.value[n].copy(m.position).applyMatrix4(camera.matrixWorldInverse);
        u.carF.value[n].copy(_f).transformDirection(camera.matrixWorldInverse);
        u.carU.value[n].set(0, 1, 0).applyQuaternion(m.quaternion).transformDirection(camera.matrixWorldInverse);
        n++;
        if (c.heat > 0.02 && hn < MAXC) {
          _a.copy(m.position).addScaledVector(_f, -2.7); _a.y += 0.55;
          _a.applyMatrix4(camera.matrixWorldInverse);
          u.heat.value[hn++].set(_a.x, _a.y, _a.z, c.heat);
        }
      }
      u.carN.value = n; u.heatN.value = hn;
      u.upView.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
      u.shimmer.value = f.shimmer ?? 0;
      u.rain.value = f.rain ?? 0;
      u.visor.value = !!f.visor;
      wetNow = f.wet ?? 0;
      if (refl) {
        const r = refl.uniforms;
        r.proj.value.copy(camera.projectionMatrix); r.invProj.value.copy(camera.projectionMatrixInverse); r.camWorld.value.copy(camera.matrixWorld);
        r.upView.value.copy(u.upView.value); r.wet.value = Math.min(1, wetNow * 1.2); r.frame.value = u.frame.value;
      }
      if (f.rainFlow) u.rainFlow.value.copy(f.rainFlow).normalize();
      const g = f.grade || {};
      u.ca.value = g.ca ?? 0; u.sat.value = g.sat ?? 1; u.con.value = g.con ?? 1;
      if (g.tintLo) u.tintLo.value.fromArray(g.tintLo);
      if (g.tintHi) u.tintHi.value.fromArray(g.tintHi);
      o.sharp.value = g.sharp ?? 0.3; o.vig.value = g.vig ?? 0.22; o.grain.value = g.grain ?? 0.012;
      if (ao) {
        const au = ao.apx.gm.uniforms;
        if (f.sunDir) au.sunView.value.copy(f.sunDir).transformDirection(camera.matrixWorldInverse);
        au.contact.value = preset.contact ? f.contact ?? 0 : 0;
        u.sunShare.value = f.sunShare ?? 0.5;
      }
    },
  };
}
