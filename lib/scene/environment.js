import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { auroraActivity, createAurora, createSkyUniforms } from './aurora.js';
import { createCoastField, hash2, noise2, randomSequence } from './coast.js';
import { GRASS_REACH, createGrass } from './grass.js';
import { createOcean } from './ocean.js';
import { RUG, createProps } from './props.js';
import { createLaunchpad } from './launchpad.js';
import { TENT, createTent } from './tent.js';
import { STACKS, createRockGeometry, createTerrain } from './terrain.js';
import { createSnow } from './weather.js';

// The camp on the north tip of Grímsey: the same fire, book, radio and phone as always, now on a
// treeless grass plateau at the edge of the basalt cliffs, with a tent beside it and a rocket launch
// pad on the hill at the tip. Grímsey has no trees, but its shores collect driftwood, so the book
// rests on a weathered driftwood round; the radio and the phone lie on a rug.

function woodTexture(type, renderer, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      let rgb;
      if (type === 'side') {
        // Salt-bleached driftwood: long grain along the trunk and open cracks.
        const grain = noise2(x * .3, y * .011) * .6 + noise2(x * 1.1, y * .04) * .4;
        let value = 104 + grain * 74 + (hash2(x, y) - .5) * 16;
        if (noise2(x * .9 + 7, y * .006) < .17) value *= .42;
        rgb = [value * .96, value * .93, value * .88];
      } else {
        // The cut end: growth rings, a darker heart and a few radial checks.
        const dx = x - size * .5, dy = y - size * .5;
        const radius = Math.hypot(dx, dy) + noise2(x / 60, y / 60) * 14;
        const ring = Math.pow(Math.abs(Math.sin(radius * .36)), .5);
        let value = 86 + ring * 42 + noise2(x * .2, y * .2) * 18;
        if (radius < 40) value *= .78;
        if (Math.abs(Math.sin(Math.atan2(dy, dx) * 5 + radius * .002)) < .02 && radius > 60) value *= .4;
        rgb = [value * 1.02, value * .95, value * .86];
      }
      pixels.data[i] = rgb[0]; pixels.data[i + 1] = rgb[1]; pixels.data[i + 2] = rgb[2]; pixels.data[i + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer?.capabilities.getMaxAnisotropy() || 4, 8);
  return texture;
}

// The flames lean with the wind: the top of each flame card is pushed downwind in world space.
const flameVertex = `
  uniform vec2 uWindDir;
  uniform float uLean;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    world.xz += uWindDir * uLean * pow(clamp(uv.y, 0., 1.), 1.6);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const flameFragment = `
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),f.x),f.y);
  }
  float fbm(vec2 p) { return noise(p)*.55 + noise(p*2.13)*.28 + noise(p*4.16)*.14; }
  void main() {
    float t = uTime;
    vec2 uv=vUv;
    float y=uv.y;
    float turbulence=fbm(vec2(uv.x*8.+uSeed,y*6.-t*3.8));
    float sway=(noise(vec2(y*4.4-t*2.2,uSeed))-0.5)*y*.64;
    float x=(uv.x-.5+sway)*2.;
    float taper=pow(max(0.,1.-y),1.1);
    float edge=abs(x)/max(.02,taper);
    float body=1.-smoothstep(.15,.8,edge + (turbulence-.5)*1.75);
    float tongues=fbm(vec2(uv.x*12.+uSeed,y*5.5-t*4.1));
    float heightFade=1.-smoothstep(.18+ .68*tongues,.98,y);
    float a=body*heightFade*smoothstep(0.,.08,y)*.68;
    a*=smoothstep(.18,.43,turbulence+body*.2);
    float core=pow(max(0.,1.-edge),2.)*pow(1.-y,1.8);
    vec3 color=mix(vec3(.75,.055,.003),vec3(1.7,.52,.025),body*.75);
    color=mix(color,vec3(2.0,1.15,.21),core*.8);
    gl_FragColor=vec4(color,a);
  }
