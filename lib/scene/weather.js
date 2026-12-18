import * as THREE from 'three';
import { randomSequence } from './coast.js';

// A few dry snowflakes blowing across the camp. The sky stays clear for the aurora, so it is only a
// light flurry. The flakes fall and drift in the vertex shader inside a box around the camera that
// wraps around, so nothing is updated per flake on the CPU. Not shown with reduced motion.

const BOX_MIN = new THREE.Vector3(-14, -1, -16);
const BOX_SIZE = new THREE.Vector3(28, 10, 24);
const COUNT = { high: 450, medium: 280, low: 0 };

export function createSnow({ quality = 'high', windDir }) {
  const count = COUNT[quality] ?? 0;
  const random = randomSequence(4242);
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = random();
  const geometry = new THREE.BufferGeometry();
  // The positions are computed in the shader; this attribute only fixes the vertex count.
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
  const drift = new THREE.Vector2();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDrift: { value: drift },
      uBoxMin: { value: BOX_MIN },
      uBoxSize: { value: BOX_SIZE },
      uResolution: { value: Math.min(window.innerHeight, 1200) },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform vec2 uDrift;
      uniform vec3 uBoxMin;
      uniform vec3 uBoxSize;
      uniform float uResolution;
      varying float vAlpha;
      void main() {
        vec3 p = aSeed.xyz * uBoxSize;
        p.y -= uTime * (.45 + aSeed.w * .45);
        p.xz += uDrift + vec2(sin(uTime * .7 + aSeed.w * 30.), cos(uTime * .55 + aSeed.w * 17.)) * .3;
        p = mod(p, uBoxSize) + uBoxMin;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((.018 + aSeed.w * .014) * uResolution / -mv.z, 1., 4.5);
        // Fade in at the top of the box and out near the ground and far away, so the wrap never pops.
        float y = (p.y - uBoxMin.y) / uBoxSize.y;
        vAlpha = smoothstep(0., .08, y) * smoothstep(1., .85, y) * (1. - smoothstep(9., 15., -mv.z));
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - .5);
        gl_FragColor = vec4(vec3(.62, .68, .74), (1. - smoothstep(.15, .5, d)) * vAlpha * .55);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'Nieve';
  points.frustumCulled = false;
  points.renderOrder = 3;
  points.visible = count > 0;
  let last = 0;
  return {
    points,
    /** `gust` scales how fast the flakes blow downwind. */
    update(time, gust) {
      const dt = Math.min(.1, Math.max(0, time - last));
      last = time;
      material.uniforms.uTime.value = time;
      const speed = .8 + gust * 1.6;
      drift.x = (drift.x + windDir.x * speed * dt) % BOX_SIZE.x;
      drift.y = (drift.y + windDir.y * speed * dt) % BOX_SIZE.z;
    },
    dispose() { geometry.dispose(); material.dispose(); },
  };
}
