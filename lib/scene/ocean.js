import * as THREE from 'three';
import { SEA_LEVEL, behindView } from './coast.js';
import { COAST_GLSL, NOISE_GLSL } from './glsl.js';
import { SKY_GLSL } from './aurora.js';

// The North Atlantic at night: a dark swell from the west, small wind waves, the aurora and the stars
// mirrored in the water, and foam where the swell breaks against the cliffs. One draw call: the
// reflection is the sky function evaluated in the reflected direction, not a second render pass.

// Swell (direction x, z, steepness, wavelength in meters). The shortest waves live in the fragment shader.
const SWELL = [[1, .28, .13, 38], [.82, .56, .11, 23], [1, -.22, .09, 14]];

const CENTER = { x: 10, z: -30 };

/**
 * A disc of rings around the bay: dense near the cliffs, coarse toward the horizon. Triangles
 * entirely behind the visitor's view are left out.
 */
function radialGrid(segments, maxRadius) {
  const radii = [0];
  for (let r = 0; r < maxRadius;) { r = Math.min(maxRadius, r + 1 + r * .04); radii.push(r); }
  const positions = [0, 0, 0];
  for (let ring = 1; ring < radii.length; ring++) {
    const offset = ring % 2 ? .5 : 0;
    for (let s = 0; s < segments; s++) {
      const a = (s + offset) / segments * Math.PI * 2;
      positions.push(Math.cos(a) * radii[ring], 0, Math.sin(a) * radii[ring]);
    }
  }
  const indices = [];
  const hidden = k => behindView(positions[k * 3] + CENTER.x, positions[k * 3 + 2] + CENTER.z, 10);
  const triangle = (a, b, c) => { if (!(hidden(a) && hidden(b) && hidden(c))) indices.push(a, b, c); };
  for (let s = 0; s < segments; s++) triangle(0, 1 + (s + 1) % segments, 1 + s);
  for (let ring = 1; ring < radii.length - 1; ring++) {
    const a0 = 1 + (ring - 1) * segments, b0 = 1 + ring * segments;
    for (let s = 0; s < segments; s++) {
      const a = a0 + s, a1 = a0 + (s + 1) % segments, b = b0 + s, b1 = b0 + (s + 1) % segments;
      triangle(a, a1, b);
      triangle(a1, b1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

const vertexShader = /* glsl */ `
  #define PI 3.14159265
  uniform float uWaveTime;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vCrest;
  const vec4 SWELL[3] = vec4[3](${SWELL.map(w => `vec4(${w.map(v => v.toFixed(3)).join(', ')})`).join(', ')});

  vec3 gerstner(vec4 w, vec2 p, float t, float fade, inout vec3 tangent, inout vec3 binormal) {
    float k = 2. * PI / w.w;
    float c = sqrt(9.8 / k);
    vec2 d = normalize(w.xy);
    float f = k * (dot(d, p) - c * t);
    float s = w.z * fade;
    float a = s / k;
    float sf = sin(f), cf = cos(f);
    tangent += vec3(-d.x * d.x * s * sf, d.x * s * cf, -d.x * d.y * s * sf);
    binormal += vec3(-d.x * d.y * s * sf, d.y * s * cf, -d.y * d.y * s * sf);
    return vec3(d.x * a * cf, a * sf, d.y * a * cf);
  }

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    float fade = 1. - smoothstep(220., 700., distance(world.xz, cameraPosition.xz));
    vec3 tangent = vec3(1., 0., 0.), binormal = vec3(0., 0., 1.), offset = vec3(0.);
    for (int i = 0; i < SWELL_COUNT; i++) offset += gerstner(SWELL[i], world.xz, uWaveTime, fade, tangent, binormal);
    world.xyz += offset;
    vCrest = offset.y;
    vNormalW = normalize(cross(binormal, tangent));
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  #define PI 3.14159265
  uniform float uWaveTime;
  uniform vec3 uFogColor;
  uniform float uFogDensity;
  uniform vec3 uAmbient;
  uniform vec4 uLaunch;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vCrest;
  ${NOISE_GLSL}
  ${COAST_GLSL}
  ${SKY_GLSL}

  // Wind waves too short for the mesh: a few directional sines with analytic slopes. Each one fades
  // out where a pixel covers a good part of its wavelength, so the distant sea does not sparkle.
  vec2 ripples(vec2 p, float t, float footprint) {
    const vec3 R[5] = vec3[5](vec3(.94, .34, 8.5), vec3(.71, .71, 4.7), vec3(.99, -.12, 2.6), vec3(.34, .94, 1.6), vec3(.87, -.5, .9));
    vec2 g = vec2(0.);
    for (int i = 0; i < 5; i++) {
      float k = 2. * PI / R[i].z;
      float keep = 1. - smoothstep(.1, .4, footprint / R[i].z);
      g += R[i].xy * .05 * keep * cos(k * dot(R[i].xy, p) - sqrt(9.8 * k) * t + float(i) * 1.7);
    }
    return g;
  }

  void main() {
    vec3 toCamera = cameraPosition - vWorld;
    float dist = length(toCamera);
    vec3 V = toCamera / dist;
    float footprint = max(length(dFdx(vWorld.xz)), length(dFdy(vWorld.xz)));
    vec2 g = ripples(vWorld.xz, uWaveTime, footprint);
    vec3 N = normalize(normalize(vNormalW) + vec3(-g.x, 0., -g.y));
    float fresnel = .02 + .98 * pow(1. - max(dot(N, V), 0.), 5.);
    vec3 R = reflect(-V, N);
    R.y = abs(R.y);
    vec3 reflection = skyColor(R, .35, .04);
    vec3 body = vec3(.002, .008, .013) + uAmbient * .02;
    body += vec3(0., .035, .03) * smoothstep(.2, 1., vCrest) * (.4 + uActivity);
    vec3 color = mix(body, reflection, fresnel);

    // Foam where the swell breaks against the cliffs, and a few whitecaps in open water.
    float coast = coastDistance(vWorld.xz);
    float near = smoothstep(-9., -.6, coast);
    float foam = 0.;
    if (near > 0.) {
      float surge = .5 + .5 * sin(coast * 1.15 + uWaveTime * 1.5 + vnoise(vWorld.xz * .12) * 6.);
      float n = fbm3(vWorld.xz * .45 + vec2(uWaveTime * .21, -uWaveTime * .13));
      foam = near * smoothstep(.42, .72, n * (.55 + .65 * surge) + near * .32);
    }
    foam += smoothstep(.55, 1.1, vCrest) * smoothstep(.58, .82, vnoise(vWorld.xz * .25 + uWaveTime * .08)) * .45 * (1. - near);
    foam = clamp(foam, 0., 1.) * (1. - smoothstep(300., 700., dist));
    // Foam is a rough white surface: it shows the aurora's light, not its reflection.
    color = mix(color, vec3(.55, .66, .68) * (uAmbient * 2.2 + .05), foam * .85);

    // A rocket launch mirrored in the water: a sharp glitter where the waves turn the reflection
    // toward the flame, and a broad warm sheen around it.
    if (uLaunch.w > 0.) {
      float toward = max(dot(R, normalize(uLaunch.xyz - vWorld)), 0.);
      color += vec3(1., .6, .28) * uLaunch.w * fresnel * (pow(toward, 900.) * 3. + pow(toward, 40.) * .06);
    }

    color = mix(color, uFogColor, 1. - exp(-uFogDensity * uFogDensity * dist * dist));
    gl_FragColor = vec4(color, 1.);
  }
`;

export function createOcean({ quality = 'high', skyUniforms, coastField, fog, launch = { value: new THREE.Vector4() }, reducedMotion = false }) {
  const segments = { high: 128, medium: 96, low: 64 }[quality] ?? 128;
  const geometry = radialGrid(segments, 1650);
  const uniforms = {
    ...skyUniforms,
    uWaveTime: { value: 0 },
    uCoastTex: { value: coastField.texture },
    uCoastBounds: { value: coastField.bounds },
    uCoastRange: { value: coastField.range },
    uFogColor: { value: fog.color },
    uFogDensity: { value: fog.density },
    uAmbient: { value: new THREE.Color(.05, .12, .1) },
    uLaunch: launch,
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    // The reflection is blurred by the waves: the two lower curtains are enough there.
    defines: { SWELL_COUNT: quality === 'high' ? 3 : 2, AURORA_LAYERS: 2 },
    vertexShader,
    fragmentShader,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Mar';
  // Centered on the bay, where the sea is seen up close; drawn after the land so the hidden parts cost little.
  mesh.position.set(CENTER.x, SEA_LEVEL, CENTER.z);
  mesh.renderOrder = 1;
  mesh.frustumCulled = false;
  return {
    mesh,
    uniforms,
    update(time) { uniforms.uWaveTime.value = reducedMotion ? time * .2 : time; },
    dispose() { geometry.dispose(); material.dispose(); coastField.texture.dispose(); },
  };
}
