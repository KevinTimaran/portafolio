import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAUNCH_GLOW_GLSL } from './glsl.js';

// A small launch complex on the hill at the north tip: a concrete pad, a lattice service tower,
// lightning masts with red aviation lights and floodlights on a rocket about 19 m tall. Every few
// minutes the rocket lifts off: the flame lights the hill, the cliffs and the sea, a ground cloud rolls
// out of the flame trench toward the sea, and the rocket climbs and pitches north over the water,
// leaving a trail that drifts away with the wind. Later the next rocket rises from the pad.
//
// Solid parts are real (light) geometry, so they look right from any angle; the flame, the glows and
// the smoke are camera-facing quads with procedural textures (no image files). The flame lights the
// terrain and the sea through a shared uniform (`launch`) instead of a real light, so the rest of the
// scene pays nothing for it.

/** Where the pad stands (world x, z): the top of the hill, about 90 m from the camp. */
export const PAD = { x: -14, z: -85 };
const DECK = 1.2;                         // height of the deck above the hilltop
const FIRST = 30, PERIOD = 180;           // first ignition 30 s after the scene starts, then every 3 minutes
const COUNTDOWN = 15, LIFTOFF = 2.2, BURN = 22, TRAIL = 9.5, ROLLOUT = [90, 112];
const FLIGHT_DIR = new THREE.Vector2(.33, -1).normalize();   // north and a little east, over the sea
const SMOKE = { high: 220, medium: 140, low: 70 };
const FAR = 1300;                         // beyond this the flame is drawn at this distance, scaled to match

function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

/** Altitude and pitch-over of the climb: slow off the pad, then faster, bending toward FLIGHT_DIR. */
function climb(tau) {
  const t = Math.max(0, tau);
  const h = 1.4 * t * t + .4 * t * t * t;
  const over = Math.max(0, h - 30);
  return { h, d: over * over / 700, tilt: Math.atan(2 * over / 700) };
}

/** The nozzle's position (pad-local) τ seconds after liftoff. */
function nozzleAt(tau, out = new THREE.Vector3()) {
  const { h, d } = climb(tau);
  return out.set(FLIGHT_DIR.x * d, DECK + .3 + h, FLIGHT_DIR.y * d);
}

/** Steel lattice for the service tower: verticals, rungs and X braces; transparent between them. */
function latticeTexture() {
  const [c, ctx] = canvas(128, 512);
  ctx.strokeStyle = '#c8ccd2'; ctx.lineCap = 'square';
  ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(5, 512); ctx.moveTo(123, 0); ctx.lineTo(123, 512); ctx.stroke();
  ctx.lineWidth = 5;
  for (let y = 0; y <= 512; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, y); ctx.lineTo(123, y + 64); ctx.moveTo(123, y); ctx.lineTo(5, y + 64); ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(1, 3); texture.anisotropy = 4;
  return texture;
}

/** The deck: concrete slabs, a painted circle, the flame trench toward the sea, scorch marks, the hatch. */
function deckTexture() {
  const S = 512; const [c, ctx] = canvas(S, S);
  ctx.fillStyle = '#8b877f'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = `rgba(${Math.random() < .5 ? '40,38,35' : '200,196,188'},${Math.random() * .12})`;
    ctx.fillRect(Math.random() * S, Math.random() * S, 2, 2);
  }
  ctx.strokeStyle = 'rgba(55,53,49,.5)'; ctx.lineWidth = 2;
  for (let p = 64; p < S; p += 64) { ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, S); ctx.moveTo(0, p); ctx.lineTo(S, p); ctx.stroke(); }
  const scorch = ctx.createRadialGradient(S * .68, S / 2, 10, S * .68, S / 2, S * .34);
  scorch.addColorStop(0, 'rgba(20,16,12,.85)'); scorch.addColorStop(1, 'rgba(20,16,12,0)');
  ctx.fillStyle = scorch; ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = 'rgba(232,228,216,.7)'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(S / 2, S / 2, S * .3, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#100f0e'; ctx.fillRect(S * .6, S * .42, S * .4, S * .16);       // flame trench, toward +x
  for (let x = S * .6; x < S; x += 18) {                                            // hazard stripes on its edges
    for (const y of [S * .385, S * .58]) {
      ctx.fillStyle = '#d9b02b'; ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x + 9, y); ctx.lineTo(x + 15, y + 18); ctx.lineTo(x + 6, y + 18); ctx.fill();
    }
  }
  ctx.strokeStyle = '#2a2826'; ctx.lineWidth = 6; ctx.strokeRect(S * .44, S * .44, S * .12, S * .12);   // elevator hatch
  const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return texture;
}

