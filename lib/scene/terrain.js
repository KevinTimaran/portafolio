import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEA_LEVEL, behindView, coastDistance, coastNormal, fbm2, hash2, noise2, randomSequence, smoothstep } from './coast.js';
import { LAUNCH_GLOW_GLSL, NOISE_GLSL } from './glsl.js';

// The ground of the north tip of Grímsey: a treeless grass plateau that ends abruptly in basalt
// cliffs. One watertight mesh: a height field whose band of vertices just outside the coastline is
// folded down onto the shoreline, which turns it into a real vertical wall instead of stretched slopes.

/** Flat ground around the camp (fire, book, radio and phone). */
const CAMP = { x: 0, z: 1.5, radius: 4.6 };
const EDGE = 5;              // the last meters of grass slope down toward the edge…
const DROP = 2.2;            // …by this much
const BAND = 6.5;            // grid-space width folded into the cliff face
const FOOT = SEA_LEVEL - 3.5;

const DETAIL = {
  high: { base: .45, slope: .028, cap: 1.7, talus: 260, stones: 60, stackRocks: 14 },
  medium: { base: .6, slope: .04, cap: 2.2, talus: 170, stones: 40, stackRocks: 10 },
  low: { base: .85, slope: .055, cap: 3, talus: 90, stones: 24, stackRocks: 6 },
};

/** Height of the grass plateau at (x, z). `d` is the distance to the coast (positive on land). */
function plateauHeight(x, z, d = coastDistance(x, z)) {
  const camp = smoothstep(CAMP.radius, CAMP.radius + 6, Math.hypot(x - CAMP.x, z - CAMP.z));
  const rolling = (fbm2(x * .028 + 11, z * .028 + 5, 3) - .5) * 2.4 + (noise2(x * .13 + 2, z * .13 + 9) - .5) * .4;
  const west = smoothstep(-6, -40, x) * 1.6;
  const hill = smoothstep(-58, -82, z) * (1 - smoothstep(-96, -112, z)) * 2.6;
  let h = (rolling + west + hill) * camp + (noise2(x * 1.9, z * 1.9) - .5) * .025 * (1 - camp);
  if (d < EDGE) h -= Math.pow(1 - Math.max(0, d) / EDGE, 2) * DROP;
  return h;
}

/**
 * Grid coordinates: dense around `focus`, capped at `cap` within 80 m (where the cliffs are seen),
 * and much coarser beyond, where only the land's silhouette matters.
 */
function axis(min, max, focus, { base, slope, cap }) {
  const step = s => {
    const far = Math.abs(s - focus);
    return far < 80 ? Math.min(cap, base + slope * far) : Math.min(6, cap + (far - 80) * .08);
  };
  const coords = [focus];
  for (let s = focus; s > min;) { s = Math.max(min, s - step(s)); coords.unshift(s); }
  for (let s = focus; s < max;) { s = Math.min(max, s + step(s)); coords.push(s); }
  return coords;
}

function buildGround(detail) {
  const xs = axis(-95, 95, 0, detail);
  // Southward the grid stops where even the widest look-around never reaches (see behindView).
  const zs = axis(-125, 70, -10, detail);
  const nx = xs.length, nz = zs.length;
  const positions = new Float32Array(nx * nz * 3);
  const dist = new Float32Array(nx * nz);
  const n = { x: 0, z: 0 };
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = xs[i], z = zs[j], k = j * nx + i;
      // Deep in the wedge behind the view no triangle uses the vertex: skip the costly work.
      if (behindView(x, z, 12)) { dist[k] = 1; positions[k * 3] = x; positions[k * 3 + 2] = z; continue; }
      const d = coastDistance(x, z);
      dist[k] = d;
      let px = x, py, pz = z;
      if (d >= 0) py = plateauHeight(x, z, d);
      else if (d > -BAND) {
        // Project onto the shoreline (Newton steps on the distance field)…
        let cx = x, cz = z, cd = d;
        for (let it = 0; it < 3; it++) { coastNormal(cx, cz, n); cx -= n.x * cd; cz -= n.z * cd; cd = coastDistance(cx, cz); }
        coastNormal(cx, cz, n);
        // …then go down the face: basalt columns push out by different amounts, with a few ledges.
        const s = Math.min(1, -d / BAND);
        const top = plateauHeight(cx, cz, 0);
        const cell = hash2(Math.floor(cx / 1.4), Math.floor(cz / 1.4));
        const ledge = Math.sin(s * 9.4 + cell * 6.283) > .8 ? .35 : 0;
        const out = (.12 + cell * .6) * (.45 + .55 * s) + ledge;
        px = cx - n.x * out;
        pz = cz - n.z * out;
        py = top + (FOOT - top) * Math.pow(s, .92);
      } else py = FOOT - Math.min(12, (-d - BAND) * .5);
      positions[k * 3] = px; positions[k * 3 + 1] = py; positions[k * 3 + 2] = pz;
    }
  }
  // Skip the open sea far from any cliff, and split each quad along its shorter diagonal.
  const indices = [];
  const limit = -(BAND + 4);
  const length2 = (a, b) => {
    const dx = positions[a * 3] - positions[b * 3], dy = positions[a * 3 + 1] - positions[b * 3 + 1], dz = positions[a * 3 + 2] - positions[b * 3 + 2];
    return dx * dx + dy * dy + dz * dz;
  };
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, e = c + 1;
      if (Math.max(dist[a], dist[b], dist[c], dist[e]) < limit) continue;
      if ([a, b, c, e].every(k => behindView(positions[k * 3], positions[k * 3 + 2], 3))) continue;
      if (length2(a, e) < length2(b, c)) indices.push(a, c, e, a, e, b);
      else indices.push(a, c, b, b, c, e);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * A basalt block: an icosahedron with its corners pushed in and out. Faceted for the distant talus;
 * `smooth` (shared vertices, finer) for the stones around the fire, which are seen up close.
 */