`;

export function createEnvironment({ renderer, camera, quality = 'high', reducedMotion = false, onLaunch } = {}) {
  const random = randomSequence(1481);
  const group = new THREE.Group();
  group.name = 'La punta norte de Grímsey';
  const resources = new Set();
  const register = item => { resources.add(item); return item; };
  const dummy = new THREE.Object3D();

  // A steady wind off the sea, from the west; its strength comes and goes in gusts.
  const wind = { dir: new THREE.Vector2(1, .25).normalize(), gust: 1 };

  const firePosition = new THREE.Vector3(0, .14, .7);
  const fireXZ = new THREE.Vector2(firePosition.x, firePosition.z);

  // The grass grows thick around where the camera stands; the ground under it is darker.
  const viewpoint = new THREE.Vector2(0, 5.2);
  // The light of a rocket launch on the hill at the tip (xyz: the flame, w: strength), shared by the
  // terrain, the sea and the launch pad.
  const launch = { value: new THREE.Vector4(0, -1000, 0, 0) };
  const terrain = createTerrain({ quality, fireXZ, grassArea: new THREE.Vector3(viewpoint.x, viewpoint.y, GRASS_REACH), launch });
  group.add(terrain.group);

  // Clean, cold air: only a soft sea haze toward the horizon. The sky and the sea share its color.
  const fog = new THREE.FogExp2(0x0b1420, .0026);
  const skyUniforms = createSkyUniforms(fog.color);
  const aurora = createAurora({ quality, uniforms: skyUniforms });
  group.add(aurora.mesh);
  const ocean = createOcean({ quality, skyUniforms, coastField: createCoastField(256, STACKS), fog, launch, reducedMotion });
  const launchpad = createLaunchpad({
    quality, heightAt: terrain.heightAt, camera, windDir: wind.dir, launch, ambient: ocean.uniforms.uAmbient, fog, reducedMotion, onLaunch,
  });
  group.add(launchpad.group);
  group.add(ocean.mesh);

  const driftwood = register(woodTexture('side', renderer));
  const endGrain = register(woodTexture('end', renderer));
  const barkMat = register(new THREE.MeshStandardMaterial({ map: driftwood, roughness: .95, color: 0xd6d1c8 }));
  const woodMat = register(new THREE.MeshStandardMaterial({ map: endGrain, bumpMap: endGrain, bumpScale: .018, roughness: .9 }));

  // ---- light: the aurora's cold glow over everything, the warm fire on the camp
  const auroraFill = new THREE.HemisphereLight(0x5fd9b8, 0x05070a, .3);
  const auroraKey = new THREE.DirectionalLight(0x6affc8, .2);
  auroraKey.position.set(-15, 40, -70);
  group.add(auroraFill, auroraKey);
  const fireLight = new THREE.PointLight(0xffa550, 16, 16, 2);
  fireLight.position.copy(firePosition).add(new THREE.Vector3(0, .6, 0));
  fireLight.castShadow = quality !== 'low';
  fireLight.shadow.mapSize.set(quality === 'high' ? 1024 : 512, quality === 'high' ? 1024 : 512);
  fireLight.shadow.camera.near = .12;
  fireLight.shadow.camera.far = 16;
  fireLight.shadow.bias = -.001;
  fireLight.shadow.normalBias = .035;
  group.add(fireLight);
  const warmBounce = new THREE.PointLight(0xe3bc84, 6, 9, 2);
  warmBounce.position.set(.6, 1.7, 3.1);
  group.add(warmBounce);

  // ---- the book's seat: a round of driftwood within reach, tall enough to stay in the frame
  const stumpGeometry = register(new THREE.CylinderGeometry(.46, .55, .62, 48, 6));
  const stumpPos = stumpGeometry.attributes.position;
  for (let i = 0; i < stumpPos.count; i++) {
    const x = stumpPos.getX(i), y = stumpPos.getY(i), z = stumpPos.getZ(i);
    const angle = Math.atan2(z, x);
    const protrusion = 1 + Math.sin(angle * 7 + .7) * .035 + Math.cos(angle * 13) * .022;
    stumpPos.setXYZ(i, x * protrusion, y, z * protrusion);
  }
  stumpGeometry.computeVertexNormals();
  // Its bottom rests on the ground and is never seen: not drawn.
  stumpGeometry.groups.splice(2, 1);
  const stumpMat = register(barkMat.clone());
  stumpMat.map = register(driftwood.clone());
  stumpMat.map.repeat.set(2, .6);
  const stump = new THREE.Mesh(stumpGeometry, [stumpMat, woodMat]);
  stump.position.set(-1.0, .31, 2.75);
  stump.castShadow = stump.receiveShadow = true;
  group.add(stump);

  // ---- the fire: logs, embers, a ring of basalt stones, flames, sparks and smoke
  const charMat = register(new THREE.MeshStandardMaterial({ map: stumpMat.map, color: 0x30231b, roughness: .97 }));
  // The six logs in one mesh (two draw calls): charred bark on the sides, the cut wood at the ends.
  const logParts = [];
  for (let i = 0; i < 6; i++) {
    const part = new THREE.CylinderGeometry(.085, .12, 1.05, 28, 8);
    part.rotateZ(i / 6 * Math.PI + .2);
    part.rotateX(Math.PI / 2);
    part.translate(firePosition.x + Math.cos(i * 2) * .09, .15 + i * .015, firePosition.z + Math.sin(i * 2) * .08);
    logParts.push(part);
  }
  const logGeometry = register(mergeGeometries(logParts));
  const sides = [], ends = [];
  let firstVertex = 0;
  for (const part of logParts) {
    for (const { start, count, materialIndex } of part.groups) {
      const target = materialIndex === 0 ? sides : ends;
      for (let k = start; k < start + count; k++) target.push(part.index.array[k] + firstVertex);
    }
    firstVertex += part.attributes.position.count;
    part.dispose();
  }
  logGeometry.setIndex([...sides, ...ends]);
  logGeometry.clearGroups();
  logGeometry.addGroup(0, sides.length, 0);
  logGeometry.addGroup(sides.length, ends.length, 1);
  const logs = new THREE.Mesh(logGeometry, [charMat, woodMat]);
  logs.receiveShadow = true;
  group.add(logs);

  // Dark beach cobbles, seen up close: rounder and finer than the talus blocks, and sooty.
  const ringGeometry = register(createRockGeometry({ detail: 2, smooth: true }));
  const ringMaterial = register(new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: .9, flatShading: true }));
  const ring = new THREE.InstancedMesh(ringGeometry, ringMaterial, 14);
  const stoneTone = new THREE.Color();
  for (let i = 0; i < 14; i++) {
    ring.setColorAt(i, stoneTone.setScalar(.72 + random() * .45));
    const angle = i / 14 * Math.PI * 2, scale = .14 + random() * .06;
    dummy.position.set(firePosition.x + Math.cos(angle) * .67, scale * .28, firePosition.z + Math.sin(angle) * .56);
    dummy.rotation.set((random() - .5) * .5, random() * 6.28, (random() - .5) * .5);
    dummy.scale.set(scale * (1.2 + random() * .45), scale * (.6 + random() * .3), scale * (.9 + random() * .3));
    dummy.updateMatrix();
    ring.setMatrixAt(i, dummy.matrix);
  }
  ring.castShadow = ring.receiveShadow = true;
  group.add(ring);

  const coalMaterial = register(new THREE.MeshStandardMaterial({ color: 0x2d160b, emissive: 0xe5520b, emissiveIntensity: 1.5, roughness: 1 }));
  const coals = new THREE.InstancedMesh(terrain.rockGeometry, coalMaterial, 38);
  for (let i = 0; i < 38; i++) {
    const a = random() * 6.28, r = Math.sqrt(random()) * .42;
    dummy.position.set(firePosition.x + Math.cos(a) * r, .07, firePosition.z + Math.sin(a) * r);
    dummy.rotation.set(random() * 3, random() * 3, random() * 3);
    dummy.scale.set(.035 + random() * .05, .025, .035 + random() * .06);
    dummy.updateMatrix();
    coals.setMatrixAt(i, dummy.matrix);
  }
  group.add(coals);

  const flames = [];
  const flameGeometry = register(new THREE.PlaneGeometry(1, 1, 1, 1));
  const windUniform = { value: wind.dir };
  for (let i = 0; i < 7; i++) {
    const material = register(new THREE.ShaderMaterial({
      vertexShader: flameVertex, fragmentShader: flameFragment,
      uniforms: { uTime: { value: 0 }, uSeed: { value: i * 5.18 }, uWindDir: windUniform, uLean: { value: .1 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.NormalBlending, toneMapped: false,
    }));
    const flame = new THREE.Mesh(flameGeometry, material);
    const height = i < 2 ? .91 : .48 + random() * .28;
    flame.position.set(firePosition.x + (random() - .5) * .38, .14 + height / 2, firePosition.z + (random() - .5) * .3);
    flame.scale.set(i < 2 ? .44 : .3, height, 1);
    flame.rotation.y = i / 7 * Math.PI;
    flame.renderOrder = 2;
    flame.frustumCulled = false;
    group.add(flame);
    flames.push(flame);
  }

  const sparkCount = quality === 'low' ? 40 : quality === 'medium' ? 60 : 85;
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkColors = new Float32Array(sparkCount * 3);
  const sparkSeeds = Array.from({ length: sparkCount }, () => ({ offset: random() * 7, speed: .3 + random() * .8, angle: random() * 6.28, radius: .03 + random() * .2 }));
  const sparkGeometry = register(new THREE.BufferGeometry());
  sparkGeometry.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  sparkGeometry.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));
  const sparkMaterial = register(new THREE.ShaderMaterial({
    vertexShader: 'attribute vec3 color;varying vec3 vColor;void main(){vColor=color;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(12./-mv.z,1.,5.);}',
    fragmentShader: 'varying vec3 vColor;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vColor,(1.-smoothstep(.05,.5,d))*.8);}',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  const sparks = new THREE.Points(sparkGeometry, sparkMaterial);
  sparks.frustumCulled = false;
  sparks.visible = !reducedMotion;
  group.add(sparks);

  const smokeCount = 18;
  const smokeGeometry = register(new THREE.BufferGeometry());
  const smokePositions = new Float32Array(smokeCount * 3);
  const smokeAges = new Float32Array(smokeCount);
  smokeGeometry.setAttribute('position', new THREE.BufferAttribute(smokePositions, 3));
  smokeGeometry.setAttribute('age', new THREE.BufferAttribute(smokeAges, 1));
  const smokeMaterial = register(new THREE.ShaderMaterial({
    uniforms: { uResolution: { value: Math.min(window.innerHeight, 1200) } },
    vertexShader: 'attribute float age;varying float vAge;uniform float uResolution;void main(){vAge=age;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=(.3+age*.55)*uResolution/-mv.z;}',
    fragmentShader: 'varying float vAge;void main(){float d=length((gl_PointCoord-.5)*2.);float a=(1.-smoothstep(.05,1.,d))*.035*sin(vAge*3.14159);gl_FragColor=vec4(.22,.21,.2,a);}',
    transparent: true, depthWrite: false,
  }));
  const smoke = new THREE.Points(smokeGeometry, smokeMaterial);
  smoke.renderOrder = 1;
  smoke.frustumCulled = false;
  smoke.visible = !reducedMotion;   // with reduced motion: no particles at all
  group.add(smoke);

  const props = createProps({ quality, heightAt: terrain.heightAt });
  group.add(props.group);

  // A tent pitched beside the camp, on the left, with a lantern lit inside.
  const tent = createTent({ heightAt: terrain.heightAt, castShadow: quality !== 'low' });
  group.add(tent.group);

  const grass = createGrass({
    quality, heightAt: terrain.heightAt, viewpoint, fire: fireXZ, windDir: wind.dir, reducedMotion,
    avoid: [{ x: stump.position.x, z: stump.position.z, radius: .62 }, RUG, TENT],
  });
  group.add(grass.mesh);

  const snow = createSnow({ quality: reducedMotion ? 'low' : quality, windDir: wind.dir });
  group.add(snow.points);

  let activity = .8;
  return {
    group, fireLight, props, fog,
    /** Where a launch draws the eye, and how strongly (0 when nothing is happening). */
    launchFocus: () => launchpad.focus(),
    /** The launch countdown (or flight) and how bright the aurora is, for the phone's widgets. */
    status: () => ({ launch: launchpad.status(), aurora: activity }),
    update(time) {
      wind.gust = .65 + .35 * Math.sin(time * .41) * Math.sin(time * .17 + 1.3) + .12 * Math.sin(time * 1.9);
      // The aurora drifts and breathes; with reduced motion it barely moves and keeps a steady glow.
      const skyTime = reducedMotion ? 20 + time * .1 : time;
      activity = reducedMotion ? .8 : auroraActivity(skyTime);
      skyUniforms.uTime.value = skyTime;
      skyUniforms.uActivity.value = activity;
      aurora.update(renderer);
      auroraFill.intensity = .12 + activity * .2;
      auroraKey.intensity = .06 + activity * .16;
      ocean.uniforms.uAmbient.value.copy(auroraFill.color).multiplyScalar(auroraFill.intensity);
      ocean.update(time);
      grass.update(time, wind.gust);
      if (snow.points.visible) snow.update(time, wind.gust);
      props.update(time);
      tent.update(time);
      launchpad.update(time);
      const flicker = 1 + Math.sin(time * 8.3) * .065 + Math.sin(time * 13.7) * .045 + Math.sin(time * 4.1) * .04;
      fireLight.intensity = 16 * flicker;
      fireLight.position.x = firePosition.x + Math.sin(time * 3) * .035;
      fireLight.position.y = .74 + Math.sin(time * 6.7) * .035;
      coalMaterial.emissiveIntensity = 1.35 + flicker * .25;
      const lean = .08 + wind.gust * .12;
      flames.forEach((flame, i) => {
        flame.material.uniforms.uTime.value = time;
        flame.material.uniforms.uLean.value = lean;
        flame.scale.x = (i < 2 ? .44 : .3) * (1 + Math.sin(time * 3.5 + i) * .08);
      });
      if (sparks.visible) {
        for (let i = 0; i < sparkCount; i++) {
          const seed = sparkSeeds[i], life = ((time * seed.speed + seed.offset) % 4) / 4;
          const swirl = seed.angle + life * 1.4;
          const drift = life * life * (1.1 + wind.gust * 1.2);
          sparkPositions[i * 3] = firePosition.x + Math.cos(swirl) * (seed.radius + life * .45) + Math.sin(time + seed.offset) * life * .12 + wind.dir.x * drift;
          sparkPositions[i * 3 + 1] = .2 + life * (2.4 + seed.speed);
          sparkPositions[i * 3 + 2] = firePosition.z + Math.sin(swirl) * (seed.radius + life * .3) + wind.dir.y * drift;
          const glow = (1 - life) * Math.min(1, life * 15);
          sparkColors[i * 3] = 2.4 * glow; sparkColors[i * 3 + 1] = .75 * glow; sparkColors[i * 3 + 2] = .08 * glow;
        }
        sparkGeometry.attributes.position.needsUpdate = true;
        sparkGeometry.attributes.color.needsUpdate = true;
      }
      if (smoke.visible) {
        for (let i = 0; i < smokeCount; i++) {
          const life = ((time * .13 + i / smokeCount) % 1);
          const drift = life * (2.2 + wind.gust * 1.3);
          smokePositions[i * 3] = firePosition.x + wind.dir.x * drift + Math.sin(life * 8 + i) * life * .15;
          smokePositions[i * 3 + 1] = .6 + life * 3.4;
          smokePositions[i * 3 + 2] = firePosition.z + wind.dir.y * drift;
          smokeAges[i] = life;
        }
        smokeGeometry.attributes.position.needsUpdate = true;
        smokeGeometry.attributes.age.needsUpdate = true;
      }
    },
    /** Lowers the cost of the scene when the device struggles. */
    setDetail(level) {
      if (level !== 'low') return;
      sparkGeometry.setDrawRange(0, Math.min(sparkCount, 30));
      grass.setDensity(.5);
      launchpad.setDetail(level);
    },
    dispose() {
      for (const resource of resources) resource.dispose?.();
      ring.dispose();
      coals.dispose();
      fireLight.dispose();
      auroraKey.dispose();
      terrain.dispose();
      aurora.dispose();
      ocean.dispose();
      grass.dispose();
      snow.dispose();
      props.dispose();
      tent.dispose();
      launchpad.dispose();
      group.clear();
    },
  };
}