/**
 * Four cumulus-like puffs in a 2×2 atlas for the smoke: overlapping balls, each shaded as a sphere
 * lit from above (red channel), so the cloud reads as a volume; alpha is the puff's outline.
 */
function puffAtlas() {
  const C = 128, S = C * 2;
  const [c, ctx] = canvas(S, S);
  const img = ctx.createImageData(S, S);
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const L = [-.35, -.75, .56];
  for (let cell = 0; cell < 4; cell++) {
    const ox = (cell % 2) * C, oy = Math.floor(cell / 2) * C;
    const blobs = Array.from({ length: 11 }, (_, i) => {
      const r = C * (.13 + rand() * .14), a = rand() * Math.PI * 2, d = i === 0 ? 0 : C * (.06 + rand() * .2);
      return [C / 2 + Math.cos(a) * d, C * .55 + Math.sin(a) * d * .75, r];
    });
    const grid = Array.from({ length: 17 * 17 }, rand);
    const noise = (x, y) => {
      const gx = x / C * 16, gy = y / C * 16, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
      const at = (i, j) => grid[Math.min(16, iy + j) * 17 + Math.min(16, ix + i)];
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return (at(0, 0) * (1 - sx) + at(1, 0) * sx) * (1 - sy) + (at(0, 1) * (1 - sx) + at(1, 1) * sx) * sy;
    };
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
      let weight = 0, light = 0, cover = 0;
      for (const [bx, by, br] of blobs) {
        const dx = (x - bx) / br, dy = (y - by) / br, d2 = dx * dx + dy * dy;
        if (d2 >= 1) continue;
        const nz = Math.sqrt(1 - d2), w = (1 - d2) * (1 - d2);
        weight += w; light += w * Math.max(0, dx * L[0] + dy * L[1] + nz * L[2]);
        cover = Math.max(cover, 1 - Math.pow(d2, 2.5));
      }
      const n = noise(x, y) * .6 + noise(x * 2.3, y * 2.3) * .4;
      const p = ((oy + y) * S + ox + x) * 4;
      img.data[p] = Math.min(255, (.2 + .8 * Math.pow(weight ? light / weight : 0, .85) * (.8 + .4 * n)) * 255);
      img.data[p + 1] = img.data[p + 2] = img.data[p];
      img.data[p + 3] = Math.min(1, cover * (.75 + .5 * n)) * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

/** Gives a geometry one flat color per vertex (the rocket's white, black and metal parts share a material). */
function painted(geometry, hex) {
  const color = new THREE.Color(hex), count = geometry.attributes.position.count, data = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) color.toArray(data, i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(data, 3));
  return geometry;
}

/** A two-stage rocket about 19 m tall, origin at the bottom of the engine bell. */
function rocketGeometry() {
  const ogive = Array.from({ length: 12 }, (_, i) => {
    const t = i / 11; return new THREE.Vector2(.95 * Math.sqrt(Math.max(0, 1 - t * t)) * (1 - t * .1), t * 3.3);
  });
  const parts = [
    painted(new THREE.CylinderGeometry(.32, .62, .9, 20).translate(0, .45, 0), '#3d3834'),        // engine bell
    painted(new THREE.CylinderGeometry(.9, .9, 11, 36).translate(0, 6.4, 0), '#e9e8e3'),         // first stage
    painted(new THREE.CylinderGeometry(.92, .92, 1.3, 36).translate(0, 12.55, 0), '#1c1d20'),    // interstage
    painted(new THREE.CylinderGeometry(.9, .9, 2.8, 36).translate(0, 14.6, 0), '#e9e8e3'),       // second stage
    painted(new THREE.CylinderGeometry(.97, .93, .22, 36).translate(0, 16.1, 0), '#1c1d20'),     // fairing ring
    painted(new THREE.LatheGeometry(ogive, 36).translate(0, 16.2, 0), '#ecebe6'),               // payload fairing
    ...[0, 1, 2, 3].map(k => painted(new THREE.BoxGeometry(.07, 1.6, .6).translate(.93, 1.6, 0).rotateY(k * Math.PI / 2 + .4), '#1c1d20')),
  ].map(g => g.toNonIndexed());
  const geometry = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  return geometry;
}

/**
 * Lights a standard material with the floodlights (uFlood: xyz position, w strength) and the
 * launch flame, both added as emission: no light is added to the scene.
 */
function withPadLights(material, uniforms, floodGain) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;\nvarying vec3 vWorldNormal;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWorldPos = (modelMatrix * vec4(transformed, 1.)).xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        uniform vec4 uLaunch;
        uniform vec4 uFlood;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        ${LAUNCH_GLOW_GLSL}
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .95, .86) * uFlood.w * ${floodGain.toFixed(2)}
          * max(dot(normalize(vWorldNormal), normalize(uFlood.xyz - vWorldPos)), 0.);`);
  };
  material.customProgramCacheKey = () => `launchpad-${floodGain}`;
  return material;
}

const flameVertex = /* glsl */ `
  attribute vec2 aCorner;
  attribute float aKind;
  uniform vec3 uNozzle;
  uniform vec3 uAxis;
  uniform vec3 uSize;       // flame width, flame length, halo size (m)
  varying vec2 vUv;
  varying float vKind;
  void main() {
    vUv = aCorner + .5;
    vKind = aKind;
    vec4 nozzle = viewMatrix * vec4(uNozzle, 1.);
    if (aKind < .5) {
      // The glow: a square facing the camera, centered on the nozzle.
      nozzle.xy += aCorner * uSize.z;
      gl_Position = projectionMatrix * nozzle;
    } else {
      // The exhaust: from the nozzle backward along the rocket's axis, as wide as the plume.
      vec3 down = normalize(mat3(viewMatrix) * -uAxis);
      vec3 side = normalize(cross(down, vec3(0., 0., 1.)));
      vec3 p = nozzle.xyz + down * (aCorner.y + .5) * uSize.y + side * aCorner.x * uSize.x;
      gl_Position = projectionMatrix * vec4(p, 1.);
    }
  }
