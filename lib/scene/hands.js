import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function noiseTexture(size, fabric = false) {
  const element = document.createElement('canvas'); element.width = element.height = size;
  const ctx = element.getContext('2d'); const data = ctx.createImageData(size, size);
  let seed = 731;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const random = (seed >>> 0) / 4294967296;
    const weave = fabric ? Math.sin(x * Math.PI * .5) * 22 + Math.sin(y * Math.PI * .5) * 18 : 0;
    const value = 125 + random * (fabric ? 30 : 23) + weave;
    const i = (y * size + x) * 4; data.data[i] = data.data[i + 1] = data.data[i + 2] = value; data.data[i + 3] = 255;
  }
  ctx.putImageData(data, 0, 0);
  const texture = new THREE.CanvasTexture(element); texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Continuous, tapered organic surface: no separate ball joints. */
function taperedTube(points, radii, segments = 30, radialSegments = 14, flatten = 1) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'centripetal');
  const frames = curve.computeFrenetFrames(segments, false);
  const positions = [], normals = [], uvs = [], indices = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const sample = t * (radii.length - 1), low = Math.floor(sample), high = Math.min(radii.length - 1, low + 1);
    const radius = THREE.MathUtils.lerp(radii[low], radii[high], sample - low);
    const center = curve.getPointAt(t);
    for (let j = 0; j <= radialSegments; j++) {
      const a = j / radialSegments * Math.PI * 2;
      const normal = frames.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i], Math.sin(a) * flatten);
      const p = center.clone().addScaledVector(normal, radius);
      positions.push(p.x, p.y, p.z); normal.normalize(); normals.push(normal.x, normal.y, normal.z); uvs.push(j / radialSegments, t);
      if (i < segments && j < radialSegments) {
        const a = i * (radialSegments + 1) + j, b = a + radialSegments + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals(); return { geometry, curve };
}

/**
 * Radii along a finger: a little fuller at the knuckles and joints, slimmer between them, and a
 * rounded pad at the tip instead of a point.
 */
function fingerRadii(radius, samples = 22) {
  const radii = [];
  for (let k = 0; k <= samples; k++) {
    const t = k / samples;
    let r = radius * (1.04 - .18 * t);
    r *= 1 + .06 * Math.exp(-(((t - .42) / .07) ** 2)) + .045 * Math.exp(-(((t - .72) / .06) ** 2));
    if (t > .88) r *= Math.sqrt(Math.max(0, 1 - ((t - .88) / .12) ** 2)) * .85 + .15;
    radii.push(r);
  }
  return radii;
}

/** A sphere moved, turned and scaled into place, so it can be merged with the rest of the hand. */
function placedSphere(radius, widthSegments, heightSegments, position, rotation, scale) {
  const geometry = new THREE.SphereGeometry(radius, widthSegments, heightSegments);
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale));
  return geometry.applyMatrix4(matrix);
}

