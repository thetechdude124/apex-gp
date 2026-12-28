// Sun shadows: two cascades with soft, contact-hardening filtering.
//
// three.js gives a directional light one shadow map with a fixed 3x3 filter. Stretched over the
// 160 m the game needs, that is a hard-edged shadow near the car and no shadow at all further
// out. Here the sun's own map becomes a tight, high-resolution cascade around the action and a
// second, wide map (carried by a black helper light, so every material receives its sampler and
// matrix through three's normal light uniforms) covers the rest of the visible circuit. Both are
// filtered with a rotated-disc PCSS: sharp where a tyre meets the road, soft under a tree crown.
//
//   import './shadows.js'                         // patches the shader chunks (before anything compiles)
//   const sh = setupSunShadows(scene, world.sun, preset)   // after buildWorld
//   sh.update(frameNo)                            // every frame, after world.followSun()
//   sh.dispose()
//
// A light opts in by having a NEGATIVE shadow.radius (its magnitude is the penumbra growth in
// shadow-map uv per unit of shadow depth); any other shadow-casting light keeps three's filter.
import * as THREE from 'three';

const TAPS = 12, SEARCH = 6, FAR_TAPS = 5;
// Vogel (sunflower) disc: evenly spread taps, rotated per pixel by interleaved gradient noise
const disc = (n) => Array.from({ length: n }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / n), a = i * 2.39996323;
  return `vec2(${(Math.cos(a) * r).toFixed(5)}, ${(Math.sin(a) * r).toFixed(5)})`;
}).join(', ');

