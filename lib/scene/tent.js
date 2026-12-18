import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A canvas ridge tent pitched beside the camp, its door tied open toward the fire and a lantern
// burning inside, so at night the canvas glows warm from within. Procedural: a few merged meshes
// and two small canvas textures; the lantern's glow is painted into the canvas (no extra light).

// A family-size canvas tent: 3 m long, 2.3 m wide, 1.7 m at the ridge (an adult stoops inside).
const L = 3, W = 2.3, H = 1.7;      // length along the ridge, width at the base, height

/** Where the tent stands: on the plateau left of the fire, its door turned toward the fire, ~3 m away. */
export const TENT = { x: -4.15, z: -1.45, angle: Math.atan2(4.15, 2.15), length: W + .5, depth: L + .6 };

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

/** Khaki cotton canvas: weave, seams with stitching, a reinforced ridge and mud at the hem. */
function canvasTexture() {
  const S = 512;
  const [c, ctx] = canvas(S);
  ctx.fillStyle = '#a5845a'; ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) {           // weathering: broad, faint blotches
    const g = ctx.createRadialGradient(Math.random() * S, Math.random() * S, 0, Math.random() * S, Math.random() * S, 30 + Math.random() * 90);
    g.addColorStop(0, `rgba(60,42,20,${.03 + Math.random() * .05})`); g.addColorStop(1, 'rgba(60,42,20,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  }
  const hem = ctx.createLinearGradient(0, S * .82, 0, S);
  hem.addColorStop(0, 'rgba(48,34,18,0)'); hem.addColorStop(1, 'rgba(48,34,18,.55)');
  ctx.fillStyle = hem; ctx.fillRect(0, S * .82, S, S * .18);
  ctx.fillStyle = 'rgba(70,50,28,.55)'; ctx.fillRect(0, 0, S, 10);   // ridge band
  for (const u of [.25, .5, .75]) {
    const x = u * S;
    ctx.fillStyle = 'rgba(70,50,28,.45)'; ctx.fillRect(x - 2, 0, 4, S);
    ctx.fillStyle = 'rgba(230,214,180,.5)';
    for (let y = 4; y < S; y += 9) { ctx.fillRect(x - 6, y, 1.5, 4); ctx.fillRect(x + 5, y + 4, 1.5, 4); }
  }
  const image = ctx.getImageData(0, 0, S, S);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const x = (i / 4) % S, y = Math.floor(i / 4 / S);
    const k = 1 + (Math.random() - .5) * .1 + ((x + y) % 4 === 0 ? -.04 : 0);
    d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
  }
  ctx.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The lantern's light seen through the canvas: brightest low near the door, fading upward and back. */
function glowTexture() {
  const S = 256;
  const [c, ctx] = canvas(S);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S);
  const g = ctx.createRadialGradient(S * .8, S * .78, 0, S * .8, S * .78, S * .62);
  g.addColorStop(0, '#fff'); g.addColorStop(.35, '#8a8a8a'); g.addColorStop(1, '#000');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** One roof panel from the ridge down to a base edge (side ±1), sagging between ridge, hem and poles. */
function roofPanel(side, segS = 12, segT = 6) {
  const positions = [], uvs = [], indices = [];
  const out = new THREE.Vector3(side * H, W / 2, 0).normalize();
  for (let i = 0; i <= segS; i++) {
    const s = i / segS, z = -L / 2 + s * L;
    const ridge = H - .045 * Math.sin(Math.PI * s);
    for (let j = 0; j <= segT; j++) {
      const t = j / segT;
      const sag = .065 * Math.sin(Math.PI * t) * (.55 + .45 * Math.sin(Math.PI * s));
      positions.push(side * W / 2 * t - out.x * sag, ridge * (1 - t) - out.y * sag, z);
      uvs.push(s, 1 - t);
    }
  }
  for (let i = 0; i < segS; i++) {
    for (let j = 0; j < segT; j++) {
      const a = i * (segT + 1) + j, b = a + 1, c = a + segT + 1, d = c + 1;
      if (side > 0) indices.push(a, c, b, b, c, d);
      else indices.push(a, b, c, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

/** The closed back: a triangle that sags a little inward, as a fan around its middle. */
function backWall() {
  const z = -L / 2;
  const corners = [[W / 2, 0], [-W / 2, 0], [0, H - .045]];
  const center = [0, H / 3, z + .04];
  const positions = [], uvs = [];
  for (let k = 0; k < 3; k++) {
    const [x1, y1] = corners[k], [x2, y2] = corners[(k + 1) % 3];
    positions.push(...center, x1, y1, z, x2, y2, z);
    uvs.push(.06, .35, .02 + (x1 / W + .5) * .08, y1 / H, .02 + (x2 / W + .5) * .08, y2 / H);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

/** The two door flaps, swung out and folded back along the front edges of the roof (both faces). */
function doorFlaps() {
  const apex = new THREE.Vector3(0, H, L / 2);
  const triangles = [];
  for (const side of [-1, 1]) {
    const corner = new THREE.Vector3(side * W / 2, 0, L / 2);
    const axis = corner.clone().sub(apex).normalize();
    const free = new THREE.Vector3(0, 0, L / 2).sub(apex);
    // Turn about the front edge the way that swings the flap out of the doorway, and on until it
    // lies back along the outside of the roof, as if tied there.
    const outward = free.clone().applyAxisAngle(axis, .3).z > 0 ? 1 : -1;
    triangles.push([apex, corner, free.clone().applyAxisAngle(axis, outward * Math.PI * 1.38).add(apex)]);
  }
  const positions = [], uvs = [];
  for (const [a, b, c] of triangles) {
    for (const [p, q, r] of [[a, b, c], [a, c, b]]) {
      positions.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
      uvs.push(.97, 0, .97, 1, .9, .9);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

const toNonIndexed = geometry => (geometry.index ? geometry.toNonIndexed() : geometry);

/** `heightAt(x, z)` gives the ground height. Returns `{ group, dispose }`. */
export function createTent({ heightAt = () => 0, castShadow = true } = {}) {
  const group = new THREE.Group();
  group.name = 'Tienda de campaña';
  group.position.set(TENT.x, heightAt(TENT.x, TENT.z) - .01, TENT.z);
  group.rotation.y = TENT.angle;
  const owned = [];
  const own = item => { owned.push(item); return item; };

  // Normals first (smooth on the sagging roof), then everything merged without indices.
  const withNormals = geometry => { geometry.computeVertexNormals(); return toNonIndexed(geometry); };
  const shellParts = [roofPanel(1), roofPanel(-1), backWall()].map(withNormals);
  const shell = own(mergeGeometries(shellParts));
  const flaps = withNormals(doorFlaps());
  const outside = own(mergeGeometries([shell, flaps]));
  [...shellParts, flaps].forEach(g => g.dispose());

  const fabric = own(canvasTexture());
  const glow = own(glowTexture());
  const canvasMaterial = own(new THREE.MeshStandardMaterial({
    map: fabric, roughness: .92, emissive: '#ff9a48', emissiveMap: glow, emissiveIntensity: .5,
  }));
  const outer = new THREE.Mesh(outside, canvasMaterial);
  outer.castShadow = castShadow;
  outer.receiveShadow = true;
  // Inside, seen through the door: the canvas lit warm by the lantern.
  const innerMaterial = own(new THREE.MeshStandardMaterial({ color: '#3b2a18', roughness: 1, emissive: '#ff8f3a', emissiveIntensity: .32, side: THREE.BackSide }));
  const inner = new THREE.Mesh(shell, innerMaterial);
  const floorGeometry = own(new THREE.PlaneGeometry(W - .08, L - .08).rotateX(-Math.PI / 2).translate(0, .015, 0));
  const floor = new THREE.Mesh(floorGeometry, own(new THREE.MeshStandardMaterial({ color: '#2b241d', roughness: 1, emissive: '#ff8f3a', emissiveIntensity: .18 })));

  // Poles at both ends, the lantern's base and the pegs, in one wooden mesh.
  const lantern = new THREE.Vector3(.22, 0, L / 2 - .65);
  const guyEnds = [[0, L / 2 + 1.3], [0, -L / 2 - 1.3], [W / 2 + .7, L / 4], [W / 2 + .7, -L / 4], [-W / 2 - .7, L / 4], [-W / 2 - .7, -L / 4]];
  const woodParts = [
    new THREE.CylinderGeometry(.024, .027, H + .1, 8).translate(0, (H + .1) / 2, L / 2 + .02),
    new THREE.CylinderGeometry(.024, .027, H + .1, 8).translate(0, (H + .1) / 2, -L / 2 - .02),
    new THREE.CylinderGeometry(.05, .06, .12, 12).translate(lantern.x, .06, lantern.z),
    ...guyEnds.map(([x, z]) => new THREE.BoxGeometry(.03, .11, .03).translate(x, .035, z)),
  ].map(toNonIndexed);
  const woodGeometry = own(mergeGeometries(woodParts));
  woodParts.forEach(g => g.dispose());
  const wood = new THREE.Mesh(woodGeometry, own(new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: .85 })));

  // Guy lines from the pole tops and the sides of the roof down to the pegs.
  const anchors = [[0, H + .08, L / 2 + .02], [0, H + .08, -L / 2 - .02], [W * .38, H * .26, L / 4], [W * .38, H * .26, -L / 4], [-W * .38, H * .26, L / 4], [-W * .38, H * .26, -L / 4]];
  const linePoints = [];
  anchors.forEach(([x, y, z], i) => linePoints.push(x, y, z, guyEnds[i][0], .07, guyEnds[i][1]));
  const lineGeometry = own(new THREE.BufferGeometry());
  lineGeometry.setAttribute('position', new THREE.Float32BufferAttribute(linePoints, 3));
  const lines = new THREE.LineSegments(lineGeometry, own(new THREE.LineBasicMaterial({ color: '#b9a37c', transparent: true, opacity: .75 })));

  // The lantern's flame, bright enough to read as a light inside the tent.
  const flameGeometry = own(new THREE.SphereGeometry(.045, 12, 8).translate(lantern.x, .17, lantern.z));
  const flame = new THREE.Mesh(flameGeometry, own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 1.05, .38), toneMapped: false })));

  group.add(outer, inner, floor, wood, lines, flame);
  return {
    group,
    /** The lantern breathes a little, like the fire. */
    update(time) {
      const flicker = .92 + Math.sin(time * 7.1) * .04 + Math.sin(time * 12.3 + 1) * .03;
      canvasMaterial.emissiveIntensity = .5 * flicker;
      innerMaterial.emissiveIntensity = .32 * flicker;
    },
    dispose() { owned.forEach(item => item.dispose()); },
  };
}