export function createHands() {
  const group = new THREE.Group(); group.name = 'first-person-hands'; group.visible = false;
  const skinGrain = noiseTexture(256), linenWeave = noiseTexture(256, true);
  // Skin: a soft sheen at grazing angles and a warm undertone read as skin rather than wood.
  const skin = new THREE.MeshPhysicalMaterial({ color: '#c48e6b', roughness: .52, bumpMap: skinGrain, bumpScale: .0016, sheen: .4, sheenColor: '#f3a487', sheenRoughness: .5 });
  const nailMaterial = new THREE.MeshPhysicalMaterial({ color: '#d4ae98', roughness: .38, clearcoat: .3, clearcoatRoughness: .4 });
  const linen = new THREE.MeshStandardMaterial({ color: '#493a29', roughness: .99, bumpMap: linenWeave, bumpScale: .009 });
  const cuffMaterial = new THREE.MeshStandardMaterial({ color: '#352b20', roughness: .97, bumpMap: linenWeave, bumpScale: .006 });
  const creaseMaterial = new THREE.LineBasicMaterial({ color: '#78513d', transparent: true, opacity: .27 });

  /** Each hand is a few merged meshes, one per material (skin, nails, sleeve, cuff, creases). */
  function buildHand(side) {
    const hand = new THREE.Group(); group.add(hand); hand.name = side < 0 ? 'left-hand' : 'right-hand';
    const skinParts = [], nailParts = [], creasePoints = [];

    // The palm: broader at the knuckles than at the heel of the hand, and flatter than it is wide.
    const palm = placedSphere(1, 32, 24, [0, .012, .015], [0, 0, side * -.09], [.15, .205, .064]);
    const pp = palm.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const y = pp.getY(i);
      const widen = .86 + .22 * THREE.MathUtils.clamp((y + .2) / .4, 0, 1);
      pp.setX(i, pp.getX(i) * widen);
    }
    palm.computeVertexNormals();
    skinParts.push(palm);

    // A short bare wrist that disappears into the cuff of the sleeve.
    skinParts.push(taperedTube([[0, -.09, .005], [side * .03, -.2, .02], [side * .07, -.33, .06]], [.098, .094, .102], 16, 20, .82).geometry);
    const arm = taperedTube([[side * .06, -.27, .05], [side * .19, -.78, .22], [side * .34, -1.18, .41], [side * .52, -1.72, .68]], [.118, .154, .19, .22], 36, 24, .9).geometry;
    const cuff = taperedTube([[side * .05, -.24, .036], [side * .078, -.31, .058], [side * .1, -.37, .082]], [.122, .124, .13], 12, 24, .91).geometry;

    // Four differently proportioned fingers curve over the book's side, with knuckles behind them.
    const lengths = [.31, .36, .33, .265];
    for (let i = 0; i < 4; i++) {
      const rootX = side * (-.093 + i * .061);
      const baseY = .135 - Math.abs(i - 1.35) * .016;
      const length = lengths[i];
      const radius = i === 3 ? .029 : .034;
      const points = [
        [rootX, baseY, .012],
        [rootX + side * .009, baseY + length * .36, .035],
        [rootX - side * .018, baseY + length * .68, .094],
        [rootX - side * .049, baseY + length * .80, .16],
        [rootX - side * .062, baseY + length * .73, .192],
      ];
      skinParts.push(taperedTube(points, fingerRadii(radius), 30, 14, .91).geometry);
      skinParts.push(placedSphere(1, 12, 8, [rootX, baseY - .012, -.018], [0, 0, 0], [radius * .95, radius * .8, radius * .65]));
      nailParts.push(placedSphere(1, 16, 10, [rootX - side * .054, baseY + length * .761, .192], [-.22, 0, side * -.2], [radius * .62, radius * .86, .0055]));

      // Shallow irregular creases, without hard segmented rings.
      for (let k = 0; k < 2; k++) {
        const y = baseY + length * .38 + k * .009;
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(rootX - radius * .6, y - .001, .062),
          new THREE.Vector3(rootX, y + .003, .067),
          new THREE.Vector3(rootX + radius * .6, y - .001, .062),
        ]);
        const crease = curve.getPoints(9);
        for (let p = 0; p < crease.length - 1; p++) creasePoints.push(crease[p], crease[p + 1]);
      }
    }

    // An opposable thumb rests on the cover and visibly supports its lower edge.
    const thumbPoints = [
      [-side * .071, -.07, .035], [-side * .142, -.015, .09],
      [-side * .19, .065, .17], [-side * .235, .105, .212], [-side * .26, .11, .214],
    ];
    skinParts.push(taperedTube(thumbPoints, [.062, .057, .046, .039, .032, .024, .012], 28, 18, .9).geometry);
    skinParts.push(placedSphere(1, 24, 18, [-side * .065, -.07, .035], [0, 0, side * .35], [.084, .113, .058]));
    nailParts.push(placedSphere(1, 20, 12, [-side * .23, .107, .241], [0, 0, side * -.24], [.034, .024, .006]));

    // Subtle tendons give the back of the hand a non-spherical silhouette.
    for (let i = 0; i < 3; i++) {
      const x = -.046 + i * .047;
      skinParts.push(taperedTube([[x * .5, -.16, .058], [x, -.05, .083], [x, .085, .067]], [.003, .004, .002], 12, 6).geometry);
    }

    const add = (geometry, material) => {
      const object = new THREE.Mesh(geometry, material); object.castShadow = true; object.receiveShadow = true; hand.add(object);
    };
    const merged = parts => { const geometry = mergeGeometries(parts); parts.forEach(g => g.dispose()); return geometry; };
    add(merged(skinParts), skin);
    add(merged(nailParts), nailMaterial);
    add(arm, linen);
    add(cuff, cuffMaterial);
    hand.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(creasePoints), creaseMaterial));
    return hand;
  }

  const left = buildHand(-1), right = buildHand(1);
  let reach = 0, opening = 0;

  function pose() {
    const r = THREE.MathUtils.clamp(reach, 0, 1);
    const o = THREE.MathUtils.clamp(opening, 0, 1);
    left.position.set(-.93 - o * .64 - (1 - r) * .13, -.76 - (1 - r) * 1.1 + o * .07, .035 + (1 - r) * .7 + o * .025);
    right.position.set(.93 + (1 - r) * .13, -.76 - (1 - r) * 1.1, .035 + (1 - r) * .7);
    left.rotation.set(o * -.04, o * .17, -.11 + o * .24);
    right.rotation.set(0, 0, .11);
  }

  function setReach(progress) { reach = progress; pose(); }
  function setOpen(progress) { opening = progress; pose(); }
  function update(time) {
    pose();
    if (reach > .99) {
      left.rotation.z += Math.sin(time * .65) * .002;
      right.rotation.z += Math.sin(time * .65 + .3) * .002;
    }
  }

  function dispose() {
    const geometries = new Set(), materials = new Set();
    group.traverse(object => { if (object.geometry) geometries.add(object.geometry); if (object.material) materials.add(object.material); });
    geometries.forEach(item => item.dispose()); materials.forEach(item => item.dispose()); skinGrain.dispose(); linenWeave.dispose();
  }
  pose();
  return { group, setReach, setOpen, update, dispose };
}