const PCSS = /* glsl */`
	// false where the surface faces away from the sun: its light is multiplied by zero there whatever
	// the shadow map says, so the filter is skipped (after the derivatives, which every pixel must take)
	bool apxLit = true;
	const vec2 apxDisc[${TAPS}] = vec2[${TAPS}](${disc(TAPS)});
	const vec2 apxDiscS[${SEARCH}] = vec2[${SEARCH}](${disc(SEARCH)});
	const vec2 apxDiscF[${FAR_TAPS}] = vec2[${FAR_TAPS}](${disc(FAR_TAPS)});
	float apxShadowDepth( sampler2D map, vec2 uv ) { return unpackRGBAToDepth( texture2D( map, uv ) ); }
	// receiver plane: how the reference depth changes across the filter (stops a wide kernel from
	// shadowing the slope it lies on). Called outside any branch: it takes screen derivatives.
	vec2 apxSlope( vec3 sc ) {
		vec3 dx = dFdx( sc ), dy = dFdy( sc );
		float det = dx.x * dy.y - dx.y * dy.x;
		// (a surface seen edge-on has no usable footprint in the shadow map: no slope then)
		if ( abs( det ) < 0.08 * length( dx.xy ) * length( dy.xy ) + 1e-12 ) return vec2( 0.0 );
		vec2 slope = vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det;
		float sl = length( slope );
		return sl > 0.6 ? slope * ( 0.6 / sl ) : slope;
	}
	// 3x3 texels with bilinear weights (three's own soft filter): for the sharp end of the penumbra range
	float apxTightShadow( sampler2D map, vec2 mapSize, vec3 sc ) {
		vec2 texel = 1.0 / mapSize, f = fract( sc.xy * mapSize + 0.5 ), uv = sc.xy - f * texel;
		float dx = texel.x, dy = texel.y, z = sc.z;
		return ( texture2DCompare( map, uv, z ) + texture2DCompare( map, uv + vec2( dx, 0.0 ), z ) + texture2DCompare( map, uv + vec2( 0.0, dy ), z ) + texture2DCompare( map, uv + texel, z )
			+ mix( texture2DCompare( map, uv + vec2( - dx, 0.0 ), z ), texture2DCompare( map, uv + vec2( 2.0 * dx, 0.0 ), z ), f.x )
			+ mix( texture2DCompare( map, uv + vec2( - dx, dy ), z ), texture2DCompare( map, uv + vec2( 2.0 * dx, dy ), z ), f.x )
			+ mix( texture2DCompare( map, uv + vec2( 0.0, - dy ), z ), texture2DCompare( map, uv + vec2( 0.0, 2.0 * dy ), z ), f.y )
			+ mix( texture2DCompare( map, uv + vec2( dx, - dy ), z ), texture2DCompare( map, uv + vec2( dx, 2.0 * dy ), z ), f.y )
			+ mix( mix( texture2DCompare( map, uv + vec2( - dx, - dy ), z ), texture2DCompare( map, uv + vec2( 2.0 * dx, - dy ), z ), f.x ),
				mix( texture2DCompare( map, uv + vec2( - dx, 2.0 * dy ), z ), texture2DCompare( map, uv + vec2( 2.0 * dx, 2.0 * dy ), z ), f.x ), f.y ) ) * ( 1.0 / 9.0 );
	}
	// sc: shadow coordinate (already divided, biased). k: penumbra uv per unit depth. Returns lit fraction.
	float apxSoftShadow( sampler2D map, vec2 mapSize, float k, vec3 sc, vec2 slope ) {
		#ifdef APX_CLOSE_PAINT
			// A wing a few centimetres above a glossy deck casts a contact
			// shadow. A rotating blocker search sparkles across the lip.
			return apxTightShadow( map, mapSize, sc );
		#endif
		vec2 texel = 1.0 / mapSize;
		float ang = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
		mat2 rot = mat2( cos( ang ), sin( ang ), - sin( ang ), cos( ang ) );
		float minR = 1.3 * texel.x, maxR = max( 22.0 * texel.x, minR * 2.0 );
		// 1) average depth of whatever stands between this point and the sun
		float searchR = clamp( k * 0.03, 3.0 * texel.x, maxR );
		float blockers = 0.0, zb = 0.0;
		for ( int i = 0; i < ${SEARCH}; i ++ ) {
			vec2 o = rot * apxDiscS[ i ] * searchR;
			float z = apxShadowDepth( map, sc.xy + o );
			if ( z < sc.z + dot( o, slope ) - 0.00002 ) { blockers += 1.0; zb += z; }
		}
		if ( blockers < 0.5 ) return 1.0;
		if ( blockers > ${SEARCH}.0 - 0.5 ) return 0.0; // deep in the umbra: every tap of the (smaller) filter would agree
		// 2) penumbra grows with the gap between occluder and receiver
		float r = clamp( ( sc.z - zb / blockers ) * k, minR, maxR );
		if ( r < 2.2 * texel.x ) return apxTightShadow( map, mapSize, sc ); // a contact edge: the smooth small filter (a dithered disc would sparkle)
		float lit = 0.0;
		for ( int i = 0; i < ${TAPS}; i ++ ) {
			vec2 o = rot * apxDisc[ i ] * r;
			lit += step( sc.z + dot( o, slope ), apxShadowDepth( map, sc.xy + o ) );
		}
		return lit / ${TAPS}.0;
	}
	// the wide cascade is only ever seen from a distance: a small fixed blur, no penumbra search
	float apxFarShadow( sampler2D map, vec2 mapSize, vec3 sc ) {
		float ang = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) * 6.2831853;
		mat2 rot = mat2( cos( ang ), sin( ang ), - sin( ang ), cos( ang ) );
		float lit = 0.0;
		for ( int i = 0; i < ${FAR_TAPS}; i ++ ) lit += step( sc.z, apxShadowDepth( map, sc.xy + rot * apxDiscF[ i ] * ( 1.7 / mapSize.x ) ) );
		return lit / ${FAR_TAPS}.0;
	}
	float apxEdge( vec3 sc ) { vec2 e = abs( sc.xy - 0.5 ); return smoothstep( 0.44, 0.495, max( e.x, e.y ) ); }
	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
		if ( shadowRadius >= 0.0 ) return getShadowStock( shadowMap, shadowMapSize, shadowIntensity, shadowBias, shadowRadius, shadowCoord );
		vec3 sc = shadowCoord.xyz / shadowCoord.w;
		sc.z += shadowBias;
		vec2 slope = apxSlope( sc );
		#ifndef APX_NOSKIP
		if ( ! apxLit ) return 0.0;
		#endif
		float fade = apxEdge( sc ); // the map ends: fade to lit instead of a hard line across the ground
		if ( fade >= 1.0 || sc.z > 1.0 ) return 1.0;
		return mix( 1.0, mix( apxSoftShadow( shadowMap, shadowMapSize, - shadowRadius, sc, slope ), 1.0, fade ), shadowIntensity );
	}
	#if NUM_DIR_LIGHT_SHADOWS > 1
	// near cascade (the sun's own map) blending into the far cascade at its border
	float apxSunShadow( vec4 c0, vec4 c1 ) {
		DirectionalLightShadow s0 = directionalLightShadows[ 0 ], s1 = directionalLightShadows[ 1 ];
		vec3 a = c0.xyz / c0.w; a.z += s0.shadowBias;
		vec3 b = c1.xyz / c1.w; b.z += s1.shadowBias;
		vec2 slopeA = apxSlope( a );
		#ifndef APX_NOSKIP
		if ( ! apxLit ) return 0.0;
		#endif
		float t = a.z > 1.0 ? 1.0 : apxEdge( a );
		float near = 1.0, far = 1.0;
		if ( t < 1.0 ) near = apxSoftShadow( directionalShadowMap[ 0 ], s0.shadowMapSize, - s0.shadowRadius, a, slopeA );
		if ( t > 0.0 ) {
			float f = apxEdge( b );
			if ( f < 1.0 && b.z <= 1.0 ) far = mix( apxFarShadow( directionalShadowMap[ 1 ], s1.shadowMapSize, b ), 1.0, f );
		}
		return mix( 1.0, mix( near, far, t ), s0.shadowIntensity );
	}
	#endif
`;

