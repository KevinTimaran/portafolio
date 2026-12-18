import * as THREE from 'three';
import { gsap } from 'gsap';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createBook, type Book } from './book.js';
import { createEnvironment, type Environment } from './environment.js';
import { createHands, type Hands } from './hands.js';
import { getAmbience } from './ambience';
import { detectTier, pixelRatioFor } from './quality';

type State = 'loading' | 'idle' | 'reaching' | 'opening' | 'reading' | 'closing' | 'fallback';
type Target = 'book' | 'radio' | 'phone';
export type AnnounceKey = 'ready' | 'grabBook' | 'grabPhone' | 'openPhone' | 'openBook' | 'backToFire' | 'bookRests' | 'radioOn' | 'radioOff' | 'phoneOnly';
/** The launch countdown (or flight) and the aurora, for the phone's widgets. */
export type SceneStatus = ReturnType<Environment['status']>;
/** A rectangle on the page, in CSS pixels. */
export interface ScreenRect { x: number; y: number; width: number; height: number }

export interface ExperienceOptions {
  canvas: HTMLCanvasElement;
  /** Contenedor del canvas: define el tamaño del render. */
  root: HTMLElement;
  hotspots: Record<Target, HTMLElement>;
  onStatus(status: 'loading' | 'ready' | 'fallback'): void;
  /** Clave del mensaje para lectores de pantalla; el texto se traduce en la interfaz. */
  onAnnounce(message: AnnounceKey): void;
  /** El libro (o el móvil) quedó abierto: hay que mostrar el portafolio. */
  onOpen(mode: 'book' | 'phone'): void;
  /** En un celular el portafolio se abre solo desde el móvil: el libro queda de adorno. */
  bookEnabled?: boolean;
}

export interface ExperienceHandle {
  /** Toma el libro y lo abre. */
  openBook(): void;
  /** Toma el móvil y abre el portafolio en su pantalla. */
  openPhone(): void;
  /** Cierra el libro (o deja el móvil) y vuelve al paisaje. */
  close(): void;
  /** Dónde está la pantalla del móvil 3D en la página, para que la interfaz del móvil salga de ella. */
  phoneScreenRect(): ScreenRect | null;
  /** La cuenta atrás del próximo despegue y la aurora, para los widgets del móvil. */
  status(): SceneStatus | null;
  /** Enciende o apaga la radio (el jazz y su luz en la escena); devuelve si quedó sonando. */
  toggleRadio(): Promise<boolean>;
  dispose(): void;
}