`;

const flameFragment = /* glsl */ `
  uniform float uTime;
  uniform float uPower;
  varying vec2 vUv;
  varying float vKind;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y);
  }
  void main() {
    if (vKind < .5) {
      float r = length(vUv - .5) * 2.;
      float glow = exp(-r * r * 5.) * .55 + exp(-r * 14.) * .9;
      gl_FragColor = vec4(vec3(1., .6, .28) * glow * uPower, 1.);
      return;
    }
    float x = (vUv.x - .5) * 2., y = vUv.y;              // across the plume, and from the nozzle (0) to the tail (1)
    float flicker = noise(vec2(x * 3., y * 7. - uTime * 26.)) * .6 + noise(vec2(x * 7., y * 15. - uTime * 41.)) * .4;
    float width = mix(.42, .2, y) * (.85 + .35 * flicker);
    float body = exp(-pow(x / width, 2.)) * (1. - smoothstep(.25, 1., y + flicker * .2));
    float core = exp(-pow(x / (width * .38), 2.)) * (1. - smoothstep(.05, .55, y));
    vec3 color = vec3(1., .42, .1) * body * 1.5 + vec3(1., .88, .62) * core * 3.2;
    gl_FragColor = vec4(color * uPower * smoothstep(0., .04, y), 1.);
  }
`;

const smokeVertex = /* glsl */ `
  attribute vec3 aOrigin;
  attribute vec3 aVelocity;
  attribute vec3 aTime;       // birth (scene time), life (s), which of the four puffs (4: a soft wisp)
  attribute vec4 aSize;       // start size, end size, spin, opacity
  attribute vec4 aTint;       // color, how much the flame lights it
  uniform float uTime;
  uniform vec2 uDrift;        // wind displacement per second (m)
  uniform vec4 uLaunch;
  uniform vec4 uFlood;
  uniform float uFogDensity;
  varying vec2 vUv;
  varying vec4 vTint;
  varying float vAlpha;
  varying float vHeat;
  varying float vFlood;
  varying float vFog;
  varying float vCell;
  varying float vErode;
  void main() {
    float age = uTime - aTime.x;
    if (age < 0. || age > aTime.y) { gl_Position = vec4(2., 2., 2., 1.); return; }
    float t = age / aTime.y;
    // Thrown out fast, slowed by the air, carried downwind (more higher up), slowly rising while warm.
    vec3 p = aOrigin + aVelocity * (1. - exp(-1.1 * age)) / 1.1;
    p.xz += uDrift * age * (1. + max(p.y, 0.) * .015);
    p.y += age * .3;
    float size = mix(aSize.x, aSize.y, 1. - (1. - t) * (1. - t));
    vec4 world = modelMatrix * vec4(p, 1.);
    vec4 view = viewMatrix * world;
    float a = aSize.z * age;
    view.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * size;
    gl_Position = projectionMatrix * view;
    vUv = uv;
    vTint = aTint;
    vCell = aTime.z;
    // Dense when fresh, thinning all its life: it never hangs as a solid wall in front of the view.
    vAlpha = aSize.w * smoothstep(0., .05, t) * pow(1. - t, 1.5);
    vErode = t * .85;
    float d = distance(world.xyz, uLaunch.xyz);
    vHeat = aTint.w * uLaunch.w * .75 / (1. + d * d * .02);
    vec3 toFlood = world.xyz - uFlood.xyz;
    vFlood = uFlood.w * .3 / (1. + dot(toFlood, toFlood) * .004);
    // Haze near the ground, clear air higher up.
    float dist = length(view.xyz);
    vFog = (1. - exp(-uFogDensity * uFogDensity * dist * dist)) * (1. - smoothstep(40., 300., world.y));
  }
