import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { phoneClock } from '../phone/clock';

// Right of the fire: a woollen rug on the grass with a vintage radio (plays jazz) and a phone leaning
// against it (opens the phone interface, KB OS; its screen shows the same lock screen).
// Everything is procedural: a handful of meshes and a few small canvas textures.

/** The rug: center on the ground, turn (the side toward +z faces the camp's camera) and size in m. */
export const RUG = { x: 1.75, z: 1.6, angle: -.42, length: 2.1, depth: 1.45 };
const FRINGE = .07;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

function canvas(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, color = true) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function walnutTexture() {
  const [c, ctx] = canvas(512, 256);
  ctx.fillStyle = '#3b2412'; ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 260; i++) {
    const y = Math.random() * 256, h = .6 + Math.random() * 2.4;
    ctx.fillStyle = `rgba(${20 + Math.random() * 40},${8 + Math.random() * 20},${2 + Math.random() * 8},${.1 + Math.random() * .25})`;
    ctx.fillRect(0, y, 512, h);
  }
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = 'rgba(120,76,36,.16)'; ctx.lineWidth = 1;
    ctx.beginPath(); const y = Math.random() * 256; ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) ctx.lineTo(x, y + Math.sin(x * .03 + i) * 3);
    ctx.stroke();
  }
  return tex(c);
}

function grilleTexture() {
  const [c, ctx] = canvas(320, 288);
  ctx.fillStyle = '#6b5436'; ctx.fillRect(0, 0, 320, 288);
  for (let y = 0; y < 288; y += 4) for (let x = (y / 4) % 2 ? 0 : 2; x < 320; x += 4) {
    ctx.fillStyle = (x + y) % 8 ? '#43331f' : '#8a6f47'; ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = '#a58542'; ctx.lineWidth = 6;
  for (const x of [60, 110, 160, 210, 260]) { ctx.beginPath(); ctx.moveTo(x, 18); ctx.lineTo(x, 270); ctx.stroke(); }
  ctx.strokeStyle = '#c9a766'; ctx.lineWidth = 8; ctx.strokeRect(6, 6, 308, 276);
  return tex(c);
}

function dialTexture() {
  const [c, ctx] = canvas(384, 208);
  const g = ctx.createLinearGradient(0, 0, 0, 208); g.addColorStop(0, '#f2e2b8'); g.addColorStop(1, '#d6bf8a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 384, 208);
  ctx.strokeStyle = '#4a3320'; ctx.fillStyle = '#4a3320'; ctx.lineWidth = 2;
  ctx.font = '600 20px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('JAZZ · FM', 192, 44);
  for (let i = 0; i <= 40; i++) {
    const x = 36 + i * 8.55, long = i % 5 === 0;
    ctx.beginPath(); ctx.moveTo(x, 118); ctx.lineTo(x, long ? 90 : 102); ctx.stroke();
    if (long && i % 10 === 0) ctx.fillText(String(88 + i / 2), x, 82);
  }
  ctx.font = 'italic 17px Georgia, serif'; ctx.fillText('Radiodifusora', 192, 168);
  ctx.strokeStyle = '#9c7a43'; ctx.lineWidth = 5; ctx.strokeRect(3, 3, 378, 202);
  return tex(c);
}

/**
 * A woollen blanket in the Nordic manner: a warm red field with seed-stitch dots, cream and charcoal
 * borders with small diamonds, an eight-petal star in the middle, and fringes at both ends (the
 * texture is transparent between the strands).
 */
function rugTexture() {
  const W = 1024, H = 640, F = Math.round(FRINGE / (RUG.length + 2 * FRINGE) * W);
  const [c, ctx] = canvas(W, H);
  const x0 = F, x1 = W - F, bw = x1 - x0;
  const RED = '#7a2620', CREAM = '#e7dabd', CHARCOAL = '#2b2524', MUSTARD = '#c8943c';
  ctx.fillStyle = RED; ctx.fillRect(x0, 0, bw, H);
  ctx.fillStyle = '#8f342a';
  for (let row = 0; row * 22 < H; row++) for (let x = x0 + (row % 2) * 11; x < x1; x += 22) ctx.fillRect(x, row * 22 + 8, 4, 4);
  const band = (inset, size, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x0 + inset, inset, bw - 2 * inset, size); ctx.fillRect(x0 + inset, H - inset - size, bw - 2 * inset, size);
    ctx.fillRect(x0 + inset, inset, size, H - 2 * inset); ctx.fillRect(x1 - inset - size, inset, size, H - 2 * inset);
  };
  band(0, 14, CHARCOAL); band(14, 44, CREAM); band(58, 6, MUSTARD);
  const diamond = (cx, cy, r, color) => {
    ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fill();
  };
  for (let x = x0 + 52; x <= x1 - 52; x += 30) for (const y of [36, H - 36]) { diamond(x, y, 13, CHARCOAL); diamond(x, y, 5, RED); }
  for (let y = 82; y <= H - 82; y += 30) for (const x of [x0 + 36, x1 - 36]) { diamond(x, y, 13, CHARCOAL); diamond(x, y, 5, RED); }
  // The eight-petal star in the middle, and smaller diamonds on either side.
  const star = (cx, cy, R, color) => {
    ctx.fillStyle = color;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, r1 = R * .54;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a - .39) * r1, cy + Math.sin(a - .39) * r1);
      ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      ctx.lineTo(cx + Math.cos(a + .39) * r1, cy + Math.sin(a + .39) * r1);
      ctx.closePath(); ctx.fill();
    }
  };
  star(W / 2, H / 2, 182, CHARCOAL); star(W / 2, H / 2, 160, CREAM); star(W / 2, H / 2, 92, MUSTARD);
  diamond(W / 2, H / 2, 30, CHARCOAL); diamond(W / 2, H / 2, 12, CREAM);
  for (const dx of [-300, 300]) { diamond(W / 2 + dx, H / 2, 86, CHARCOAL); diamond(W / 2 + dx, H / 2, 66, CREAM); diamond(W / 2 + dx, H / 2, 40, RED); diamond(W / 2 + dx, H / 2, 14, MUSTARD); }
  // Wool: fine knit rows and a little irregularity in every stitch.
  const image = ctx.getImageData(x0, 0, bw, H);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const y = Math.floor(i / 4 / bw);
    const k = 1 + (Math.random() - .5) * .16 - (y % 3 === 0 ? .07 : 0);
    d[i] *= k; d[i + 1] *= k; d[i + 2] *= k;
  }
  ctx.putImageData(image, x0, 0);
  // Fringes: loose cream strands at both short ends.
  ctx.lineCap = 'round'; ctx.lineWidth = 3;
  for (let y = 6; y < H - 4; y += 7) {
    for (const [from, dir] of [[x0, -1], [x1, 1]]) {
      const length = F - 3 - Math.random() * 9;
      ctx.strokeStyle = Math.random() < .5 ? '#e2d3b4' : '#cdbb98';
      ctx.beginPath(); ctx.moveTo(from, y);
      ctx.quadraticCurveTo(from + dir * length * .5, y + (Math.random() - .5) * 6, from + dir * length, y + (Math.random() - .5) * 9);
      ctx.stroke();
    }
  }
  return tex(c);
}

