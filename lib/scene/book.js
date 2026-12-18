import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const WIDTH = 1.7;
const HEIGHT = 2.4;
const clamp = THREE.MathUtils.clamp;

function rng(seed = 27) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// No `willReadFrequently`: that hint makes the browser draw on the CPU. These canvases are drawn once
// and read back at most once, so drawing on the GPU is much faster.
function canvas(width, height = width) {
  const element = document.createElement('canvas');
  element.width = width; element.height = height;
  return [element, element.getContext('2d')];
}

function texture(element, renderer, color = true) {
  const result = new THREE.CanvasTexture(element);
  if (color) result.colorSpace = THREE.SRGBColorSpace;
  result.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  return result;
}

// Turns a height field (0–255 values, in memory) into a tangent-space normal map.
function normalMapFromHeights(heights, w, h, strength) {
  const [out, ctx] = canvas(w, h);
  const img = ctx.createImageData(w, h);
  const d = img.data, k = strength / 255;
  for (let y = 0; y < h; y++) {
    const row = y * w, up = (y > 0 ? y - 1 : y) * w, down = (y < h - 1 ? y + 1 : y) * w;
    for (let x = 0; x < w; x++) {
      const left = x > 0 ? x - 1 : x, right = x < w - 1 ? x + 1 : x;
      const dx = (heights[row + right] - heights[row + left]) * k;
      const dy = (heights[down + x] - heights[up + x]) * k;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const p = (row + x) * 4;
      d[p] = (-dx * inv * .5 + .5) * 255;
      d[p + 1] = (dy * inv * .5 + .5) * 255;
      d[p + 2] = (inv * .5 + .5) * 255;
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

// Converts a canvas's luminance into a tangent-space normal map (cheap, one-off at load).
function normalFromCanvas(source, strength = 2) {
  const w = source.width, h = source.height;
  const src = source.getContext('2d').getImageData(0, 0, w, h).data;
  const heights = new Float32Array(w * h);
  for (let i = 0, p = 0; i < heights.length; i++, p += 4) heights[i] = src[p] * .3 + src[p + 1] * .58 + src[p + 2] * .12;
  return normalMapFromHeights(heights, w, h, strength);
}

// Seeded pores and overlapping wrinkles give the leather a quiet, irregular relief. The pattern is
// laid out in units of `1 / scale` pixels, so a smaller canvas holds the same leather.
function leatherCanvas(width, height, seed = 8, scale = 1) {
  const [surface, ctx] = canvas(width, height);
  const random = rng(seed);
  const pixels = ctx.createImageData(width, height);
  const W = width / scale, H = height / scale, short = Math.min(W, H), cornerSize = short * .13;
  for (let y = 0; y < height; y++) {
    const Y = y / scale;
    const rowWave = Math.sin(Y * .011) * 3, rowCloud = Math.sin(Y * .031) * 2, cy = Math.min(Y, H - Y);
    for (let x = 0; x < width; x++) {
      const X = x / scale;
      const n = random() * 13;
      const cloud = Math.sin(X * .019 + rowWave) * 4 + rowCloud;
      const cx = Math.min(X, W - X);
      const edge = Math.min(cx, cy) / short;
      const corner = Math.max(0, 1 - Math.sqrt(cx * cx + cy * cy) / cornerSize) * 34;
      const wear = Math.max(0, 1 - edge * 11) * (22 + n) + corner;
      const p = (y * width + x) * 4;
      pixels.data[p] = 53 + n + cloud + wear;
      pixels.data[p + 1] = 29 + n * .7 + cloud * .6 + wear * .59;
      pixels.data[p + 2] = 17 + n * .4 + cloud * .35 + wear * .31;
      pixels.data[p + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  ctx.save(); ctx.scale(scale, scale);
  for (let i = 0; i < 1500; i++) {
    const x = random() * W, y = random() * H;
    ctx.strokeStyle = i % 3 ? 'rgba(13,6,2,.14)' : 'rgba(156,111,65,.1)';
    ctx.lineWidth = .4 + random() * 1.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + 12, y - 3, x + 20, y + 12, x + 36 + random() * 60, y + random() * 25);
    ctx.stroke();
  }
  // Patina: dark grease stains, rubbed pale patches and fine scuffs, like a volume handled for centuries.
  for (let i = 0; i < 70; i++) {
    const x = random() * W, y = random() * H, r = 25 + random() * 150;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const rubbed = i % 3 === 0;
    g.addColorStop(0, rubbed ? 'rgba(160,112,66,.14)' : 'rgba(8,3,1,.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 320; i++) {
    const x = random() * W, y = random() * H, a = random() * Math.PI, l = 15 + random() * 110;
    ctx.strokeStyle = `rgba(${190 + random() * 40},${140 + random() * 40},${95 + random() * 30},${.05 + random() * .12})`;
    ctx.lineWidth = .5 + random() * 1.2; ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  ctx.restore();
  return surface;
}

function flourish(ctx, x, y, scale = 1, flipX = 1, flipY = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(scale * flipX, scale * flipY);
  ctx.strokeStyle = '#b99755'; ctx.lineWidth = 2.4;
  const paths = [
    [0, 0, 90, 4, 126, 25, 120, 67, 115, 105, 65, 105, 63, 75, 62, 53, 92, 51, 95, 72],
    [0, 0, 4, 90, 25, 126, 67, 120, 105, 115, 105, 65, 75, 63, 53, 62, 51, 92, 72, 95],
    [3, 3, 40, 42, 50, 41, 42, 18, 32, -8, 14, 17, 37, 37],
  ];
  paths.forEach(points => {
    ctx.beginPath(); ctx.moveTo(points[0], points[1]);
    for (let i = 2; i + 5 < points.length; i += 6) ctx.bezierCurveTo(...points.slice(i, i + 6));
    ctx.stroke();
  });
  for (let i = 0; i < 9; i++) {
    const angle = i * .24;
    const px = 21 + Math.cos(angle) * 125, py = 20 + Math.sin(angle) * 95;
    ctx.beginPath(); ctx.ellipse(px, py, 9, 3, angle + .5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(170,137,73,.7)'; ctx.fill();
  }
  ctx.restore();
}

async function createCoverMaps(renderer) {
  // The design is laid out on a 1536×2048 board and drawn at two thirds of that: held up to the face
  // the cover spans about a screen's height, so this is still about one texel per pixel at 1080p,
  // with less than half the pixels to compute and upload.
  const width = 1536, height = 2048, s = 2 / 3;
  const pw = Math.round(width * s), ph = Math.round(height * s);
  const surface = leatherCanvas(pw, ph, 8, s);
  const ctx = surface.getContext('2d');
  ctx.save(); ctx.scale(s, s);
  ctx.strokeStyle = '#a38245'; ctx.lineWidth = 4;
  ctx.strokeRect(64, 64, width - 128, height - 128);
  ctx.lineWidth = 1.5; ctx.strokeRect(78, 78, width - 156, height - 156);
  ctx.strokeStyle = '#3b2413'; ctx.lineWidth = 7; ctx.strokeRect(160, 269, 1216, 1532);
  ctx.strokeStyle = '#ad8847'; ctx.lineWidth = 2; ctx.strokeRect(165, 274, 1206, 1522);
  flourish(ctx, 99, 99, .8); flourish(ctx, width - 99, 99, .8, -1, 1);
  flourish(ctx, 99, height - 99, .8, 1, -1); flourish(ctx, width - 99, height - 99, .8, -1, -1);

  // El retrato de la cubierta se sustituye por el mismo monograma KB de la interfaz.
  ctx.save();
  ctx.translate(width / 2, height / 2 + 120);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d4b57e'; ctx.strokeStyle = '#6e4d24'; ctx.lineWidth = 5;
  // Shadows ignore the canvas scale, so they are scaled by hand to keep the original look.
  ctx.shadowColor = '#0d0703'; ctx.shadowBlur = 24 * s; ctx.shadowOffsetY = 14 * s;
  ctx.font = '500 660px "Cormorant Garamond", Georgia, serif';
  ctx.strokeText('K', -105, 0); ctx.fillText('K', -105, 0);
  ctx.font = '500 510px "Cormorant Garamond", Georgia, serif';
  ctx.strokeText('B', 135, 20); ctx.fillText('B', 135, 20);
  ctx.restore();

  // Aged vignette: darker, grimy edges and a faint warm tarnish over the foil.
  const vg = ctx.createRadialGradient(width / 2, height / 2, height * .22, width / 2, height / 2, height * .72);
  vg.addColorStop(0, 'rgba(20,9,3,0)'); vg.addColorStop(1, 'rgba(14,6,2,.5)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, width, height);
  const spots = rng(55);
  for (let i = 0; i < 28; i++) {
    const x = spots() * width, y = spots() * height, r = 20 + spots() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(25,12,5,.16)'); g.addColorStop(1, 'rgba(25,12,5,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.restore();

  // Maps come from the same surface, so every scratch remains registered to its relief. The relief
  // stays in memory (it only feeds the normal map), and roughness and metalness share one texture:
  // three reads roughness from its green channel and metalness from its blue one.
  const pixels = ctx.getImageData(0, 0, pw, ph).data;
  const heights = new Float32Array(pw * ph);
  const [packedCanvas, packedCtx] = canvas(pw, ph);
  const packed = packedCtx.createImageData(pw, ph);
  const random = rng(91);
  for (let i = 0, p = 0; i < heights.length; i++, p += 4) {
    const r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
    heights[i] = 100 + (r * .3 + g * .58 + b * .12) * .23 + random() * 14;
    const isFoil = r > 140 && g / r > .68 && g / r < .88 && b / r < .66;
    packed.data[p] = 255;
    packed.data[p + 1] = isFoil ? 124 + random() * 50 : 205 + random() * 40;
    packed.data[p + 2] = isFoil ? 155 : 0;
    packed.data[p + 3] = 255;
  }
  packedCtx.putImageData(packed, 0, 0);
  const roughnessMetalness = texture(packedCanvas, renderer, false);
  return {
    map: texture(surface, renderer),
    // A texel is now 1.5 board pixels wide: a slightly gentler slope keeps the stamped relief as deep as before.
    normalMap: texture(normalMapFromHeights(heights, pw, ph, 3 * .8), renderer, false),
    roughnessMap: roughnessMetalness, metalnessMap: roughnessMetalness,
  };
}

function noise2(x, y) {
  // Blobby low-frequency hash so age spots cluster instead of looking like static.
  const a = Math.sin(Math.floor(x / 14) * 12.9898 + Math.floor(y / 14) * 78.233) * 43758.5453;
  return a - Math.floor(a);
}

function createPaperMaps(renderer) {
  const [surface, ctx] = canvas(1024, 1440);
  const random = rng(17);
  const pixels = ctx.createImageData(1024, 1440);
  // What depends only on the column: the browned fore-edge and the shadow where pages bend into the spine.
  const columnBurn = new Float32Array(1024);
  for (let x = 0; x < 1024; x++) {
    const edge = Math.min(x, 1024 - x) / 512;
    columnBurn[x] = Math.pow(1 - edge, 15) * 38 + Math.pow(Math.max(0, 1 - x / 150), 2) * 26;
  }
  for (let y = 0; y < 1440; y++) {
    const rowWave = Math.sin(y * .008) * 2;
    for (let x = 0; x < 1024; x++) {
      const p = (y * 1024 + x) * 4;
      const n = random() * 11 + Math.sin(x * .02 + rowWave) * 3;
      const foxing = noise2(x, y) > .9 ? 24 : 0;                // small age spots
      const burn = columnBurn[x] + foxing;
      pixels.data[p] = 212 + n - burn;
      pixels.data[p + 1] = 188 + n - burn * 1.2;
      pixels.data[p + 2] = 139 + n - burn * 1.1;
      pixels.data[p + 3] = 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  // Fibres: 17 000 short strokes, gathered into one path per shade instead of one draw each.
  const fibres = Array.from({ length: 8 }, () => new Path2D());
  for (let i = 0; i < 17000; i++) {
    const x = random() * 1024, y = random() * 1440, alpha = random() * .10;
    const path = fibres[Math.min(7, Math.floor(alpha / .10 * 8))];
    path.moveTo(x, y); path.lineTo(x + random() * 9, y + random() * 2);
  }
  ctx.lineWidth = .7;
  fibres.forEach((path, k) => { ctx.strokeStyle = `rgba(99,66,29,${((k + .5) / 8 * .10).toFixed(4)})`; ctx.stroke(path); });
  for (let i = 0; i < 4; i++) { // tide-line water stains
    const x = 120 + random() * 780, y = 140 + random() * 1160, r = 60 + random() * 150;
    const g = ctx.createRadialGradient(x, y, r * .55, x, y, r);
    g.addColorStop(0, 'rgba(120,84,40,0)'); g.addColorStop(.86, 'rgba(120,84,40,.10)'); g.addColorStop(1, 'rgba(120,84,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  const [plainSurface, plainCtx] = canvas(1024, 1440);
  plainCtx.drawImage(surface, 0, 0);
  const plain = texture(plainSurface, renderer);
  ctx.strokeStyle = '#775e3b'; ctx.lineWidth = 1.7; ctx.strokeRect(82, 86, 860, 1268);
  ctx.lineWidth = .6; ctx.strokeRect(90, 94, 844, 1252);
  ctx.textAlign = 'center'; ctx.fillStyle = '#4a3320';
  ctx.font = '21px "Cinzel", Georgia, serif'; ctx.fillText('DEL INGENIO Y LA MEMORIA', 512, 206);
  ctx.font = '79px "Cinzel", Georgia, serif'; ctx.fillText('CODEX', 512, 420); ctx.fillText('OPERUM', 512, 518);
  ctx.font = 'italic 28px Georgia, serif'; ctx.fillText('Un libro de ideas, oficio y exploración', 512, 608);
  ctx.font = '30px Georgia, serif'; ctx.fillText('Kevin Stiven', 512, 820); ctx.fillText('Buesaquillo Timarán', 512, 865);
  ctx.font = '43px Georgia, serif'; ctx.fillText('❧', 512, 1004);
  ctx.font = '20px Georgia, serif'; ctx.fillText('PORTAFOLIO PERSONAL', 512, 1160); ctx.fillText('MMXXVI', 512, 1210);
  return { plain, title: texture(surface, renderer) };
}

function createPageEdgeMap(renderer) {
  const [surface, ctx] = canvas(512, 512);
  const random = rng(1);
  ctx.fillStyle = '#9a8359'; ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const lum = 112 + random() * 62;
    ctx.strokeStyle = `rgb(${lum + 26},${lum + 9},${lum - 23})`;
    ctx.lineWidth = .6 + random(); ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= 512; x += 16) ctx.lineTo(x, y + Math.sin(x * .03 + y) * .65);
    ctx.stroke();
  }
  return texture(surface, renderer);
}

function makeDeckleLeaf(width, height, depth, phase = 0) {
  const geometry = new THREE.PlaneGeometry(width, height, 22, 30);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    let x = points.getX(i), y = points.getY(i);
    const edge = Math.pow(Math.abs(x) / (width / 2), 6);
    const wave = Math.sin(y * 36 + phase) * .0015;
    x += Math.sin(y * 112 + phase) * .002 * edge;
    y += Math.sin(x * 73 + phase) * .0018;
    // Paper rises gently away from the gutter and curls slightly at the fore-edge.
    const u = (x + width / 2) / width;
    const bow = Math.sin(Math.min(1, u * 1.15) * Math.PI) * .012 * (1 - u * .35);
    points.setXYZ(i, x, y, depth + bow + wave * edge);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export async function createBook({ renderer } = {}) {
  const group = new THREE.Group(); group.name = 'Codex Operum — bound volume';
  const coverMaps = await createCoverMaps(renderer);
  const leatherCv = leatherCanvas(512, 1024, 18);
  const leatherMap = texture(leatherCv, renderer);
  const leatherNormal = texture(normalFromCanvas(leatherCv, 4), renderer, false);
  // Subtle studio-style reflections (cheap, one PMREM texture) give leather and brass a real sheen.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envRT = pmrem.fromScene(room, .04);
  room.dispose();
  pmrem.dispose();
  const envMap = envRT.texture;
  const leather = new THREE.MeshStandardMaterial({ color: '#b9a18b', map: leatherMap, normalMap: leatherNormal, normalScale: new THREE.Vector2(.9, .9), roughness: .86, envMap, envMapIntensity: .22 });
  const edgeLeather = new THREE.MeshStandardMaterial({ color: '#563923', map: leatherMap, normalMap: leatherNormal, normalScale: new THREE.Vector2(1.2, 1.2), roughness: .9, envMap, envMapIntensity: .2 });
  const front = new THREE.MeshStandardMaterial({ ...coverMaps, color: '#ffffff', normalScale: new THREE.Vector2(.8, .8), roughness: 1, metalness: .65, envMap, envMapIntensity: .6 });
  const { plain, title } = createPaperMaps(renderer);
  const paper = new THREE.MeshStandardMaterial({ map: plain, color: '#dcc79d', roughness: .99, side: THREE.DoubleSide });
  const endPaper = new THREE.MeshStandardMaterial({ map: plain, color: '#bca377', roughness: .99 });
  const titlePaper = new THREE.MeshStandardMaterial({ map: title, roughness: .98, side: THREE.DoubleSide });
  const edgesMap = createPageEdgeMap(renderer);
  const pageEdge = new THREE.MeshStandardMaterial({ map: edgesMap, bumpMap: edgesMap, bumpScale: .008, roughness: .99 });
  const brass = new THREE.MeshStandardMaterial({ color: '#85693c', metalness: .8, roughness: .5, envMap, envMapIntensity: 1 });
  const wornGold = new THREE.MeshStandardMaterial({ color: '#a08048', metalness: .75, roughness: .52, envMap, envMapIntensity: .9 });

  function addMesh(geometry, material, parent, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(x, y, z);
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }

  // Separate rounded boards make the thickness readable from any grazing angle.
  const boardGeometry = new RoundedBoxGeometry(WIDTH, HEIGHT, .085, 4, .025);
  addMesh(boardGeometry, [edgeLeather, edgeLeather, edgeLeather, edgeLeather, endPaper, leather], group, 0, 0, -.193);
  const coverPivot = new THREE.Group(); coverPivot.name = 'front-cover-hinge';
  coverPivot.position.set(-WIDTH / 2, 0, .168); group.add(coverPivot);
  addMesh(boardGeometry.clone(), [edgeLeather, edgeLeather, edgeLeather, edgeLeather, front, endPaper], coverPivot, WIDTH / 2, 0, .032);

  // Sewing and compressed signatures remain visible below the oversized boards.
  const bookBlock = addMesh(new RoundedBoxGeometry(1.59, 2.29, .285, 2, .014),
    [pageEdge, pageEdge, pageEdge, pageEdge, paper, paper], group, .018, 0, -.004);
  bookBlock.name = 'aged-paper-signatures';
  for (let i = 0; i < 43; i++) {
    const z = -.139 + i * .0067;
    const w = 1.597 + Math.sin(i * 2.73) * .009;
    const h = 2.292 + Math.cos(i * 3.17) * .006;
    const outline = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-.777, h / 2, z), new THREE.Vector3(w / 2 + .018, h / 2, z),
      new THREE.Vector3(w / 2 + .018, -h / 2, z), new THREE.Vector3(-.777, -h / 2, z),
    ]);
    const line = new THREE.Line(outline, new THREE.LineBasicMaterial({ color: i % 5 ? '#b59e73' : '#7f6a48', transparent: true, opacity: .5 }));
    group.add(line);
  }

  const pageTarget = new THREE.Object3D(); pageTarget.position.set(.018, 0, .149); group.add(pageTarget);
  addMesh(makeDeckleLeaf(1.58, 2.28, 0, 2), titlePaper, group, .018, 0, .145);

  // The hollow outside curve and raised cords are physically modeled, not printed.
  const spine = addMesh(new RoundedBoxGeometry(.16, 2.4, .44, 5, .065), leather, group, -.825, 0, -.003);
  spine.name = 'rounded-leather-spine';
  for (const y of [-.88, -.46, 0, .46, .88]) {
    addMesh(new RoundedBoxGeometry(.177, .052, .454, 3, .02), edgeLeather, group, -.834, y, -.003);
    addMesh(new RoundedBoxGeometry(.18, .008, .459, 2, .003), wornGold, group, -.834, y + .019, -.003);
    addMesh(new RoundedBoxGeometry(.18, .006, .459, 2, .002), brass, group, -.834, y - .02, -.003);
  }

  // Gold-stamped title panel on the spine, between two cords (reads bottom-to-top like old bindings).
  const [labelCv, lctx] = canvas(256, 1024);
  lctx.fillStyle = '#2a170c'; lctx.fillRect(0, 0, 256, 1024);
  lctx.strokeStyle = '#a58542'; lctx.lineWidth = 6; lctx.strokeRect(12, 12, 232, 1000);
  lctx.save(); lctx.translate(128, 512); lctx.rotate(-Math.PI / 2);
  lctx.fillStyle = '#c9a766'; lctx.textAlign = 'center'; lctx.textBaseline = 'middle';
  lctx.font = '600 92px "Cinzel", Georgia, serif'; lctx.fillText('CODEX OPERUM', 0, -8);
  lctx.font = '46px Georgia, serif'; lctx.fillStyle = '#a58a58'; lctx.fillText('✦  MMXXVI  ✦', 0, 74);
  lctx.restore();
  const labelMat = new THREE.MeshStandardMaterial({ map: texture(labelCv, renderer), roughness: .75, metalness: .25, envMap, envMapIntensity: .5 });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(.31, 1.1), labelMat);
  label.rotation.y = -Math.PI / 2; label.position.set(-.9265, 0, -.003);
  group.add(label);

  // Thin chased brass corners protect the leather without turning the book into a metal prop.
  function corner(parent, x, y, flipX, flipY, z) {
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(.19, 0); shape.lineTo(.19, .025);
    shape.quadraticCurveTo(.067, .026, .026, .18); shape.lineTo(0, .18); shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: .006, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .002, bevelThickness: .002 });
    const piece = addMesh(geometry, brass, parent, x, y, z); piece.scale.set(flipX, flipY, 1);
    const rivet = addMesh(new THREE.SphereGeometry(.009, 10, 6), wornGold, parent,
      x + .032 * flipX, y + .032 * flipY, z + .009); rivet.scale.z = .35;
  }
  corner(coverPivot, .04, -1.16, 1, 1, .079);
  corner(coverPivot, 1.66, -1.16, -1, 1, .079);
  corner(coverPivot, .04, 1.16, 1, -1, .079);
  corner(coverPivot, 1.66, 1.16, -1, -1, .079);

  // A narrow oxblood ribbon hangs naturally beyond the bottom page edge.
  const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(.048, .38, 2, 10),
    new THREE.MeshStandardMaterial({ color: '#61251a', roughness: .95, side: THREE.DoubleSide }));
  const ribbonVertices = ribbon.geometry.attributes.position;
  for (let i = 0; i < ribbonVertices.count; i++) {
    const y = ribbonVertices.getY(i); ribbonVertices.setZ(i, Math.sin(y * 16) * .018);
  }
  ribbon.geometry.computeVertexNormals(); ribbon.position.set(.51, -1.19, .04); ribbon.rotation.z = -.055; group.add(ribbon);

  const leaves = [];
  for (let i = 0; i < 3; i++) {
    const hinge = new THREE.Group(); hinge.position.set(-.777, 0, .15 + i * .002);
    const leaf = addMesh(makeDeckleLeaf(1.58, 2.28, 0, i), paper, hinge, .79, 0, 0);
    leaf.castShadow = true; group.add(hinge); leaves.push(hinge);
  }
  // Full-page artwork is revealed when the loose front flyleaves have opened.
  let openness = 0;
  function setOpen(progress) {
    openness = clamp(progress, 0, 1);
    coverPivot.rotation.y = -Math.PI * .94 * openness;
    leaves.forEach((leaf, i) => {
      const t = clamp((openness - .2 - i * .08) / (.8 - i * .08), 0, 1);
      leaf.rotation.y = -Math.PI * .985 * t;
    });
  }

  function update(time) {
    ribbon.rotation.x = Math.sin(time * .9) * .014;
    leaves.forEach((leaf, i) => {
      if (openness > .99) leaf.rotation.y = -Math.PI * .985 + Math.sin(time * 1.3 + i) * .002;
    });
  }
  function dispose() {
    const geometries = new Set(), materials = new Set(), textures = new Set();
    group.traverse(object => {
      if (object.geometry) geometries.add(object.geometry);
      const mats = object.material ? (Array.isArray(object.material) ? object.material : [object.material]) : [];
      mats.forEach(mat => { materials.add(mat); Object.values(mat).forEach(value => { if (value?.isTexture) textures.add(value); }); });
    });
    geometries.forEach(value => value.dispose()); materials.forEach(value => value.dispose()); textures.forEach(value => value.dispose());
    envRT.dispose();
  }
  setOpen(0);
  return { group, coverPivot, pageTarget, update, setOpen, dispose };
}
