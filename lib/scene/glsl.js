// Small GLSL toolbox shared by the island shaders (terrain, ocean, sky, grass).
// Hashes without sin(): they give the same pattern on every GPU, desktop or mobile.

export const NOISE_GLSL = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash13(vec3 p3) {
  p3 = fract(p3 * .1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash12(i), hash12(i + vec2(1., 0.)), u.x), mix(hash12(i + vec2(0., 1.)), hash12(i + vec2(1., 1.)), u.x), u.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3. - 2. * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1., 0., 0.)), u.x), mix(hash13(i + vec3(0., 1., 0.)), hash13(i + vec3(1., 1., 0.)), u.x), u.y),
    mix(mix(hash13(i + vec3(0., 0., 1.)), hash13(i + vec3(1., 0., 1.)), u.x), mix(hash13(i + vec3(0., 1., 1.)), hash13(i + vec3(1., 1., 1.)), u.x), u.y),
    u.z);
}
float fbm3(vec2 p) {
  float v = 0., a = .5;
  for (int i = 0; i < 3; i++) { v += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; }
  return v;
}
// Cellular noise: x = distance to the nearest point, y = to the second nearest, z = id of the cell.
vec3 voronoi(vec2 p) {
  vec2 n = floor(p), f = fract(p);
  float d1 = 8., d2 = 8.;
  vec2 cell = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + hash22(n + g) - f;
    float d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; cell = n + g; }
    else if (d < d2) d2 = d;
  }
  return vec3(sqrt(d1), sqrt(d2), hash12(cell));
}
`;

/**
 * The light of a rocket launch on a standard material, added as emission so the scene needs no extra
 * light: orange, from the flame (uLaunch.xyz, world), as strong as uLaunch.w and fading with distance.
 * Expects vWorldPos and vWorldNormal, and goes after three's emissivemap_fragment.
 */
export const LAUNCH_GLOW_GLSL = /* glsl */ `
if (uLaunch.w > 0.) {
  vec3 toFlame = uLaunch.xyz - vWorldPos;
  float flameDist2 = dot(toFlame, toFlame);
  float facing = max(dot(normalize(vWorldNormal), toFlame * inversesqrt(flameDist2 + 1e-4)), 0.) * .8 + .2;
  totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .58, .26) * uLaunch.w * facing / (1. + flameDist2 * .004);
}
`;

/** Reads the baked coast distance (meters, positive on land) for a point of the world. */
export const COAST_GLSL = /* glsl */ `
uniform sampler2D uCoastTex;
uniform vec4 uCoastBounds;
uniform float uCoastRange;
float coastDistance(vec2 xz) {
  vec2 uv = (xz - uCoastBounds.xy) / uCoastBounds.zw;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return -uCoastRange;
  return texture2D(uCoastTex, uv).r * 2. * uCoastRange - uCoastRange;
}
`;