export function createRockGeometry({ detail = 1, smooth = false } = {}) {
  let geometry = new THREE.IcosahedronGeometry(1, detail);
  geometry.deleteAttribute('uv');
  if (smooth) {
    geometry.deleteAttribute('normal');
    geometry = mergeVertices(geometry);
  }
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const lumps = smooth ? (noise2(x * 4.3 - 5, y * 4.3 + z * 3.1) - .5) * .16 : 0;
    const k = .78 + noise2(x * 1.7 + 3, z * 1.7 + y * 2.3) * .38 + lumps;
    p.setXYZ(i, x * k, y * k * .82, z * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A sea stack: an irregular basalt pillar, wider at the waterline, oval and leaning a little, with a
 * rough rounded top where some grass holds on. The column joints and grooves come from the material.
 */
function seaStack(random, cx, cz, radius, height) {
  const seed = random() * 100;
  const leanX = (random() - .5) * .3 * radius, leanZ = (random() - .5) * .3 * radius;
  const squash = .65 + random() * .3, turn = random() * Math.PI;
  const bottom = FOOT - 2;
  // Height of the top at a direction (c, s) and a fraction `rho` of the way to the rim.
  const roof = (c, s, rho) => SEA_LEVEL + height * (1 - .1 * rho * rho) * (.84 + .16 * noise2(c * 2.6 + seed, s * 2.6 + seed + rho));
  let geometry = new THREE.CylinderGeometry(1, 1, 1, 30, 14);
  geometry.deleteAttribute('uv');
  geometry.deleteAttribute('normal');
  geometry = mergeVertices(geometry);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), t = p.getY(i) + .5, z = p.getZ(i);
    const rho = Math.min(1, Math.hypot(x, z));
    const a = Math.atan2(z, x), c = Math.cos(a), s = Math.sin(a);
    // Radius: narrower toward the top, bulging and receding irregularly around and along the pillar.
    const tt = rho < .999 ? (t > .5 ? 1 : 0) : t;   // the caps take the height of their rim
    const r = radius * rho * (1 - .18 * Math.pow(tt, 1.4)) * (1 + (noise2(c * 2.3 + seed, s * 2.3 + tt * 2.4) - .5) * .6)
      * (1 + (noise2(c * 4 + seed, tt * 9 + s * 4) - .5) * .16);   // ledges and overhangs
    const y = rho < .999 ? (t > .5 ? roof(c, s, rho) : bottom) : bottom + t * (roof(c, s, 1) - bottom);
    const lx = r * c, lz = r * s * squash;
    p.setXYZ(i,
      cx + lx * Math.cos(turn) - lz * Math.sin(turn) + leanX * tt * tt,
      y,
      cz + lx * Math.sin(turn) + lz * Math.cos(turn) + leanZ * tt * tt);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** The three sea stacks off the tip (also used by the sea, for the foam around them). */
export const STACKS = [
  { x: 30, z: -46, radius: 4, height: 9 },
  { x: 52, z: -64, radius: 5, height: 12 },
  { x: 24, z: -76, radius: 3, height: 6.5 },
];

const TERRAIN_GLSL = /* glsl */ `
vec3 basaltColor(vec3 p, float up, inout float rough, inout float bump) {
  vec3 v = voronoi(p.xz * .8);                       // vertical columns ~1.3 m wide
  float id = v.z;
  float groove = 1. - smoothstep(0., .16, v.y - v.x);
  float joints = smoothstep(.88, .96, fract(p.y * (.3 + id * .22) + id * 7.13));
  vec3 col = mix(vec3(.052, .05, .048), vec3(.105, .096, .088), id);
  col *= .8 + .35 * vnoise(vec2(p.x + p.z, p.y) * 2.6);
  col *= 1. - groove * .5 - joints * .3;
  // Pale streaks left by the seabirds on the upper part of the cliff.
  float guano = smoothstep(.74, .9, vnoise(vec2(id * 37.1, p.y * .18))) * smoothstep(uSeaLevel + 3.5, uSeaLevel + 9., p.y);
  col = mix(col, vec3(.4, .4, .36), guano * .5);
  float wet = 1. - smoothstep(uSeaLevel + .3, uSeaLevel + 3., p.y);
  col *= 1. - wet * .5;
  bump = -(groove * .14 + joints * .05) * (1. - smoothstep(.62, .84, up));
  rough = mix(.9, .38, wet);
  return col;
}
vec3 terrainAlbedo(vec3 p, vec3 n, inout float rough, inout float bump) {
  float up = clamp(n.y, 0., 1.);
#ifdef GRASS_TOP
  vec3 rock = vec3(0.);
  if (up < .86) rock = basaltColor(p, up, rough, bump);
  vec3 grass = vec3(0.);
  if (up > .5) {
    vec3 dry = vec3(.27, .27, .12), green = vec3(.13, .19, .065), moss = vec3(.07, .12, .045), soil = vec3(.1, .078, .05);
    grass = mix(green, dry, smoothstep(.3, .7, fbm3(p.xz * .07)));
    grass = mix(grass, moss, smoothstep(.6, .85, vnoise(p.xz * .23 + 9.)) * .55);
    grass = mix(grass, soil, smoothstep(.72, .92, vnoise(p.xz * .9 + 4.)) * .4);
    grass *= .8 + .32 * vnoise(p.xz * 6.5);
    // Where the grass blades grow, the ground between them lies in their shade.
    grass *= mix(.55, 1., smoothstep(uGrassArea.z * .6, uGrassArea.z, distance(p.xz, uGrassArea.xy)));
    // The camp: trampled soil, and ash under the fire.
    float fire = length(p.xz - uFirePos);
    grass = mix(grass, soil * .85, smoothstep(3.6, 1.4, fire) * .6);
    grass = mix(grass, vec3(.03, .028, .026), smoothstep(1.3, .7, fire));
  }
  float flatness = smoothstep(.55, .8, up);
  rough = mix(rough, 1., flatness);
  bump *= 1. - flatness;
  return mix(rock, grass, flatness);
#else
  vec3 rock = basaltColor(p, up, rough, bump);
  return mix(rock, vec3(.06, .09, .04), smoothstep(.8, .97, up) * .45);
#endif
}
`;

// Bump mapping from the procedural height (same idea as three's bumpmap chunk).
const BUMP_GLSL = /* glsl */ `
{
  vec3 sigmaX = dFdx(-vViewPosition), sigmaY = dFdy(-vViewPosition);
  vec2 dH = vec2(dFdx(rockBump), dFdy(rockBump));
  vec3 r1 = cross(sigmaY, normal), r2 = cross(normal, sigmaX);
  float det = dot(sigmaX, r1) * faceDirection;
  normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2));
}
`;

/** Standard PBR material with the island's procedural surfaces: basalt walls, grass on top. */
function createBasaltMaterial({ grassTop = true, fireXZ = new THREE.Vector2(0, .7), grassArea = new THREE.Vector3(), launch = { value: new THREE.Vector4() } } = {}) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  const uniforms = { uSeaLevel: { value: SEA_LEVEL }, uFirePos: { value: fireXZ }, uGrassArea: { value: grassArea }, uLaunch: launch };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    if (grassTop) shader.defines = { ...shader.defines, GRASS_TOP: '' };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPos;\nvarying vec3 vWorldNormal;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 wp = vec4(transformed, 1.);
          vec3 wn = objectNormal;
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
            wn = mat3(instanceMatrix) * wn;
          #endif
          vWorldPos = (modelMatrix * wp).xyz;
          vWorldNormal = normalize(mat3(modelMatrix) * wn);
        }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        uniform float uSeaLevel;
        uniform vec2 uFirePos;
        uniform vec3 uGrassArea;
        uniform vec4 uLaunch;
        ${NOISE_GLSL}
        ${TERRAIN_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rockRough = 1.;
        float rockBump = 0.;
        diffuseColor.rgb = terrainAlbedo(vWorldPos, normalize(vWorldNormal), rockRough, rockBump);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rockRough;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${LAUNCH_GLOW_GLSL}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${BUMP_GLSL}`);
  };
  material.customProgramCacheKey = () => (grassTop ? 'grimsey-ground' : 'grimsey-rock');
  return material;
}

/**
 * Builds the plateau, the cliffs, the rocks at their foot and three sea stacks. `launch` carries the
 * light of a rocket launch on the hill at the tip (see launchpad.js), which reaches the cliffs too.
 */
export function createTerrain({ quality = 'high', fireXZ = new THREE.Vector2(0, .7), grassArea, launch } = {}) {
  const detail = DETAIL[quality] ?? DETAIL.high;
  const random = randomSequence(7331);
  const group = new THREE.Group();
  group.name = 'Punta norte de Grímsey';
  const groundMaterial = createBasaltMaterial({ grassTop: true, fireXZ, grassArea, launch });
  const rockMaterial = createBasaltMaterial({ grassTop: false, fireXZ, launch });


  // Fallen blocks at the foot of the cliffs and a few loose stones on the grass.
  const rockGeometry = createRockGeometry();
  const rocks = [];
  for (let guard = 0; rocks.length < detail.talus && guard < 60000; guard++) {
    const x = -95 + random() * 190, z = -125 + random() * 120;
    const d = coastDistance(x, z);
    if (d > -.7 || d < -5) continue;
    rocks.push([x, SEA_LEVEL - .6 + random() * 1.4, z, .5 + Math.pow(random(), 2) * 2.2]);
  }
  for (const stack of STACKS) {
    for (let i = 0; i < detail.stackRocks; i++) {
      const a = random() * Math.PI * 2, r = stack.radius + .3 + random() * 2.2;
      rocks.push([stack.x + Math.cos(a) * r, SEA_LEVEL - .5 + random() * 1.1, stack.z + Math.sin(a) * r, .4 + Math.pow(random(), 2) * 1.4]);
    }
  }
  for (let guard = 0, placed = 0; placed < detail.stones && guard < 20000; guard++) {
    const a = random() * Math.PI * 2, r = 3 + Math.pow(random(), .7) * 40;
    const x = Math.sin(a) * r, z = 5 - Math.cos(a) * r;
    if (behindView(x, z, 1) || coastDistance(x, z) < 1.5 || Math.hypot(x - CAMP.x, z - CAMP.z) < CAMP.radius + 1) continue;
    const s = .08 + Math.pow(random(), 2.5) * .45;
    rocks.push([x, plateauHeight(x, z) - s * .35, z, s]);
    placed++;
  }
  const talus = new THREE.InstancedMesh(rockGeometry, rockMaterial, rocks.length);
  talus.name = 'Rocas';
  const dummy = new THREE.Object3D();
  rocks.forEach(([x, y, z, s], i) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(random() * 6.28, random() * 6.28, random() * 6.28);
    dummy.scale.set(s * (1 + random() * .6), s * (.6 + random() * .5), s * (1 + random() * .4));
    dummy.updateMatrix();
    talus.setMatrixAt(i, dummy.matrix);
  });
  talus.computeBoundingSphere();
  group.add(talus);

  // The plateau with its cliffs and the sea stacks share the material: one mesh, one draw call.
  const parts = [buildGround(detail), ...STACKS.map(stack => seaStack(random, stack.x, stack.z, stack.radius, stack.height))];
  const groundGeometry = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  groundGeometry.computeBoundingSphere();
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.name = 'Meseta, acantilados y farallones';
  ground.receiveShadow = true;
  group.add(ground);

  return {
    group,
    rockGeometry,
    heightAt: (x, z) => plateauHeight(x, z),
    dispose() {
      [groundGeometry, rockGeometry].forEach(g => g.dispose());
      [groundMaterial, rockMaterial].forEach(m => m.dispose());
      talus.dispose();
    },
  };
}
