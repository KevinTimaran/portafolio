import * as THREE from 'three';
import { behindView, coastDistance, randomSequence, smoothstep } from './coast.js';
import { NOISE_GLSL } from './glsl.js';

// Short, dry arctic grass: tufts of a few blades, packed near the camera and thinning out with
// distance, bending with the wind in the vertex shader. One draw call; past its reach the ground's
// own grass color (same noise, so the same patches) carries the plateau to the cliffs.

const BLADES = 7;
const COUNT = { high: 12000, medium: 6000, low: 2600 };
/** How far the blades reach from the viewpoint, in meters. The terrain darkens its ground inside. */
export const GRASS_REACH = 22;

/**
 * One tuft: blades of a single tapered triangle (short grass seen from a few meters needs no more),
 * rooted around the center and leaning outward. `position` is each blade's vector from its root for
 * a 1 m tall tuft; `aRoot` (meters) and `aAcross` (half-width at the root) are not scaled.
 */
function createTuftGeometry(random) {
  const blades = [], roots = [], across = [], blade = [], normals = [];
  for (let b = 0; b < BLADES; b++) {
    const angle = b / BLADES * Math.PI * 2 + random() * .9;
    const ox = Math.cos(angle), oz = Math.sin(angle);
    const root = .02 + random() * .07;
    const lean = .15 + random() * .35;
    const height = .55 + random() * .45;
    const halfWidth = .005 + random() * .004;
    const facing = angle + Math.PI / 2 + (random() - .5) * .8;
    const fx = Math.cos(facing), fz = Math.sin(facing);
    // Lit like a lawn: mostly up, a little toward the side the blade faces.
    const n = new THREE.Vector3(-fz * .35, 1, fx * .35).normalize();
    const seed = random();
    blades.push(0, 0, 0, 0, 0, 0, ox * lean * height, height, oz * lean * height);
    for (let v = 0; v < 3; v++) { roots.push(ox * root, oz * root); blade.push(v === 2 ? 1 : 0, seed); normals.push(n.x, n.y, n.z); }
    across.push(-fx * halfWidth, -fz * halfWidth, fx * halfWidth, fz * halfWidth, 0, 0);
  }
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(blades, 3));
  geometry.setAttribute('aRoot', new THREE.Float32BufferAttribute(roots, 2));
  geometry.setAttribute('aAcross', new THREE.Float32BufferAttribute(across, 2));
  geometry.setAttribute('aBlade', new THREE.Float32BufferAttribute(blade, 2));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

/** True when (x, z) lies in a round area or on a turned rectangle (a rug). */
function covers(area, x, z) {
  const dx = x - area.x, dz = z - area.z;
  if ('radius' in area) return Math.hypot(dx, dz) < area.radius;
  const c = Math.cos(area.angle), s = Math.sin(area.angle);
  return Math.abs(dx * c - dz * s) < area.length / 2 + .1 && Math.abs(dx * s + dz * c) < area.depth / 2 + .05;
}

/**
 * `avoid` keeps the grass out of round areas (`radius`) and of rugs (`length` × `depth`, turned by
 * `angle` like an object's rotation.y), with a small margin for the fringes.
 * @param {{ quality?: 'high' | 'medium' | 'low', heightAt: (x: number, z: number) => number,
 *   viewpoint?: THREE.Vector2,
 *   avoid?: ({ x: number, z: number, radius: number } | { x: number, z: number, angle: number, length: number, depth: number })[],
 *   fire: THREE.Vector2, windDir: THREE.Vector2, reducedMotion?: boolean }} options
 */