let installed = false;
export function installSoftShadows() {
  if (installed) return;
  installed = true;
  const C = THREE.ShaderChunk;
  // keep the stock filter under another name, then define ours after it
  const head = 'float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {';
  const tail = 'vec2 cubeToUV(';
  let src = C.shadowmap_pars_fragment;
  if (!src.includes(head) || !src.includes(tail)) { console.warn('shadows: unexpected three.js shadow chunk, soft shadows not installed'); return; }
  src = src.replace(head, head.replace('getShadow', 'getShadowStock')).replace(tail, PCSS + '\n\t' + tail);
  C.shadowmap_pars_fragment = src;
  // the sun (light 0) reads both cascades; the black carrier light (light 1) is skipped
  const line = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \][^\n]*\n/;
  const re = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const a = C.lights_fragment_begin.indexOf('for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {'), b = C.lights_fragment_begin.indexOf('#pragma unroll_loop_end', a);
  let loop = a >= 0 && b > a ? C.lights_fragment_begin.slice(a, b) : '';
  const m = loop.match(line);
  if (!m || !loop.includes(re)) { console.warn('shadows: unexpected three.js light loop, cascades not installed'); return; }
  loop = loop.replace(line, `
		apxLit = ! ( dot( geometryNormal, directLight.direction ) <= 0.0 );
		#ifdef USE_CLEARCOAT
			apxLit = apxLit || ! ( dot( geometryClearcoatNormal, directLight.direction ) <= 0.0 );
		#endif
		#if UNROLLED_LOOP_INDEX == 0 && NUM_DIR_LIGHT_SHADOWS > 1
		if ( directionalLightShadow.shadowRadius < 0.0 && directionalLightShadows[ 1 ].shadowRadius < 0.0 ) {
			directLight.color *= ( directLight.visible && receiveShadow ) ? apxSunShadow( vDirectionalShadowCoord[ 0 ], vDirectionalShadowCoord[ 1 ] ) : 1.0;
		} else {
			${m[0].trim()}
		}
		#else
		if ( directLight.color.r + directLight.color.g + directLight.color.b > 0.0 ) {
			${m[0].trim()}
		}
		#endif
`).replace(re, `if ( directLight.color.r + directLight.color.g + directLight.color.b > 0.0 ) {
			${re}
		}
		apxLit = true;`);
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, a) + loop + C.lights_fragment_begin.slice(b);
}
installSoftShadows();

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _t = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// Move a light's target onto its own texel grid (so the shadow edges do not swim as it follows
// the car) and put the light `dist` up the sun direction from there.
function place(light, target, dir, half, dist) {
  _z.copy(dir).normalize();
  _x.crossVectors(UP, _z).normalize();
  _y.crossVectors(_z, _x);
  const texel = (half * 2) / light.shadow.mapSize.x;
  const u = target.dot(_x), v = target.dot(_y);
  _t.copy(target).addScaledVector(_x, Math.round(u / texel) * texel - u).addScaledVector(_y, Math.round(v / texel) * texel - v);
  light.target.position.copy(_t);
  light.position.copy(_t).addScaledVector(_z, dist);
  light.target.updateMatrixWorld();
  light.updateMatrixWorld();
}

