import * as THREE from 'three';

// The north tip of Grímsey, reduced to the fragment around the camp (meters; the fire is near the
// origin and north is -Z). The land is a 2D signed-distance field: the peninsula narrowing toward the
// north, minus a wide bay right in front of the camp, so the camp sits on a cliff edge and the
// opposite cliff wall is seen across the water.

export const SEA_LEVEL = -15;
/** Area baked into the coast texture that the shaders read (foam, wave breaking). */
const COAST_BOUNDS = { minX: -100, maxX: 100, minZ: -130, maxZ: 80 };
/** Range of the distance stored in the coast texture, in meters. */
const COAST_RANGE = 16;

// ---------------------------------------------------------------- deterministic value noise (JS)
export function hash2(ix, iz) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x, z, octaves = 3) {
  let sum = 0, amp = .5, freq = 1;
  for (let i = 0; i < octaves; i++) { sum += amp * noise2(x * freq + i * 17.1, z * freq - i * 9.3); freq *= 2.03; amp *= .5; }
  return sum;
}
/** Random number generator with a fixed seed: the island is the same on every visit. */
export function randomSequence(seed = 1481) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) | 0; return (seed >>> 0) / 4294967296; };
}
export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- 2D signed distances (negative inside)
const smin = (a, b, k) => { const h = Math.min(1, Math.max(0, .5 + .5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); };
const smax = (a, b, k) => -smin(-a, -b, k);

/** Exact distance to a capsule whose radius changes from `ra` at A to `rb` at B (Inigo Quilez). */
function unevenCapsule(px, pz, ax, az, bx, bz, ra, rb) {
  px -= ax; pz -= az;
  const vx = bx - ax, vz = bz - az;
  const h = vx * vx + vz * vz;
  const qx = Math.abs((px * vz - pz * vx) / h);
  const qy = (px * vx + pz * vz) / h;
  const b = ra - rb;
  const cx = Math.sqrt(h - b * b), cy = b;
  const k = cx * qy - cy * qx;
  if (k < 0) return Math.sqrt(h * (qx * qx + qy * qy)) - ra;
  if (k > cx) return Math.sqrt(h * (qx * qx + (qy - 1) * (qy - 1))) - rb;
  return cx * qx + cy * qy - ra;
}

const PENINSULA = { ax: 12, az: 120, bx: -16, bz: -92, ra: 66, rb: 12 };
const BAY = { x: 10, z: -30, r: 27, k: 6 };
/** Land always reaches this far around the camp, so the cliff edge stays in front of the fire. */
const CAMP_GROUND = { x: 0, z: 1.5, r: 7.2, k: 4 };

/** Distance to the coast in meters: positive on land, negative at sea. */
export function coastDistance(x, z) {
  let s = unevenCapsule(x, z, PENINSULA.ax, PENINSULA.az, PENINSULA.bx, PENINSULA.bz, PENINSULA.ra, PENINSULA.rb);
  s = smax(s, BAY.r - Math.hypot(x - BAY.x, z - BAY.z), BAY.k);
  // Irregular coastline: wide headlands and small notches.
  s += (fbm2(x * .045 + 3.1, z * .045 + 7.7, 3) - .5) * 5 + (noise2(x * .19 + 11, z * .19 + 2) - .5) * 1.3;
  s = smin(s, Math.hypot(x - CAMP_GROUND.x, z - CAMP_GROUND.z) - CAMP_GROUND.r, CAMP_GROUND.k);
  return -s;
}

/**
 * The visitor never turns around: the camera stands at z = 6.6 at the most (narrow screens) and
 * looks at most ~120 degrees away from north (the widest look-around, on a narrow screen). So the
 * wedge behind it is never on screen and is not built at all (ground, stones, grass, sea).
 */
const VIEW = { x: 0, z: 6.6, slope: .6 };
export function behindView(x, z, margin = 0) {
  return z - VIEW.z - margin > VIEW.slope * Math.abs(x - VIEW.x);
}

/** Direction toward land (normalized gradient of the coast distance). */
export function coastNormal(x, z, out = { x: 0, z: 0 }) {
  const e = .35;
  const gx = coastDistance(x + e, z) - coastDistance(x - e, z);
  const gz = coastDistance(x, z + e) - coastDistance(x, z - e);
  const len = Math.hypot(gx, gz);
  if (len < 1e-5) { out.x = 0; out.z = 1; return out; }
  out.x = gx / len; out.z = gz / len;
  return out;
}

/**
 * Bakes the coast distance into a small texture so the shaders (foam, breaking waves) follow the
 * exact same shoreline as the geometry. One byte per texel is enough: ±16 m in 1/8 m steps.
 * `islets` (sea stacks, `{ x, z, radius }`) only count here, so the swell breaks around them too.
 */
export function createCoastField(size = 256, islets = []) {
  const { minX, maxX, minZ, maxZ } = COAST_BOUNDS;
  const data = new Uint8Array(size * size);
  for (let j = 0; j < size; j++) {
    const z = minZ + (j + .5) / size * (maxZ - minZ);
    for (let i = 0; i < size; i++) {
      const x = minX + (i + .5) / size * (maxX - minX);
      let d = coastDistance(x, z);
      for (const islet of islets) d = Math.max(d, islet.radius * .85 - Math.hypot(x - islet.x, z - islet.z));
      d = Math.max(-COAST_RANGE, Math.min(COAST_RANGE, d));
      data[j * size + i] = Math.round((d + COAST_RANGE) / (2 * COAST_RANGE) * 255);
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return {
    texture,
    bounds: new THREE.Vector4(minX, minZ, maxX - minX, maxZ - minZ),
    range: COAST_RANGE,
  };
}