export function createGrass({ quality = 'high', heightAt, viewpoint = new THREE.Vector2(0, 5.2), avoid = [], fire, windDir, reducedMotion = false }) {
  const count = COUNT[quality] ?? COUNT.high;
  const random = randomSequence(90210);
  const geometry = createTuftGeometry(random);
  const offsets = new Float32Array(count * 4);
  const shapes = new Float32Array(count * 3);
  let placed = 0;
  for (let guard = 0; placed < count && guard < count * 25; guard++) {
    // Polar samples around the viewpoint: many close by, fewer far away. Nothing behind the camera.
    const a = random() * Math.PI * 2;
    const r = .4 + GRASS_REACH * Math.pow(random(), 1.35);
    const x = viewpoint.x + Math.sin(a) * r, z = viewpoint.y - Math.cos(a) * r;
    if (behindView(x, z, .3)) continue;
    const coast = coastDistance(x, z);
    if (coast < .5) continue;
    const fromFire = Math.hypot(x - fire.x, z - fire.y);
    if (fromFire < 1.25 || avoid.some(area => covers(area, x, z))) continue;
    // Trampled around the fire: fewer and shorter tufts. Cropped by the wind near the edge.
    const trampled = smoothstep(3.4, 1.4, fromFire);
    if (random() < trampled * .6) continue;
    let height = .06 + Math.pow(random(), 1.8) * .17;
    height *= (1 - trampled * .6) * (.45 + .55 * Math.min(1, coast / 2.5));
    height *= 1 - smoothstep(GRASS_REACH * .72, GRASS_REACH, r);
    if (height < .015) continue;
    offsets.set([x, heightAt(x, z) - .01, z, random() * Math.PI * 2], placed * 4);
    shapes.set([height, .8 + random() * .5, random()], placed * 3);
    placed++;
  }
  geometry.setAttribute('iOffset', new THREE.InstancedBufferAttribute(offsets, 4));
  geometry.setAttribute('iShape', new THREE.InstancedBufferAttribute(shapes, 3));
  geometry.instanceCount = placed;

  const uniforms = {
    uTime: { value: 0 },
    uWindDir: { value: windDir },
    uGust: { value: 1 },
    uWindScale: { value: reducedMotion ? .3 : 1 },
  };
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 iOffset;
        attribute vec3 iShape;
        attribute vec2 aRoot;
        attribute vec2 aAcross;
        attribute vec2 aBlade;
        uniform float uTime;
        uniform vec2 uWindDir;
        uniform float uGust;
        uniform float uWindScale;
        varying vec3 vGrassColor;
        ${NOISE_GLSL}`)
      .replace('#include <beginnormal_vertex>', `
        float gc = cos(iOffset.w), gs = sin(iOffset.w);
        mat2 grot = mat2(gc, gs, -gs, gc);
        vec3 objectNormal = normal;
        objectNormal.xz = grot * objectNormal.xz;`)
      .replace('#include <begin_vertex>', `
        vec3 spine = position * iShape.x;
        spine.xz = grot * (spine.xz + aRoot);
        // Wider blades farther away, so the distant grass covers its pixels instead of shimmering.
        vec2 side = grot * aAcross * iShape.y * (1. + distance(iOffset.xz, cameraPosition.xz) * .1);
        vec3 transformed = iOffset.xyz + spine + vec3(side.x, 0., side.y);
        // Wind: gusts that travel across the plateau, plus a quick flutter of each blade.
        float t = aBlade.x;
        float wave = .5 + .5 * sin(dot(iOffset.xz, uWindDir) * .5 - uTime * 2.3 + aBlade.y * .6);
        float flutter = sin(uTime * 7.3 + aBlade.y * 37. + iOffset.x * 2.1) * .1;
        float bend = (uGust * (.35 + .65 * wave) * .55 + flutter) * uWindScale * t * t;
        transformed.xz += uWindDir * bend * iShape.x;
        transformed.y -= bend * bend * iShape.x * .4;
        // The ground's grass colors at this spot (same noise as the terrain): dark at the root,
        // pale dry tips that catch the light.
        vec3 tip = mix(vec3(.13, .19, .065), vec3(.27, .27, .12), smoothstep(.3, .7, fbm3(iOffset.xz * .07)));
        tip = mix(tip, vec3(.07, .12, .045), smoothstep(.6, .85, vnoise(iOffset.xz * .23 + 9.)) * .55);
        vGrassColor = mix(tip * .3, tip * (1.05 + .4 * iShape.z), t);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGrassColor;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vGrassColor;')
      // Both faces of a blade are lit the same (three would flip the normal on the back face).
      .replace('#include <normal_fragment_begin>', `
        float faceDirection = gl_FrontFacing ? 1. : -1.;
        vec3 normal = normalize(vNormal);
        vec3 nonPerturbedNormal = normal;`);
  };
  material.customProgramCacheKey = () => 'grimsey-grass';

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Hierba';
  mesh.frustumCulled = false;
  mesh.receiveShadow = quality === 'high';
  return {
    mesh,
    update(time, gust) { uniforms.uTime.value = time; uniforms.uGust.value = gust; },
    /** Keeps only a fraction of the tufts (they are in random order, so the density drops evenly). */
    setDensity(fraction) { geometry.instanceCount = Math.floor(placed * fraction); },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