`;

const smokeFragment = /* glsl */ `
  uniform sampler2D uPuffs;
  uniform vec3 uFogColor;
  uniform vec3 uAmbient;
  varying vec2 vUv;
  varying vec4 vTint;
  varying float vAlpha;
  varying float vHeat;
  varying float vFlood;
  varying float vFog;
  varying float vCell;
  varying float vErode;
  void main() {
    float shade, cover;
    if (vCell > 3.5) {
      // A wisp of vapor: no outline of its own, just a soft round haze.
      cover = 1. - smoothstep(0., 1., length(vUv - .5) * 2.);
      cover *= cover;
      shade = .75;
    } else {
      vec2 cell = vec2(mod(vCell, 2.), floor(vCell / 2.));
      vec4 puff = texture2D(uPuffs, (vUv + cell) * .5);
      shade = puff.r;
      cover = puff.a;
    }
    // Dark at night, its tops catching a little of the aurora; white where the floodlights reach it;
    // lit warm from below by the flame.
    vec3 color = vTint.rgb * (.4 + .6 * shade) + uAmbient * shade * .6
      + vec3(1., .95, .86) * vFlood * (.35 + .65 * shade)
      + vec3(1., .46, .15) * vHeat * (.3 + .7 * (1. - shade));
    color = mix(color, uFogColor, vFog);
    // Dissipating: the thin edges go first, then the puff breaks up into wisps and is gone.
    gl_FragColor = vec4(color, clamp((cover - vErode) / (1. - vErode), 0., 1.) * vAlpha);
  }
`;

const lightsVertex = /* glsl */ `
  attribute vec3 color;
  attribute vec2 aLight;      // size (m), blink phase (negative: a floodlight)
  uniform float uTime;
  uniform float uFlood;
  uniform float uScale;
  uniform float uBlink;
  varying vec3 vColor;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * view;
    float on = aLight.y < 0. ? uFlood : mix(1., step(.6, fract(uTime / 1.6 + aLight.y)) * .85 + .15, uBlink);
    vColor = color * on;
    gl_PointSize = clamp(aLight.x * uScale / -view.z, 2., 40.);
  }
`;

const lightsFragment = /* glsl */ `
  varying vec3 vColor;
  void main() {
    float d = length(gl_PointCoord - .5) * 2.;
    gl_FragColor = vec4(vColor * (exp(-d * d * 5.) * .7 + exp(-d * 16.) * 1.4), 1.);
  }
