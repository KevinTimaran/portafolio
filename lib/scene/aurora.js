import * as THREE from 'three';
import { NOISE_GLSL } from './glsl.js';

// Night sky over Grímsey: a near-black dome, dense stars, a faint Milky Way and the aurora borealis.
// The same GLSL function colors the dome and the sea's reflection (ocean.js), so the aurora shows in
// the water without rendering the scene a second time. The aurora hangs over the north (-Z, beyond
// the bay) and reaches the zenith, so it fills the sky when the visitor looks up.
//
// The curtains' shapes (where their lower edge is, how bright each stretch is, the rays) depend only
// on the direction along the horizon and on time. They are worked out once per frame into a small
// texture, one row per curtain, and every sky and sea pixel just reads it: the noise runs a few
// thousand times per frame instead of dozens of times per pixel.

const AZ_RANGE = 2.4;        // radians either side of north covered by the curtains
const SAMPLES = 4096;        // texels across that range: about two screen pixels each at 1080p
// Each curtain: base elevation and tilt of its lower edge, noise seed, speed, sideways offset.
const CURTAINS = [
  [.08, .02, 1.3, 1, 0],
  [.2, -.07, 4.1, .92, .9],
  [.36, .09, 7.7, 1.08, -1.1],
];

const vec = values => `vec4(${values.map(v => v.toFixed(3)).join(', ')})`;

const shapeShader = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  ${NOISE_GLSL}
  const vec4 CURTAIN[3] = vec4[3](${CURTAINS.map(c => vec(c.slice(0, 4))).join(', ')});
  const float OFFSET[3] = float[3](${CURTAINS.map(c => c[4].toFixed(3)).join(', ')});
  void main() {
    int row = int(min(floor(vUv.y * 3.), 2.));
    vec4 c = CURTAIN[row];
    float az = (vUv.x * 2. - 1.) * ${AZ_RANGE.toFixed(2)} + OFFSET[row];
    float t = uTime * c.w, seed = c.z;
    // The lower edge snakes, folds and curls; where it folds it is seen edge-on and glows more.
    float phase = az * 4.3 + t * .05 + seed * 2.1 + sin(az * 1.7 - t * .03 + seed) * 2.;
    float edge = c.x + az * c.y
      + (fbm3(vec2(az * 1.2 + seed, t * .015 + seed)) - .5) * .2
      + sin(phase) * .022
      + (vnoise(vec2(az * 15. + seed, t * .1)) - .5) * .01;
    float along = .12 + .88 * smoothstep(.28, .75, fbm3(vec2(az * 2.4 - t * .02 + seed * 3.1, seed * 2.7 + t * .01)));
    float fold = pow(abs(cos(phase)), 6.);
    // Rays follow the folds of the edge and reach different heights.
    float rx = az * 120. + edge * 500. + seed * 9.1;
    float rays = vnoise(vec2(rx, t * .22 + seed)) * .65 + vnoise(vec2(rx * .33 + 5., t * .08 + seed)) * .35;
    gl_FragColor = vec4(edge, along * (1. + fold * .8), rays, 1.);
  }
`;

export const SKY_GLSL = /* glsl */ `
uniform float uTime;
uniform float uActivity;
uniform vec3 uHorizon;
uniform sampler2D uAuroraShape;

// One curtain seen from below (angles in radians): green that fades upward from its lower edge, taller
// where the rays are, faint violet tops, and a thin magenta fringe at the edge when the display surges.
vec3 auroraCurtain(float az, float elev, float row, float soft) {
  vec4 shape = texture2D(uAuroraShape, vec2(clamp(az / ${(2 * AZ_RANGE).toFixed(2)} + .5, 0., 1.), (row + .5) / 3.));
  float h = elev - shape.x;
  if (h < -.012) return vec3(0.);
  float hh = max(h, 0.);
  float rays = mix(shape.z, .5, soft * 12.);
  float lower = smoothstep(-.006 - soft, .008 + soft, h);
  vec3 color = vec3(.05, .62, .25) * exp(-hh * mix(34., 9., rays * rays)) * (.35 + rays);
  color += vec3(.16, .035, .28) * exp(-hh * 3.5) * smoothstep(.03, .14, h) * rays * .5;
  color += vec3(.9, .1, .5) * exp(-hh * 200.) * .35 * smoothstep(.85, 1.2, uActivity);
  return color * lower * shape.y;
}