function frustum(light, half, near, far, size, softness) {
  const c = light.shadow.camera;
  c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = near; c.far = far;
  c.updateProjectionMatrix();
  if (light.shadow.mapSize.x !== size) { light.shadow.mapSize.set(size, size); light.shadow.map?.dispose(); light.shadow.map = null; }
  // penumbra: `softness` metres of blur per metre between occluder and ground, in map units
  light.shadow.radius = -(softness * (far - near)) / (half * 2);
}

// preset: { shadow: near map size, shadowHalf: near half-extent (m), far: far map size (0 = none), farEvery: frames between far redraws }
export function setupSunShadows(scene, sun, preset) {
  const dir = new THREE.Vector3(), target = new THREE.Vector3();
  let carrier = null, farAt = null;
  const FAR_HALF = 400, SOFT = 0.034;
  const s0 = { bias: sun.shadow.bias, normalBias: sun.shadow.normalBias };
  function configure(p) {
    preset = p;
    // (the near plane is far up the sun direction: a hill a kilometre away still shades the car at sunset)
    frustum(sun, p.shadowHalf, 100, 1100, p.shadow, SOFT);
    // bias: about 3 cm of the depth range, plus a normal offset of roughly a texel
    sun.shadow.bias = -(0.03 + (p.shadowHalf * 2 / p.shadow) * 0.6) / 1000; // (coarser maps need more, or round things like tyres band)
    sun.shadow.normalBias = Math.max(0.02, (p.shadowHalf * 2 / p.shadow) * 1.2);
    if (p.far && !carrier) {
      carrier = new THREE.DirectionalLight(0x000000, 1); // contributes no light, only its shadow map
      carrier.castShadow = true;
      carrier.shadow.autoUpdate = false;
      scene.add(carrier, carrier.target);
    } else if (!p.far && carrier) { dropCarrier(); }
    if (carrier) {
      frustum(carrier, FAR_HALF, 200, 2200, p.far, SOFT * 1.6);
      carrier.shadow.bias = -0.0005;
      carrier.shadow.normalBias = 0.5;
      farAt = null;
    }
  }
  function dropCarrier() {
    scene.remove(carrier, carrier.target);
    carrier.shadow.map?.dispose(); carrier.dispose();
    carrier = null;
  }
  configure(preset);
  return {
    configure,
    get carrier() { return carrier; },
    // call after world.followSun(): reads where the world put the sun, then snaps both cascades
    update(frameNo) {
      dir.copy(sun.position).sub(sun.target.position);
      if (dir.lengthSq() < 1e-6) return;
      target.copy(sun.target.position);
      place(sun, target, dir, preset.shadowHalf, 800);
      if (!carrier) return;
      // the wide map is static scenery for all practical purposes: redraw it every few frames,
      // and at once when the view has jumped (a camera cut, a reset to the track)
      const jumped = !farAt || farAt.distanceToSquared(target) > 120 * 120;
      if (jumped || frameNo % preset.farEvery === 0) {
        place(carrier, target, dir, FAR_HALF, 1100);
        carrier.shadow.needsUpdate = true;
        (farAt || (farAt = new THREE.Vector3())).copy(target);
      }
    },
    dispose() {
      if (carrier) dropCarrier();
      sun.shadow.bias = s0.bias; sun.shadow.normalBias = s0.normalBias; sun.shadow.radius = 1;
    },
  };
}