`;

/**
 * @param {{ quality?: 'high' | 'medium' | 'low', heightAt: (x: number, z: number) => number,
 *   camera: THREE.Camera, windDir: THREE.Vector2, launch: { value: THREE.Vector4 },
 *   ambient: { value: THREE.Color }, fog: THREE.FogExp2, reducedMotion?: boolean, onLaunch?: () => void }} options
 */
export function createLaunchpad({ quality = 'high', heightAt, camera, windDir, launch, ambient, fog, reducedMotion = false, onLaunch }) {
  const group = new THREE.Group(); group.name = 'Plataforma de lanzamiento';
  group.position.set(PAD.x, heightAt(PAD.x, PAD.z), PAD.z);
  const owned = [];
  const own = item => { owned.push(item); return item; };
  const flood = { value: new THREE.Vector4() };
  const padUniforms = { uLaunch: launch, uFlood: flood };

  // From the camp the pad is seen looking north-west: the tower stands behind the rocket, a little left.
  const toCamp = new THREE.Vector2(-PAD.x, 5.2 - PAD.z).normalize();
  const behind = toCamp.clone().negate(), left = new THREE.Vector2(-toCamp.y, toCamp.x);
  const floodPos = toCamp.clone().multiplyScalar(14).addScaledVector(left, -6);
  flood.value.set(PAD.x + floodPos.x, group.position.y + 10, PAD.z + floodPos.y, .6);

  // ---- the pad: a sunken octagon of concrete with the deck on top
  const concrete = own(withPadLights(new THREE.MeshStandardMaterial({ color: '#77746d', roughness: .92 }), padUniforms, .25));
  const padGeometry = own(new THREE.CylinderGeometry(8, 9.4, DECK + 1.5, 8, 1, true).rotateY(Math.PI / 8).translate(0, (DECK - 1.5) / 2, 0));
  const deckGeometry = own(new THREE.CircleGeometry(8, 8).rotateX(-Math.PI / 2).rotateY(Math.PI / 8).translate(0, DECK, 0));
  const deckMaterial = own(withPadLights(new THREE.MeshStandardMaterial({ map: own(deckTexture()), roughness: .95 }), padUniforms, .25));
  group.add(new THREE.Mesh(padGeometry, concrete), new THREE.Mesh(deckGeometry, deckMaterial));

  // ---- steel: the lattice tower with its swing arm, the masts and the launch mount
  const steel = own(withPadLights(new THREE.MeshStandardMaterial({ map: own(latticeTexture()), alphaTest: .5, color: '#6d7075', roughness: .6, metalness: .5, side: THREE.DoubleSide }), padUniforms, .5));
  const towerXZ = behind.clone().multiplyScalar(2.6).addScaledVector(left, 2.4);
  const tower = new THREE.Mesh(own(new THREE.BoxGeometry(2.4, 23, 2.4).translate(towerXZ.x, DECK + 11.5, towerXZ.y)), steel);
  const armPivot = new THREE.Group();
  armPivot.position.set(towerXZ.x, DECK + 15.5, towerXZ.y);
  const armLength = towerXZ.length() - .9;
  const arm = new THREE.Mesh(own(new THREE.BoxGeometry(.5, .45, armLength).translate(0, 0, armLength / 2)), steel);
  const armRest = Math.atan2(-towerXZ.x, -towerXZ.y);       // pointing at the rocket
  armPivot.rotation.y = armRest;
  armPivot.add(arm);
  const mastMaterial = own(withPadLights(new THREE.MeshStandardMaterial({ color: '#55585c', roughness: .7 }), padUniforms, .3));
  const masts = [[.9, 27], [-2.3, 27], [2.6, 9], [-.8, 9], [1.7, 9]];
  const mastParts = masts.map(([a, h]) => {
    const r = h > 20 ? 10.5 : 9.2;
    return new THREE.CylinderGeometry(.12, .2, h, 8).translate(Math.cos(a) * r, h / 2, Math.sin(a) * r).toNonIndexed();
  });
  mastParts.push(new THREE.CylinderGeometry(1.4, 1.6, .3, 16).translate(0, DECK + .15, 0).toNonIndexed());   // launch mount
  const mastGeometry = own(mergeGeometries(mastParts));
  mastParts.forEach(g => g.dispose());
  group.add(tower, armPivot, new THREE.Mesh(mastGeometry, mastMaterial));

  // ---- the rocket, washed by the floodlights from the camp's side
  const rocketMaterial = own(withPadLights(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .05 }), padUniforms, 1.1));
  const rocket = new THREE.Mesh(own(rocketGeometry()), rocketMaterial);
  rocket.name = 'Cohete';
  group.add(rocket);

  // ---- red aviation lights on the masts and the tower, white heads on the floodlight poles
  const lightPositions = [], lightColors = [], lightData = [];
  masts.forEach(([a, h], i) => {
    const r = h > 20 ? 10.5 : 9.2;
    lightPositions.push(Math.cos(a) * r, h + .3, Math.sin(a) * r);
    if (h > 20) { lightColors.push(2.6, .35, .25); lightData.push(1.6, i * .37); }
    else { lightColors.push(2.2, 2.1, 1.9); lightData.push(1.8, -1); }
  });
  lightPositions.push(towerXZ.x, DECK + 23.4, towerXZ.y); lightColors.push(2.6, .35, .25); lightData.push(1.3, .5);
  const lightGeometry = own(new THREE.BufferGeometry());
  lightGeometry.setAttribute('position', new THREE.Float32BufferAttribute(lightPositions, 3));
  lightGeometry.setAttribute('color', new THREE.Float32BufferAttribute(lightColors, 3));
  lightGeometry.setAttribute('aLight', new THREE.Float32BufferAttribute(lightData, 2));
  const lightUniforms = { uTime: { value: 0 }, uFlood: { value: .7 }, uScale: { value: Math.min(window.innerHeight, 1200) * 1.2 }, uBlink: { value: reducedMotion ? 0 : 1 } };
  const lights = new THREE.Points(lightGeometry, own(new THREE.ShaderMaterial({
    uniforms: lightUniforms, vertexShader: lightsVertex, fragmentShader: lightsFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })));
  lights.frustumCulled = false;
  group.add(lights);

  // ---- the flame and its glow (one mesh, two quads), drawn in world space
  const flameGeometry = own(new THREE.BufferGeometry());
  const corners = [-.5, -.5, .5, -.5, .5, .5, -.5, -.5, .5, .5, -.5, .5];
  flameGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Array(36).fill(0), 3));
  flameGeometry.setAttribute('aCorner', new THREE.Float32BufferAttribute([...corners, ...corners], 2));
  flameGeometry.setAttribute('aKind', new THREE.Float32BufferAttribute([...new Array(6).fill(0), ...new Array(6).fill(1)], 1));
  const flameUniforms = {
    uNozzle: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(0, 1, 0) },
    uSize: { value: new THREE.Vector3() }, uTime: { value: 0 }, uPower: { value: 0 },
  };
  const flame = new THREE.Mesh(flameGeometry, own(new THREE.ShaderMaterial({
    uniforms: flameUniforms, vertexShader: flameVertex, fragmentShader: flameFragment,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })));
  flame.frustumCulled = false;
  flame.renderOrder = 6;
  flame.visible = false;
  group.add(flame);   // its vertex shader works in world space, so the group's transform does not matter

  // ---- smoke: instanced puffs whose whole motion runs in the vertex shader
  const count = SMOKE[quality] ?? SMOKE.high;
  const quad = new THREE.PlaneGeometry(1, 1);
  const smokeGeometry = own(new THREE.InstancedBufferGeometry());
  smokeGeometry.index = quad.index;
  smokeGeometry.setAttribute('position', quad.attributes.position);
  smokeGeometry.setAttribute('uv', quad.attributes.uv);
  const fields = { aOrigin: 3, aVelocity: 3, aTime: 3, aSize: 4, aTint: 4 };
  const source = {}, attributes = {};
  for (const [name, size] of Object.entries(fields)) {
    source[name] = new Float32Array(count * size);
    attributes[name] = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size);
    attributes[name].setUsage(THREE.DynamicDrawUsage);
    smokeGeometry.setAttribute(name, attributes[name]);
  }
  smokeGeometry.instanceCount = count;
  const drift = new THREE.Vector2();
  const smokeUniforms = {
    uTime: { value: 0 }, uDrift: { value: drift }, uLaunch: launch, uFlood: flood, uFogDensity: { value: fog.density },
    uPuffs: { value: own(puffAtlas()) }, uFogColor: { value: fog.color }, uAmbient: ambient,
  };
  const smoke = new THREE.Mesh(smokeGeometry, own(new THREE.ShaderMaterial({
    uniforms: smokeUniforms, vertexShader: smokeVertex, fragmentShader: smokeFragment,
    transparent: true, depthWrite: false,
  })));
  smoke.frustumCulled = false;
  smoke.renderOrder = 5;
  smoke.visible = false;
  group.add(smoke);

  // ---- the launch schedule
  const random = (() => { let s = 4711; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  let ignition = -Infinity;            // the current (or last) ignition time
  let next = FIRST;                    // the next one to schedule
  let clock = 0;                       // the scene time of the last update
  let smokeUntil = -Infinity;
  let heard = -Infinity;               // the ignition whose sound was already started
  let active = count;                  // puffs per launch: half of them once the device struggles
  const put = (i, origin, velocity, birth, life, size0, size1, tint, opacity = 1, cell = i % 4) => {
    source.aOrigin.set(origin, i * 3); source.aVelocity.set(velocity, i * 3);
    source.aTime.set([birth, life, cell], i * 3); source.aSize.set([size0, size1, (random() - .5) * .12, opacity], i * 4);
    source.aTint.set(tint, i * 4);
  };

  // The climb measured along its length (a point every 0.02 s), to lay the trail out evenly.
  const climbPath = [];
  {
    const a = nozzleAt(0), b = new THREE.Vector3();
    for (let tau = 0, length = 0; tau <= TRAIL + 1e-6; tau += .02) {
      length += a.distanceTo(nozzleAt(tau, b)); a.copy(b); climbPath.push(tau, length);
    }
  }
  /** How long after liftoff the rocket has flown `along` meters. */
  const tauAlong = along => {
    let lo = 0, hi = climbPath.length / 2 - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (climbPath[mid * 2 + 1] < along) lo = mid + 1; else hi = mid; }
    return climbPath[lo * 2];
  };

  /** Fills every puff of the coming launch: venting, the ground cloud, the cloud at the base, the trail. */
  function schedule(t0) {
    const vents = Math.round(active * .06), ground = Math.round(active * .4), base = Math.round(active * .12);
    const trail = active - vents - ground - base, last = Math.max(1, trail - 1);
    // A puff every 6 m or so: the whole climb on high quality, its lower part with fewer puffs.
    const trailLength = Math.min(climbPath[climbPath.length - 1], trail * 6);
    const lift = t0 + LIFTOFF;
    const away = Math.atan2(-toCamp.y, -toCamp.x);
    for (let i = 0; i < count; i++) {
      if (i >= active) put(i, [0, 0, 0], [0, 0, 0], -1e9, 0, 1, 1, [0, 0, 0, 0], 0);   // left out: never drawn
      else if (i < vents) {
        // Oxygen boiling off during the countdown: thin vapor spilling out under the interstage,
        // sinking along the rocket and gone within a few seconds.
        const a = random() * Math.PI * 2, out = 1 + random();
        put(i, [Math.cos(a) * .95, DECK + 12 + random() * 1.5, Math.sin(a) * .95], [Math.cos(a) * out, -.8 - random() * .8, Math.sin(a) * out],
          t0 - 12 + random() * 11.5, 3 + random() * 2, 1.2, 5 + random() * 3, [.42, .45, .48, 0], .3, 4);
      } else if (i < vents + ground) {
        // Out of the flame trench toward the sea, rolling along the ground and climbing.
        const k = i - vents;
        put(i, [3.5, DECK + .6, (random() - .5) * 2], [8 + random() * 10, 1 + random() * 3.5, (random() - .5) * 8],
          t0 + .2 + Math.pow(k / ground, 1.4) * 8, 20 + random() * 10, 3 + random() * 2, 10 + random() * 8, [.085, .09, .095, 1]);
      } else if (i < vents + ground + base) {
        // Boiling up around the base, leaving the flame itself in view from the camp.
        const a = away + (random() - .5) * 4.4, r = 2 + random() * 3;
        put(i, [Math.cos(a) * r, DECK + .5 + random() * 2, Math.sin(a) * r], [Math.cos(a) * (2 + random() * 4), 2 + random() * 3, Math.sin(a) * (2 + random() * 4)],
          t0 + .6 + random() * 4, 16 + random() * 8, 3, 8 + random() * 5, [.09, .095, .1, 1]);
      } else {
        // The trail, left behind along the climb: closer puffs low down, each one overlapping the next
        // so it reads as one column, spreading as it ages and fading out higher up.
        const q = i - vents - ground - base;
        const along = trailLength * Math.pow(q / last, 1.3);
        const gap = trailLength * (Math.pow((q + 1) / last, 1.3) - Math.pow(q / last, 1.3));
        const size = Math.max(3.5, gap * 2.4), tau = tauAlong(along), at = nozzleAt(tau);
        put(i, [at.x + (random() - .5) * gap * .3, at.y - 1, at.z + (random() - .5) * gap * .3], [(random() - .5) * 1.2, -1.5, (random() - .5) * 1.2],
          lift + tau, 24 + random() * 12, size, size * 1.8 + 5, [.1, .105, .11, 1], 1 - .7 * THREE.MathUtils.smoothstep(along / trailLength, .45, 1));
      }
    }
    smokeUntil = t0 + 50;   // the last trail puffs are gone about 48 s after ignition
    sortSmoke(true);
  }

  const order = Array.from({ length: count }, (_, i) => i);
  const depth = new Float32Array(count);
  const cameraLocal = new THREE.Vector3();
  let sortCountdown = 0;
  /** Draws far puffs first, so the blending stays right as the cloud spreads (every few frames). */
  function sortSmoke(force = false) {
    if (!force && --sortCountdown > 0) return;
    sortCountdown = 6;
    cameraLocal.copy(camera.position).sub(group.position);
    const time = smokeUniforms.uTime.value;
    for (let i = 0; i < count; i++) {
      const age = Math.max(0, time - source.aTime[i * 3]), s = (1 - Math.exp(-1.1 * age)) / 1.1;
      const x = source.aOrigin[i * 3] + source.aVelocity[i * 3] * s + drift.x * age;
      const y = source.aOrigin[i * 3 + 1] + source.aVelocity[i * 3 + 1] * s + age * .3;
      const z = source.aOrigin[i * 3 + 2] + source.aVelocity[i * 3 + 2] * s + drift.y * age;
      depth[i] = (x - cameraLocal.x) ** 2 + (y - cameraLocal.y) ** 2 + (z - cameraLocal.z) ** 2;
    }
    order.sort((a, b) => depth[b] - depth[a]);
    for (const [name, size] of Object.entries(fields)) {
      const from = source[name], to = attributes[name].array;
      order.forEach((k, i) => { for (let c = 0; c < size; c++) to[i * size + c] = from[k * size + c]; });
      attributes[name].needsUpdate = true;
    }
  }

  const nozzle = new THREE.Vector3(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const focusPoint = new THREE.Vector3();
  let focusWeight = 0;
  const rest = () => { rocket.position.set(0, DECK + .3, 0); rocket.quaternion.identity(); rocket.visible = true; };
  rest();

  return {
    group,
    update(time) {
      clock = time;
      lightUniforms.uTime.value = time;
      smokeUniforms.uTime.value = time;
      flameUniforms.uTime.value = time;
      if (reducedMotion) return;

      if (time >= next - COUNTDOWN) { ignition = next; next += PERIOD; schedule(ignition); }
      const s = time - ignition;
      if (s >= 0 && heard !== ignition) { heard = ignition; onLaunch?.(); }
      // The floodlights come up for the countdown and stay on through the flight.
      const floodTarget = s >= -COUNTDOWN && s < 40 ? 1 : .6;
      flood.value.w += (floodTarget - flood.value.w) * .02;
      lightUniforms.uFlood.value = flood.value.w;
      // The swing arm moves away from the rocket before ignition and comes back for the next one.
      const armOpen = THREE.MathUtils.clamp((s + 9) / 4, 0, 1) * (1 - THREE.MathUtils.clamp((s - ROLLOUT[1]) / 6, 0, 1));
      armPivot.rotation.y = armRest + armOpen * 1.25;

      let power = 0;
      if (s >= 0 && s < LIFTOFF + BURN) {
        // Ignition, then the climb; the engine cuts off at the end of the burn.
        const tau = s - LIFTOFF;
        power = Math.min(1, s / .35) * (1 - THREE.MathUtils.clamp((tau - BURN + 1.5) / 1.5, 0, 1));
        power *= .92 + Math.sin(time * 37) * .05 + Math.sin(time * 23) * .04;
        if (tau < 0) rest();
        else {
          const { tilt } = climb(tau);
          axis.set(FLIGHT_DIR.x * Math.sin(tilt), Math.cos(tilt), FLIGHT_DIR.y * Math.sin(tilt));
          rocket.position.copy(nozzleAt(tau));
          rocket.quaternion.setFromUnitVectors(up, axis);
          rocket.visible = tau < 13;
        }
      } else if (s >= ROLLOUT[0] && s < ROLLOUT[1]) {
        // The next rocket rises from the elevator under the deck.
        const k = (s - ROLLOUT[0]) / (ROLLOUT[1] - ROLLOUT[0]);
        rest();
        rocket.position.y = DECK + .3 - 20 * (1 - (k * k * (3 - 2 * k)));
      } else if (s >= LIFTOFF + BURN && s < ROLLOUT[0]) {
        rocket.visible = false;
      } else rest();

      // The flame and its light. Far away, it is drawn nearer and smaller, so it keeps its size on screen.
      flame.visible = power > 0;
      if (flame.visible) {
        if (s < LIFTOFF) axis.set(0, 1, 0);
        nozzle.copy(rocket.position).add(group.position);
        const away = nozzle.distanceTo(camera.position), k = away > FAR ? FAR / away : 1;
        flameUniforms.uNozzle.value.copy(camera.position).lerp(nozzle, k);
        flameUniforms.uAxis.value.copy(axis);
        // Right after ignition the exhaust strikes the deck: short; once clear of the pad, long.
        const clear = THREE.MathUtils.clamp((rocket.position.y - DECK - .3) / 12, 0, 1);
        flameUniforms.uSize.value.set(2.6 * k, (6 + clear * 16) * k, (34 - clear * 8) * k);
        flameUniforms.uPower.value = power;
        launch.value.set(nozzle.x, nozzle.y, nozzle.z, power * 6);
      } else launch.value.w = 0;

      // Where a visitor's eye goes: the rocket, from liftoff until it is a point over the sea.
      const tau = s - LIFTOFF;
      focusWeight = s < 0 ? 0 : THREE.MathUtils.clamp((tau - .3) / 2.5, 0, 1) * (1 - THREE.MathUtils.clamp((tau - 14) / 5, 0, 1));
      if (focusWeight > 0) focusPoint.copy(rocket.position).addScaledVector(axis, 8).add(group.position);

      // The wind carries the smoke (and the trail) away to the east.
      drift.copy(windDir).multiplyScalar(1.6);
      smoke.visible = time < smokeUntil;   // no draw call while there is no smoke
      if (smoke.visible) sortSmoke();
    },
    /** The rocket's position while it is worth looking at, and how much (0 to 1). */
    focus() { return { point: focusPoint, weight: focusWeight }; },
    /**
     * What the pad is doing at the last update: counting down to the next ignition (seconds left,
     * out of `period`), or flying (seconds since ignition). Null when there are no launches.
     */
    status() {
      if (reducedMotion) return null;
      const s = clock - ignition;
      if (s >= 0 && s < LIFTOFF + BURN) return { phase: 'flight', seconds: s };
      return { phase: 'countdown', seconds: Math.max(0, (clock < ignition ? ignition : next) - clock), period: PERIOD };
    },
    /** When the device struggles, the next launches use half the smoke. */
    setDetail(level) { if (level === 'low') active = Math.ceil(count / 2); },
    dispose() {
      owned.forEach(item => item.dispose());
      quad.dispose();
    },
  };
}