vec3 aurora(float az, float elev, float soft) {
  // The display hangs over the north, beyond the bay, and fades toward east and west; overhead it spreads.
  float mask = max(1. - smoothstep(1.1, 2.3, abs(az)), smoothstep(.6, 1.2, elev) * .6);
  if (mask <= 0.) return vec3(0.);
  // Arcs at different distances: the farthest hangs lowest; the others cross the sky at an angle.
  vec3 a = auroraCurtain(az, elev, 0., soft);
  a += auroraCurtain(az, elev, 1., soft) * .7;
#if AURORA_LAYERS > 2
  a += auroraCurtain(az, elev, 2., soft) * .5;
#endif
  // A faint diffuse glow around the curtains.
  a += vec3(.004, .026, .016) * exp(-pow((elev - .12) * 5., 2.)) * (.6 + .4 * vnoise(vec2(az * 2. + 3., uTime * .04)));
  return a * mask * uActivity;
}

// soft blurs the aurora (in radians) for the reflection on the rough sea.
vec3 skyColor(vec3 dir, float starAmount, float soft) {
  vec3 d = normalize(dir);
  float elev = asin(clamp(d.y, -1., 1.));
  float az = atan(d.x, -d.z);
  vec3 sky = mix(uHorizon, vec3(.0012, .0025, .0075), smoothstep(0., 1., elev));
  // Milky Way: a faint band along a tilted great circle, broken by dust lanes.
  float band = exp(-pow(dot(d, normalize(vec3(.42, .62, .66))) / .17, 2.));
  if (band > .01) sky += vec3(.035, .036, .05) * band * smoothstep(.35, .8, vnoise3(d * 7.) * .6 + vnoise3(d * 17.) * .4);
  vec3 aur = aurora(az, elev, soft);
  // Stars of several sizes and colors, more of them inside the Milky Way, dimmed by the aurora.
  if (starAmount > 0. && elev > .02) {
    vec3 cell = floor(d * 420.);
    float h = hash13(cell);
    float star = step(.9935 - band * .006, h) * smoothstep(.36, 0., length(fract(d * 420.) - .5 - (hash13(cell + 7.) - .5) * .4));
    star *= (.35 + .65 * hash13(cell + 3.)) * (.65 + .35 * sin(uTime * (1. + h * 4.) + h * 60.));
    star *= smoothstep(.02, .14, elev) * starAmount;
    vec3 tint = mix(vec3(.8, .86, 1.), vec3(1., .9, .75), hash13(cell + 11.));
    sky += tint * star * (1. - clamp(dot(aur, vec3(.5)) * 1.6, 0., .85)) * 1.5;
  }
  sky += aur;
  // Sea haze along the horizon, in the fog's color so the sea and the sky meet without a seam.
  return mix(sky, uHorizon + aur * .7, 1. - smoothstep(-.02, .035, elev));
}
`;

/** Uniforms shared by the sky dome and the sea (same objects, so one update moves both). */
export function createSkyUniforms(horizon) {
  return { uTime: { value: 0 }, uActivity: { value: .8 }, uHorizon: { value: horizon }, uAuroraShape: { value: null } };
}

/** How strong the aurora is at a given time: slow swells, calm spells and an occasional surge. */
export function auroraActivity(t) {
  const slow = Math.sin(t * .045) * .5 + Math.sin(t * .11 + 1.3) * .3 + Math.sin(t * .023 + 4.1) * .2;
  const surge = Math.pow(Math.max(0, Math.sin(t * .031 + 2)), 6) * .5;
  return THREE.MathUtils.clamp(.66 + slow * .3 + surge, .3, 1.3);
}

/**
 * The sky dome. `uniforms` come from createSkyUniforms; the curtains' shape texture is drawn into
 * `uniforms.uAuroraShape` by `update`, once per frame, before the scene is rendered.
 */
export function createAurora({ quality = 'high', uniforms }) {
  const target = new THREE.WebGLRenderTarget(SAMPLES, CURTAINS.length, {
    type: THREE.HalfFloatType,
    magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  uniforms.uAuroraShape.value = target.texture;
  const shapeMaterial = new THREE.ShaderMaterial({
    uniforms: { uTime: uniforms.uTime },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: shapeShader,
    depthTest: false,
    depthWrite: false,
  });
  const quadGeometry = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(quadGeometry, shapeMaterial);
  quad.frustumCulled = false;
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Big enough to enclose the whole sea; the camera's far plane reaches past it.
  const geometry = new THREE.SphereGeometry(1700, 48, 24);
  const material = new THREE.ShaderMaterial({
    uniforms,
    defines: { AURORA_LAYERS: quality === 'low' ? 2 : 3 },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */ `
      ${NOISE_GLSL}
      ${SKY_GLSL}
      varying vec3 vWorld;
      void main() { gl_FragColor = vec4(skyColor(vWorld - cameraPosition, 1., 0.), 1.); }`,
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Cielo y aurora boreal';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return {
    mesh,
    /** Redraws the curtains' shape texture for the current `uTime`. */
    update(renderer) {
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(quad, quadCamera);
      renderer.setRenderTarget(previous);
    },
    dispose() {
      geometry.dispose(); material.dispose();
      quadGeometry.dispose(); shapeMaterial.dispose(); target.dispose();
    },
  };
}