export function createExperience(options: ExperienceOptions): ExperienceHandle {
  const { canvas, root, hotspots, onStatus, onAnnounce, onOpen, bookEnabled = true } = options;
  const sound = getAmbience();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const width = () => root.clientWidth || window.innerWidth;
  const height = () => root.clientHeight || window.innerHeight;
  const narrow = () => width() < 760;
  const duration = (seconds: number) => (reducedMotion.matches ? 0 : seconds);
  gsap.ticker.lagSmoothing(0);

  let state: State = 'loading';
  let disposed = false;
  let frameId = 0;
  let lastTime = 0;
  let elapsed = 0;
  let lastFrameStamp = 0;
  let quietTime = 0;
  let frameCount = 0;
  const SHADOW_EVERY = 4;
  let hoverTarget: Target | null = null;
  let timeline: gsap.core.Timeline | null = null;
  let readingMode: 'book' | 'phone' = 'book';
  let renderer: THREE.WebGLRenderer | null = null;
  let camera: THREE.PerspectiveCamera | null = null;
  let composer: EffectComposer | null = null;
  let book: Book | null = null;
  let hands: Hands | null = null;
  let environment: Environment | null = null;
  let pointerDown: { x: number; y: number; px: number; py: number } | null = null;

  // Quality: chosen from the device at start (or forced with ?calidad=), then lowered step by step
  // if the frame rate stays low. 'static' means the 3D scene does not start: the image is shown.
  const tier = detectTier(narrow());
  const MIN_FPS = narrow() ? 24 : 36;
  const watch = { time: 0, frames: 0, slow: 0, settle: 2, step: 0 };
  const pointer = new THREE.Vector2();
  const gaze = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();
  const WORLD_UP = new THREE.Vector3(0, 1, 0);
  const sightDirection = new THREE.Vector3();
  const sightRight = new THREE.Vector3();
  const sightTarget = new THREE.Vector3();
  // A rocket launch draws the eye: while the visitor is not looking around (no pointer movement for a
  // moment), the gaze follows the rocket up and away, then comes back. `follow` eases in and out.
  const followDirection = new THREE.Vector3();
  let follow = 0;
  let lastLook = -Infinity;
  // The camera sits a bit back and looks almost level: the sky takes the upper half of the frame
  // and the camp the lower third, with the cliff edge and the bay in between.
  const lookTarget = new THREE.Vector3(0, 1.43, 0);
  const baseCamera = new THREE.Vector3(0, 1.75, 5.2);
  // The book rests on the stump at the left, near enough to pick it up. To do it the camera leans
  // in over the stump, so the arms come in from the bottom of the frame (the visitor's own arms),
  // and then sits back up holding the book in front of the face (holdCamera) before opening it.
  const restPosition = new THREE.Vector3(-1.0, 0.714, 2.75);
  const restRotation = new THREE.Euler(-Math.PI / 2, 0, 0.18);
  const leanPosition = new THREE.Vector3(-0.9, 1.42, 3.72);
  const heldPosition = new THREE.Vector3(-0.9, 1.33, 2.95);
  const holdCamera = new THREE.Vector3();
  const pose = { reach: 0, open: 0 };

  function setState(next: State) {
    state = next;
    root.dataset.sceneState = next;
    const showHotspots = next === 'idle';
    for (const el of Object.values(hotspots)) if (!showHotspots) el.style.opacity = '0';
    if (next !== 'idle') canvas.style.cursor = 'default';
  }

  function updateResponsivePositions() {
    if (narrow()) baseCamera.set(0, 1.95, 6.6);
    else baseCamera.set(0, 1.75, 5.2);
    // A narrow portrait view needs the book a little farther away to fit it, hands included.
    holdCamera.copy(heldPosition).add(new THREE.Vector3(0, 0.1, narrow() ? 1.6 : 1.15));
  }

  const idleTarget = () => ({ x: narrow() ? -0.1 : 0, y: narrow() ? 1.55 : 1.43, z: 0 });
  const idleLook = () => { const t = idleTarget(); lookTarget.set(t.x, t.y, t.z); };

  function enterReading(mode: 'book' | 'phone') {
    readingMode = mode;
    setState('reading');
    sound.setReading(true);
    onOpen(mode);
    onAnnounce(mode === 'phone' ? 'openPhone' : 'openBook');
  }

  /** Cierra el portafolio: la cámara regresa al fuego y el libro vuelve al tocón. */
  function close() {
    if (state !== 'reading' || !book || !hands || !camera) return;
    setState('closing');
    sound.setReading(false);
    if (readingMode === 'phone') {
      const d = duration(1);
      timeline = gsap.timeline({ onComplete() { setState('idle'); onAnnounce('backToFire'); } });
      timeline
        .to(camera.position, { x: baseCamera.x, y: baseCamera.y, z: baseCamera.z, duration: 1.3 * d, ease: 'power3.inOut' }, 0)
        .to(lookTarget, { ...idleTarget(), duration: 1.3 * d, ease: 'power3.inOut' }, 0);
      return;
    }
    sound.open();
    const d = duration(1);
    const b = book;
    const h = hands;
    const cam = camera;
    timeline = gsap.timeline({ onComplete() { h.group.visible = false; setState('idle'); onAnnounce('bookRests'); } });
    timeline
      // Close the book while drawing it away from the face, still in both hands,
      .to(cam.position, { x: holdCamera.x, y: holdCamera.y, z: holdCamera.z, duration: 1.2 * d, ease: 'power3.inOut' }, 0)
      .to(lookTarget, { x: heldPosition.x, y: heldPosition.y, z: heldPosition.z, duration: 1.2 * d, ease: 'power3.inOut' }, 0)
      .to(pose, { open: 0, duration: 1.3 * d, ease: 'power2.inOut', onUpdate() { b.setOpen(pose.open); h.setOpen(pose.open); } }, 0.3 * d)
      // lean over the stump and lay it down,
      .to(b.group.position, { x: restPosition.x, y: restPosition.y + 0.12, z: restPosition.z, duration: 1.1 * d, ease: 'power2.inOut' }, 1.5 * d)
      .to(b.group.rotation, { x: restRotation.x, y: restRotation.y, z: restRotation.z, duration: 1.1 * d, ease: 'power2.inOut' }, 1.5 * d)
      .to(b.group.scale, { x: 0.4, y: 0.4, z: 0.4, duration: 1.0 * d, ease: 'power2.inOut' }, 1.5 * d)
      .to(cam.position, { x: leanPosition.x, y: leanPosition.y, z: leanPosition.z, duration: 1.1 * d, ease: 'power2.inOut' }, 1.5 * d)
      .to(lookTarget, { x: restPosition.x, y: restPosition.y, z: restPosition.z, duration: 1.1 * d, ease: 'power2.inOut' }, 1.5 * d)
      .to(b.group.position, { y: restPosition.y, duration: 0.35 * d, ease: 'sine.out' }, 2.6 * d)
      .call(() => sound.putDown(), [], 2.9 * d)
      // let go, and sit back by the fire.
      .to(pose, { reach: 0, duration: 0.6 * d, onUpdate: () => h.setReach(pose.reach), ease: 'power2.in' }, 2.95 * d)
      .to(cam.position, { x: baseCamera.x, y: baseCamera.y, z: baseCamera.z, duration: 1.2 * d, ease: 'power2.inOut' }, 3.15 * d)
      .to(lookTarget, { ...idleTarget(), duration: 1.2 * d, ease: 'power2.inOut' }, 3.15 * d);
  }

  function grabBook() {
    if (state !== 'idle' || !book || !hands || !camera) return;
    const b = book;
    const h = hands;
    const cam = camera;
    setState('reaching');
    onAnnounce('grabBook');
    h.group.visible = true;
    const d = duration(1);
    const o = 2.1 * d; // the book starts opening here
    timeline = gsap.timeline();
    timeline
      // Lean in over the stump while both hands come in from below and take the book,
      .to(gaze, { x: 0, y: 0, duration: 0.5 * d, ease: 'power2.inOut' }, 0)
      .to(cam.position, { x: leanPosition.x, y: leanPosition.y, z: leanPosition.z, duration: 1.0 * d, ease: 'power2.inOut' }, 0)
      .to(lookTarget, { x: restPosition.x, y: restPosition.y, z: restPosition.z, duration: 0.9 * d, ease: 'power2.inOut' }, 0)
      .to(pose, { reach: 1, duration: 0.7 * d, ease: 'power2.out', onUpdate: () => h.setReach(pose.reach) }, 0.3 * d)
      .call(() => sound.grab(), [], 0.95 * d)
      // lift it and bring it up in front of the face while sitting back up,
      .to(b.group.position, { y: restPosition.y + 0.1, duration: 0.25 * d, ease: 'power2.out' }, 1.0 * d)
      .to(b.group.position, { x: heldPosition.x, y: heldPosition.y + 0.03, z: heldPosition.z, duration: 0.95 * d, ease: 'power3.inOut' }, 1.15 * d)
      .to(b.group.rotation, { x: 0.025, y: -0.11, z: -0.035, duration: 1.0 * d, ease: 'power3.inOut' }, 1.1 * d)
      .to(b.group.scale, { x: 0.46, y: 0.46, z: 0.46, duration: 0.95 * d, ease: 'power2.inOut' }, 1.15 * d)
      .to(cam.position, { x: holdCamera.x, y: holdCamera.y, z: holdCamera.z, duration: 1.0 * d, ease: 'power3.inOut' }, 1.15 * d)
      .to(lookTarget, { x: heldPosition.x, y: heldPosition.y, z: heldPosition.z, duration: 0.95 * d, ease: 'power3.inOut' }, 1.15 * d)
      .to(b.group.position, { y: heldPosition.y, duration: 0.3 * d, ease: 'sine.out' }, 2.1 * d)
      // and open it.
      .call(() => { setState('opening'); sound.open(); }, [], o)
      .to(b.group.rotation, { x: 0, y: 0, z: 0, duration: 0.8 * d, ease: 'sine.inOut' }, o)
      .to(pose, { open: 1, duration: 2.1 * d, ease: 'power2.inOut', onUpdate() { b.setOpen(pose.open); h.setOpen(pose.open); } }, o + 0.3 * d)
      .to(lookTarget, { x: heldPosition.x + 0.008, y: heldPosition.y, z: heldPosition.z, duration: 1.4 * d, ease: 'power2.inOut' }, o + 1.7 * d)
      .to(cam.position, { x: heldPosition.x + 0.008, y: heldPosition.y, z: heldPosition.z + 0.24, duration: 1.9 * d, ease: 'power3.inOut' }, o + 1.75 * d)
      .call(() => enterReading('book'), [], o + 3.3 * d);
  }

  function openPhone() {
    if (state !== 'idle' || !environment || !camera) return;
    setState('opening');
    onAnnounce('grabPhone');
    const target = environment.props.phonePoint();
    // The phone rests on the rug: the camera comes down in front of its screen, a little above it.
    const view = environment.props.phoneView();
    const d = duration(1);
    timeline = gsap.timeline({ onComplete() { enterReading('phone'); } });
    timeline
      .to(gaze, { x: 0, y: 0, duration: 0.5 * d, ease: 'power2.inOut' }, 0)
      .to(lookTarget, { x: target.x, y: target.y, z: target.z, duration: 1.2 * d, ease: 'power2.inOut' }, 0)
      .to(camera.position, { x: view.x, y: view.y, z: view.z, duration: 1.4 * d, ease: 'power3.inOut' }, 0);
  }

  async function toggleRadio() {
    const on = await sound.toggleJazz();
    environment?.props.setRadioOn(on);
    onAnnounce(on ? 'radioOn' : 'radioOff');
    return on;
  }

  function resize() {
    if (!renderer || !camera) return;
    const w = width();
    const h = height();
    camera.aspect = w / h;
    camera.fov = narrow() ? 58 : 46;
    if (w > h * 2) camera.fov = 49;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    updateResponsivePositions();
    if (state === 'idle' || state === 'loading') {
      camera.position.copy(baseCamera);
      idleLook();
    }
  }

  function ndc(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, 1 - ((event.clientY - rect.top) / rect.height) * 2);
  }

  function pickTarget(event: PointerEvent): Target | null {
    if (!camera || !book || !environment) return null;
    raycaster.setFromCamera(ndc(event), camera);
    const candidates: [Target, THREE.Object3D][] = [
      ['book', book.group],
      ['radio', environment.props.radio],
      ['phone', environment.props.phone],
    ];
    let best: Target | null = null;
    let bestDistance = Infinity;
    for (const [name, object] of candidates) {
      const hit = raycaster.intersectObject(object, true)[0];
      if (hit && hit.distance < bestDistance) {
        best = name;
        bestDistance = hit.distance;
      }
    }
    return best;
  }

  function activate(target: Target | null) {
    if (target === 'book') {
      if (bookEnabled) grabBook();
      else onAnnounce('phoneOnly');
    }
    else if (target === 'radio') void toggleRadio();
    else if (target === 'phone') openPhone();
  }

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch') {
      if (!pointerDown) return;
      pointer.set(
        // En táctil la mirada se queda donde la dejaste, para poder tocar el libro o el móvil.
        // Deslizar hacia la izquierda gira hacia la derecha, como al arrastrar el paisaje.
        THREE.MathUtils.clamp(pointerDown.px - (event.clientX - pointerDown.x) / (width() * 1.3), -1, 1),
        THREE.MathUtils.clamp(pointerDown.py - (event.clientY - pointerDown.y) / (height() * 0.5), -1, 1),
      );
    } else {
      const p = ndc(event);
      pointer.set(p.x, -p.y);
    }
    lastLook = performance.now();
    if (state === 'idle' && book) {
      hoverTarget = pickTarget(event);
      canvas.style.cursor = hoverTarget ? 'pointer' : 'grab';
    }
  };
  const onPointerDown = (event: PointerEvent) => { pointerDown = { x: event.clientX, y: event.clientY, px: pointer.x, py: pointer.y }; };
  const onPointerUp = (event: PointerEvent) => {
    const moved = pointerDown && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > 12;
    pointerDown = null;
    if (moved || state !== 'idle') return;
    activate(pickTarget(event));
  };
  const onPointerCancel = () => { pointerDown = null; };
  const onPointerLeave = (event: PointerEvent) => { if (event.pointerType !== 'touch') pointer.set(0, 0); };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      if (bookEnabled) grabBook();
      else openPhone();
    }
  };
  /** Stops the scene for good and lets the interface show the static image of the camp. */
  function fallBack() {
    timeline?.kill();
    cancelAnimationFrame(frameId);
    setState('fallback');
    onStatus('fallback');
  }
  const onContextLost = (event: Event) => {
    event.preventDefault();
    fallBack();
  };

  function setResolution(pixelRatio: number, samples?: number) {
    if (!renderer || !composer) return;
    renderer.setPixelRatio(Math.max(0.5, pixelRatio));
    if (samples !== undefined) {
      for (const target of [composer.renderTarget1, composer.renderTarget2]) {
        target.samples = samples;
        target.dispose();
      }
    }
    composer.setPixelRatio(renderer.getPixelRatio());
    resize();
  }

  /**
   * One step down in quality: first resolution and antialiasing, then a lighter scene without the
   * fire's shadows, and when there is nothing left to give, the static image.
   */
  function degrade() {
    if (!renderer || !environment) return;
    watch.step++;
    watch.settle = 2;
    root.dataset.sceneDetail = String(watch.step);
    if (watch.step === 1) setResolution(renderer.getPixelRatio() * 0.8, 0); else if (watch.step === 2) {
      environment.setDetail('low');
      environment.fireLight.castShadow = false;
      renderer.shadowMap.enabled = false;
      setResolution(Math.min(renderer.getPixelRatio(), 1) * 0.8);
    } else fallBack();
  }

  /**
   * Frame-rate watch over windows of 2.5 s of rendering (pauses and tab switches do not count).
   * Two slow windows in a row lower the quality one step. Returns true when the scene gave way to
   * the image.
   */
  function watchFrame(gap: number): boolean {
    if (watch.settle > 0) {
      watch.settle -= gap;
      return false;
    }
    watch.time += gap;
    watch.frames++;
    if (watch.time < 2.5) return false;
    const fps = watch.frames / watch.time;
    watch.time = watch.frames = 0;
    if (fps >= MIN_FPS) watch.slow = 0;
    else if (++watch.slow >= 2) {
      watch.slow = 0;
      degrade();
    }
    return watch.step > 2;
  }

  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('keydown', onKeyDown);
  canvas.addEventListener('webglcontextlost', onContextLost);
  const resizeObserver = new ResizeObserver(() => resize());
  resizeObserver.observe(root);

  const projected = new THREE.Vector3();
  function placeHotspot(target: Target, point: THREE.Vector3, skyView: boolean) {
    if (!camera) return;
    point.project(camera);
    const el = hotspots[target];
    el.style.transform = `translate(${(point.x * 0.5 + 0.5) * width() - 25}px,${(-point.y * 0.5 + 0.5) * height() - 22}px)`;
    el.style.opacity = skyView || Math.abs(point.x) > 0.94 || Math.abs(point.y) > 0.94 ? '0' : hoverTarget === target ? '1' : '.7';
  }

  function animate(now: number) {
    if (disposed) return;
    frameId = requestAnimationFrame(animate);
    const delta = Math.min((now - lastTime) / 1000 || 0.016, 0.05);
    lastTime = now;
    if (document.hidden || state === 'fallback' || !camera || !book || !hands || !environment || !composer) {
      lastFrameStamp = 0;
      return;
    }
    if (state === 'reading') {
      lastFrameStamp = 0;
      // With the phone in hand the world goes on (the clock, the next launch) but nothing is drawn:
      // the phone covers the scene. Four updates a second keep the widgets' countdown true.
      if (readingMode === 'phone') {
        elapsed += delta;
        quietTime += delta;
        if (quietTime >= 0.25) {
          environment.update(elapsed, quietTime);
          quietTime = 0;
        }
      }
      return;
    }
    elapsed += delta;
    const gap = lastFrameStamp ? (now - lastFrameStamp) / 1000 : 0;
    lastFrameStamp = now;
    if (gap > 0 && gap < 0.5 && watchFrame(gap)) return;
    if (renderer && ++frameCount % SHADOW_EVERY === 0) renderer.shadowMap.needsUpdate = true;
    environment.update(elapsed, delta);
    book.update(elapsed, delta);
    hands.update(elapsed);
    if (state === 'idle') {
      gaze.lerp(pointer, 1 - Math.exp(-delta * 2.2));
      // Mover el ratón (o arrastrar) hacia arriba inclina la mirada hacia el cielo y la aurora.
      const still = reducedMotion.matches;
      const lookUp = still ? 0 : Math.pow(Math.max(0, -gaze.y), 1.4) * 1.15;
      const lookDown = still ? 0 : Math.max(0, gaze.y) * 0.2;
      // En vertical el campo de visión horizontal es estrecho: se permite girar más para alcanzar el libro y el móvil.
      const yaw = still ? 0 : -gaze.x * (narrow() ? 1.6 : 0.8);
      sightDirection.copy(lookTarget).sub(camera.position);
      sightDirection.y += still ? 0 : Math.sin(elapsed * 0.65) * 0.009;
      sightDirection.applyAxisAngle(WORLD_UP, yaw);
      sightRight.crossVectors(sightDirection, WORLD_UP).normalize();
      sightDirection.applyAxisAngle(sightRight, lookUp - lookDown);
      const focus = environment.launchFocus();
      const wanted = !still && now - lastLook > 2500 ? focus.weight : 0;
      follow += (wanted - follow) * (1 - Math.exp(-delta * 1.6));
      if (follow > 0.001) {
        followDirection.copy(focus.point).sub(camera.position).normalize();
        // The head tilts up to about 50 degrees, not straight up.
        if (followDirection.y > 0.77) {
          const flat = Math.hypot(followDirection.x, followDirection.z) || 1;
          followDirection.set(followDirection.x / flat * 0.64, 0.77, followDirection.z / flat * 0.64);
        }
        sightDirection.normalize().lerp(followDirection, follow * 0.8).normalize();
      }
      camera.lookAt(sightTarget.copy(camera.position).add(sightDirection));
      const skyView = lookUp > 0.38;
      if (skyView !== root.classList.contains('is-looking-up')) root.classList.toggle('is-looking-up', skyView);
      if (bookEnabled) placeHotspot('book', projected.copy(book.group.position).add(new THREE.Vector3(0, 0.1, 0)), skyView);
      else hotspots.book.style.opacity = '0';
      placeHotspot('radio', environment.props.radioPoint(), skyView);
      placeHotspot('phone', environment.props.phonePoint(), skyView);
    } else {
      root.classList.remove('is-looking-up');
      camera.lookAt(lookTarget);
    }
    composer.render();
  }

  async function init() {
    setState('loading');
    onStatus('loading');
    if (tier === 'static') {
      setState('fallback');
      onStatus('fallback');
      return;
    }
    root.dataset.sceneQuality = tier;
    try {
      // Antialiasing happens in the composer's render target (multisampled), not in the canvas.
      const r = (renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false }));
      r.setPixelRatio(pixelRatioFor(tier, narrow()));
      r.shadowMap.enabled = tier !== 'low';
      r.shadowMap.type = THREE.PCFSoftShadowMap;
      // The camp barely moves: the fire's shadows are redrawn every few frames, not every frame.
      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = true;
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.15;
      r.outputColorSpace = THREE.SRGBColorSpace;
      const scene = new THREE.Scene();
      // The far plane reaches the sea horizon.
      const cam = (camera = new THREE.PerspectiveCamera(46, width() / height(), 0.03, 1800));
      updateResponsivePositions();
      cam.position.copy(baseCamera);
      environment = createEnvironment({ renderer: r, camera: cam, quality: tier, reducedMotion: reducedMotion.matches, onLaunch: () => sound.launch() });
      scene.fog = environment.fog;
      scene.background = environment.fog.color.clone();
      scene.add(environment.group);
      // Una luz cálida y amplia resalta el cuero repujado sin brillo frío de estudio.
      const bookFill = new THREE.SpotLight('#f6d5a0', 18, 8, 0.75, 1, 1.5);
      bookFill.position.set(1.5, 3.8, 5.4);
      bookFill.target.position.set(0.3, 1.1, 2.6);
      scene.add(bookFill, bookFill.target);
      await Promise.race([document.fonts.ready, new Promise(resolve => setTimeout(resolve, 2500))]);
      if (disposed) return;
      const b = await createBook({ renderer: r });
      if (disposed) {
        b.dispose();
        return;
      }
      book = b;
      b.group.position.copy(restPosition);
      b.group.rotation.copy(restRotation);
      b.group.scale.setScalar(0.4);
      scene.add(b.group);
      hands = createHands();
      hands.group.visible = false;
      hands.setReach(0);
      b.group.add(hands.group);
      const size = r.getDrawingBufferSize(new THREE.Vector2());
      composer = new EffectComposer(r, new THREE.WebGLRenderTarget(size.x, size.y, {
        type: THREE.HalfFloatType,
        samples: tier === 'high' ? 4 : tier === 'medium' ? 2 : 0,
      }));
      // No bloom: with its high threshold it barely showed, and it cost about 3.5 ms per frame at
      // 1080p on an integrated GPU. The composer stays for the shared tone mapping (OutputPass).
      composer.addPass(new RenderPass(scene, cam));
      composer.addPass(new OutputPass());
      resize();
      await r.compileAsync(scene, cam);
      if (disposed) return;
      // Draw one frame while the loading screen is still up: the first frame uploads every texture
      // and builds the shadow programs, and would otherwise stall the fade-in on a black canvas.
      cam.lookAt(lookTarget);
      environment.update(0, 0);
      composer.render();
      setState('idle');
      onStatus('ready');
      onAnnounce('ready');
      frameId = requestAnimationFrame(animate);
    } catch (error) {
      if (disposed) return;
      console.error('No se pudo iniciar la escena:', error);
      setState('fallback');
      onStatus('fallback');
    }
  }

  void init();

  return {
    openBook: grabBook,
    openPhone,
    close,
    phoneScreenRect() {
      if (!camera || !environment) return null;
      const bounds = canvas.getBoundingClientRect();
      let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
      for (const corner of environment.props.phoneScreenCorners()) {
        corner.project(camera);
        const x = bounds.left + (corner.x * 0.5 + 0.5) * bounds.width;
        const y = bounds.top + (-corner.y * 0.5 + 0.5) * bounds.height;
        left = Math.min(left, x); right = Math.max(right, x);
        top = Math.min(top, y); bottom = Math.max(bottom, y);
      }
      return { x: left, y: top, width: right - left, height: bottom - top };
    },
    status: () => environment?.status() ?? null,
    toggleRadio,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      timeline?.kill();
      resizeObserver.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      environment?.dispose();
      hands?.dispose();
      book?.dispose();
      // EffectComposer.dispose() frees only its own targets: each pass frees its own material.
      composer?.passes.forEach(pass => pass.dispose());
      composer?.dispose();
      renderer?.dispose();
      // three keeps a few internal objects per renderer; losing the context frees them and the GPU
      // memory at once. The interface gives the next scene a new canvas.
      renderer?.forceContextLoss();
    },
  };
}