/**
 * The phone's lock screen, as the phone interface (KB OS) shows it when it opens: the wallpaper, the
 * date, the time and a notification. `tick()` redraws it when the minute or the language changes.
 */
function lockScreen() {
  const W = 364, H = 772;
  const [c, ctx] = canvas(W, H);
  const texture = tex(c);
  const wallpaper = new Image();
  const font = (weight, size) => `${weight} ${size}px -apple-system, "SF Pro Display", "Segoe UI", system-ui, sans-serif`;
  const language = () => (document.documentElement.lang === 'en' ? 'en' : 'es');
  let shown = '', checked = 0;
  function draw() {
    const { time, date } = phoneClock(language());
    shown = time + date;
    if (wallpaper.naturalWidth) {
      const s = Math.max(W / wallpaper.naturalWidth, H / wallpaper.naturalHeight);
      const w = wallpaper.naturalWidth * s, h = wallpaper.naturalHeight * s;
      ctx.drawImage(wallpaper, (W - w) / 2, (H - h) / 2, w, h);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#140f30'); bg.addColorStop(.45, '#0d3b36'); bg.addColorStop(1, '#05080b');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    }
    const shade = ctx.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(0,0,0,.18)'); shade.addColorStop(.45, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.font = font(600, 19); ctx.fillText(date, W / 2, 104);
    ctx.font = font(700, 100); ctx.fillText(time, W / 2, 198);
    // A notification near the bottom (its text is too small to read from the camp), and the home bar.
    ctx.fillStyle = 'rgba(22,24,30,.58)'; ctx.beginPath(); ctx.roundRect(14, H - 196, W - 28, 84, 22); ctx.fill();
    ctx.fillStyle = '#e8578a'; ctx.beginPath(); ctx.roundRect(28, H - 180, 36, 36, 9); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.roundRect(76, H - 178, 120, 11, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.roundRect(76, H - 158, W - 120, 9, 4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(76, H - 142, W - 170, 9, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.roundRect(W / 2 - 60, H - 16, 120, 5, 3); ctx.fill();
    texture.needsUpdate = true;
  }
  wallpaper.onload = draw;
  wallpaper.src = '/assets/kbos-wallpaper.webp';
  draw();
  return {
    texture,
    tick() {
      const now = performance.now();
      if (now - checked < 1000) return;
      checked = now;
      const { time, date } = phoneClock(language());
      if (time + date !== shown) draw();
    },
  };
}

/** `heightAt(x, z)` is the ground height, so the rug lies on it and the radio and phone rest on the rug. */
export function createProps({ quality = 'high', heightAt = () => 0 } = {}) {
  const group = new THREE.Group(); group.name = 'Radio y móvil';
  const disposables = [];
  const track = item => { disposables.push(item); return item; };
  const cos = Math.cos(RUG.angle), sin = Math.sin(RUG.angle);
  /** A point on the rug, given in the rug's own axes (u along its length, v across). */
  const onRug = (u, v) => new THREE.Vector3(RUG.x + u * cos + v * sin, 0, RUG.z - u * sin + v * cos);

  // ---- the rug: follows the ground, with soft wrinkles; the fringes lie flat on the grass
  const rugGeo = track(new THREE.PlaneGeometry(RUG.length + 2 * FRINGE, RUG.depth, 36, 24));
  rugGeo.rotateX(-Math.PI / 2);
  const rugPos = rugGeo.attributes.position;
  for (let i = 0; i < rugPos.count; i++) {
    const u = rugPos.getX(i), v = rugPos.getZ(i);
    const ground = onRug(u, v);
    const fringe = Math.abs(u) > RUG.length / 2;
    const wrinkle = (Math.sin(u * 7.3 + v * 2.1) + Math.sin(v * 9.7 - u * 3.3)) * .003;
    rugPos.setY(i, heightAt(ground.x, ground.z) + (fringe ? .006 : .014 + wrinkle));
  }
  rugGeo.computeVertexNormals();
  const rug = new THREE.Mesh(rugGeo, track(new THREE.MeshStandardMaterial({ map: track(rugTexture()), roughness: .96, alphaTest: .5 })));
  rug.name = 'Alfombra';
  rug.position.set(RUG.x, 0, RUG.z);
  rug.rotation.y = RUG.angle;
  rug.receiveShadow = true;
  group.add(rug);

  // ---- radio, at the back of the rug's half nearest the fire (so it and the phone also show in a
  // narrow portrait view), facing the camp
  const radio = new THREE.Group(); radio.name = 'Radio';
  const radioSpot = onRug(-.35, -.3);
  radio.position.set(radioSpot.x, heightAt(radioSpot.x, radioSpot.z) + .02, radioSpot.z);
  radio.rotation.y = RUG.angle + .05;
  const wood = track(new THREE.MeshStandardMaterial({ map: track(walnutTexture()), roughness: .62, metalness: .05 }));
  const body = new THREE.Mesh(track(new RoundedBoxGeometry(.64, .38, .27, 5, .045)), wood);
  body.position.y = .21; body.castShadow = body.receiveShadow = true; radio.add(body);
  const front = .1365;
  const grille = new THREE.Mesh(track(new THREE.PlaneGeometry(.3, .27)), track(new THREE.MeshStandardMaterial({ map: track(grilleTexture()), roughness: 1 })));
  grille.position.set(-.14, .205, front); radio.add(grille);
  const dialMat = track(new THREE.MeshStandardMaterial({ map: track(dialTexture()), roughness: .5, emissive: new THREE.Color('#ffbe6a'), emissiveMap: null, emissiveIntensity: 0 }));
  const dial = new THREE.Mesh(track(new THREE.PlaneGeometry(.24, .13)), dialMat);
  dial.position.set(.14, .285, front); radio.add(dial);
  const needle = new THREE.Mesh(track(new THREE.BoxGeometry(.004, .075, .002)), track(new THREE.MeshBasicMaterial({ color: '#b3261e' })));
  needle.position.set(.14, .285, front + .002); radio.add(needle);
  const glow = new THREE.Mesh(track(new THREE.PlaneGeometry(.26, .15)),
    track(new THREE.MeshBasicMaterial({ color: '#ffb35a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })));
  glow.position.set(.14, .285, front + .003); radio.add(glow);
  const knobMat = track(new THREE.MeshStandardMaterial({ color: '#1d1511', roughness: .4, metalness: .3 }));
  const ring = track(new THREE.MeshStandardMaterial({ color: '#b08c4c', roughness: .35, metalness: .8 }));
  const knobGeo = track(new THREE.CylinderGeometry(.03, .034, .036, 24)); const ringGeo = track(new THREE.TorusGeometry(.034, .004, 8, 24));
  const knobs = [];
  for (const x of [.08, .2]) {
    const k = new THREE.Mesh(knobGeo, knobMat); k.rotation.x = Math.PI / 2; k.position.set(x, .12, front + .014);
    const r = new THREE.Mesh(ringGeo, ring); r.position.set(x, .12, front + .003); radio.add(k, r); knobs.push(k);
  }
  const footGeo = track(new THREE.CylinderGeometry(.018, .02, .03, 12));
  for (const [x, z] of [[-.26, -.09], [.26, -.09], [-.26, .09], [.26, .09]]) {
    const f = new THREE.Mesh(footGeo, knobMat); f.position.set(x, .015, z); radio.add(f);
  }
  group.add(radio);

  // ---- phone: stands on the rug leaning back against the radio's front left corner, its screen
  // toward the camp (its top touches the radio's front, just past the edge of the grille)
  const phone = new THREE.Group(); phone.name = 'Móvil';
  const lean = .3;
  const phoneSpot = new THREE.Vector3(-.31, 0, front + .41 * Math.sin(lean) + .014).applyAxisAngle(Y_AXIS, radio.rotation.y).add(radio.position);
  phone.position.set(phoneSpot.x, heightAt(phoneSpot.x, phoneSpot.z) + .016, phoneSpot.z);
  phone.rotation.order = 'YXZ';
  phone.rotation.set(-lean, radio.rotation.y, 0);
  const shell = track(new THREE.MeshStandardMaterial({ color: '#17181c', roughness: .35, metalness: .7 }));
  const pBody = new THREE.Mesh(track(new RoundedBoxGeometry(.2, .41, .024, 4, .022)), shell);
  pBody.position.y = .205; pBody.castShadow = true; phone.add(pBody);
  const lock = lockScreen();
  const screenMat = track(new THREE.MeshBasicMaterial({ map: track(lock.texture), toneMapped: false }));
  const screen = new THREE.Mesh(track(new THREE.PlaneGeometry(.182, .386)), screenMat);
  screen.position.set(0, .205, .0125); phone.add(screen);
  const island = new THREE.Mesh(track(new THREE.CircleGeometry(.0085, 16)), track(new THREE.MeshBasicMaterial({ color: '#050506' })));
  island.position.set(0, .386, .0128); phone.add(island);
  const sideGeo = track(new THREE.BoxGeometry(.004, .05, .008));
  const s1 = new THREE.Mesh(sideGeo, shell); s1.position.set(.102, .27, 0); phone.add(s1);
  const s2 = new THREE.Mesh(sideGeo, shell); s2.position.set(-.102, .3, 0); phone.add(s2);
  const screenLight = new THREE.PointLight(0x8fd2ff, quality === 'low' ? 0 : .45, 1.4, 2);
  screenLight.position.set(0, .22, .22); phone.add(screenLight);
  group.add(phone);

  let radioOn = false, radioLevel = 0;
  const tmp = new THREE.Vector3();
  return {
    group, radio, phone,
    setRadioOn(on) { radioOn = Boolean(on); },
    isRadioOn: () => radioOn,
    radioPoint: () => { radio.updateMatrixWorld(true); return radio.localToWorld(tmp.set(0, .5, .1)).clone(); },
    phonePoint: () => { phone.updateMatrixWorld(true); return phone.localToWorld(tmp.set(0, .205, .02)).clone(); },
    /** Where the camera goes to read the phone: in front of the screen and a little above it. */
    phoneView: () => {
      phone.updateMatrixWorld(true);
      const screenCenter = phone.localToWorld(tmp.set(0, .205, .02)).clone();
      const facing = new THREE.Vector3(0, 0, 1).transformDirection(phone.matrixWorld);
      return screenCenter.addScaledVector(facing, .9).add(new THREE.Vector3(0, .12, 0));
    },
    /** The four corners of the phone's screen in world space (the phone interface grows out of them). */
    phoneScreenCorners: () => {
      phone.updateMatrixWorld(true);
      return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => phone.localToWorld(new THREE.Vector3(x * .091, .205 + y * .193, .0125)));
    },
    update(time) {
      radioLevel += ((radioOn ? 1 : 0) - radioLevel) * .08;
      const beat = radioOn ? .5 + .5 * Math.sin(time * 2.4) : 0;
      glow.material.opacity = radioLevel * (.2 + beat * .12);
      dialMat.emissiveIntensity = radioLevel * .25;
      needle.position.x = .14 + (radioOn ? Math.sin(time * .35) * .085 : -.085 * (1 - radioLevel));
      knobs.forEach((k, i) => { k.rotation.y = radioOn ? Math.sin(time * .2 + i) * .15 : 0; });
      lock.tick();
      const pulse = .9 + .1 * Math.sin(time * 1.6);
      screenMat.color.setScalar(pulse);
      screenLight.intensity = (quality === 'low' ? 0 : .45) * pulse;
    },
    dispose() { disposables.forEach(item => item.dispose?.()); },
  };
}
