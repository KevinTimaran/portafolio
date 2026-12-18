'use client';

import { Inter } from 'next/font/google';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { gsap } from 'gsap';
import type { SceneStatus, ScreenRect } from '@/lib/scene/experience';
import { getAmbience } from '@/lib/scene/ambience';
import { useLanguage } from '@/lib/i18n';
import { testimonials } from '@/data/testimonials';
import type { AppId } from './apps';
import AppView, { type AppActions, type LocalRect } from './AppView';
import { PhoneContext } from './context';
import { Flame, Page } from './glyphs';
import { Banner, ControlCenter, NotificationCenter, PullZones, type BannerData, type Notice } from './overlays';
import { HomeScreen, LockScreen } from './screens';
import styles from './phone.module.css';

// Inter solo se descarga donde no hay fuente del sistema parecida (en iPhone y Mac se ve San Francisco).
const inter = Inter({ subsets: ['latin', 'latin-ext'], display: 'swap', preload: false, variable: '--font-kbos' });

/** El diseño es de 393 × 852 px lógicos; el marco del computador le suma 10 px por lado. */
const SCREEN_W = 393;
const SCREEN_H = 852;
const BEZEL = 10;
const DND_KEY = 'kbos-dnd';
const GLASS_KEY = 'kbos-glass';

export interface PhoneOSProps {
  /** 'framed': un teléfono en medio de la pantalla (computador); 'full': toda la pantalla (un celular). */
  mode: 'framed' | 'full';
  /** Dónde está la pantalla del móvil 3D: la interfaz sale de ahí (sin ella, aparece con un fundido). */
  origin: ScreenRect | null;
  /** Adónde vuelve al salir (la pantalla del móvil 3D otra vez), medido en ese momento. */
  target(): ScreenRect | null;
  /** La cuenta atrás del despegue y la aurora de la escena (null sin escena). */
  status(): SceneStatus | null;
  /** Enciende o apaga la radio de la escena (o solo el jazz, sin escena); devuelve si quedó sonando. */
  toggleRadio(): Promise<boolean>;
  /** De vuelta a la fogata, después de la animación de salida. */
  onExit(): void;
  /** La versión clásica del portafolio (una página), en una sección. */
  onClassic(section?: string): void;
}

interface Layout { scale: number; x: number; y: number; width: number; height: number }
type Leave = { kind: 'exit' } | { kind: 'classic'; section?: string };
/** Cada capa abierta del móvil es una entrada del historial; el estado guarda cuántas hay. */
type Layer = 'phone' | 'app' | 'detail' | 'nc' | 'cc';
type HistoryState = { kbos?: number } | null;

function measure(mode: 'framed' | 'full'): Layout {
  if (mode === 'full') {
    // En un celular, el área visible: con el teclado abierto, la de encima del teclado.
    const view = window.visualViewport;
    const scale = (view?.width ?? window.innerWidth) / SCREEN_W;
    return { scale, x: view?.offsetLeft ?? 0, y: view?.offsetTop ?? 0, width: SCREEN_W, height: Math.round((view?.height ?? window.innerHeight) / scale) };
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = SCREEN_W + 2 * BEZEL;
  const h = SCREEN_H + 2 * BEZEL;
  const scale = Math.min(1, (vh - 40) / h, (vw - 40) / w);
  return { scale, x: (vw - w * scale) / 2, y: (vh - h * scale) / 2, width: SCREEN_W, height: SCREEN_H };
}

/** Las transformaciones de `place` que hacen que su pantalla ocupe `rect` (en la página). */
function fit(place: HTMLElement, screen: HTMLElement, rect: ScreenRect) {
  const p = place.getBoundingClientRect();
  const s = screen.getBoundingClientRect();
  const scaleX = rect.width / s.width;
  const scaleY = rect.height / s.height;
  return { x: rect.x - p.left - (s.left - p.left) * scaleX, y: rect.y - p.top - (s.top - p.top) * scaleY, scaleX, scaleY };
}

type BatteryManager = EventTarget & { level: number };

/** El nivel de batería real donde el navegador lo da (Chrome, Android); si no, uno verosímil. */
function useBattery() {
  const [level, setLevel] = useState(0.8);
  useEffect(() => {
    let battery: BatteryManager | null = null;
    const update = () => battery && setLevel(battery.level);
    const nav = navigator as Navigator & { getBattery?(): Promise<BatteryManager> };
    nav.getBattery?.().then(b => {
      battery = b;
      update();
      b.addEventListener('levelchange', update);
    }).catch(() => {});
    return () => battery?.removeEventListener('levelchange', update);
  }, []);
  return level;
}

/** Un ajuste guardado en este navegador (si se puede). */
function stored<T>(key: string, fallback: T, parse: (raw: string) => T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : parse(raw);
  } catch {
    return fallback;
  }
}
function store(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* Sin almacenamiento: el ajuste dura esta visita. */
  }
}

/** El cristal (Liquid Glass) más claro o más tintado, como el control de iOS 27. */
const glassVars = (tint: number) => ({
  '--glass-bg': `rgba(255, 255, 255, ${(0.06 + 0.22 * tint).toFixed(3)})`,
  '--glass-dark': `rgba(22, 24, 30, ${(0.25 + 0.6 * tint).toFixed(3)})`,
}) as CSSProperties;

/**
 * KB OS: el móvil del portafolio. Bloqueo, inicio, apps, notificaciones y centro de control.
 * Cada capa abierta (el móvil, una app, una página dentro de ella, un centro) es una entrada del
 * historial: el botón «atrás» del navegador o de Android las cierra de a una y al final sale del móvil.
 */
export default function PhoneOS(props: PhoneOSProps) {
  const { mode, origin } = props;
  const { t, ui } = useLanguage();
  const framed = mode === 'framed';
  const [layout, setLayout] = useState<Layout>(() => measure(mode));
  const [locked, setLocked] = useState(true);
  const [app, setApp] = useState<{ id: AppId; from: LocalRect | null; key: number; focus?: string } | null>(null);
  const [closingApp, setClosingApp] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [closingDetail, setClosingDetail] = useState(false);
  const [overlay, setOverlay] = useState<'nc' | 'cc' | null>(null);
  const [closingOverlay, setClosingOverlay] = useState(false);
  const [banner, setBanner] = useState<BannerData | null>(null);
  const [cleared, setCleared] = useState(false);
  const [dnd, setDnd] = useState(false);
  const [glass, setGlass] = useState(0.35);
  const [jazz, setJazz] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [scene, setScene] = useState<SceneStatus | null>(() => props.status());
  const battery = useBattery();

  const placeRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const outsideRef = useRef<HTMLDivElement>(null);
  const enter = useRef<gsap.core.Timeline | null>(null);
  const stack = useRef<Layer[]>([]);
  const latest = useRef(props);
  const appRef = useRef(app);
  const detailRef = useRef(detail);
  const overlayRef = useRef(overlay);
  const dndRef = useRef(dnd);
  const layoutRef = useRef(layout);
  const leaving = useRef(false);
  const pending = useRef<Leave | null>(null);
  // Un paso atrás en camino (hasta que llega el `popstate`), y una salida que espera a que termine.
  const stepping = useRef(false);
  const deferred = useRef<Leave | null>(null);
  const lastApp = useRef<AppId | null>(null);
  const greeted = useRef(false);
  const lastPhase = useRef<string | null>(null);
  useEffect(() => {
    latest.current = props;
    appRef.current = app;
    detailRef.current = detail;
    overlayRef.current = overlay;
    dndRef.current = dnd;
    layoutRef.current = layout;
  });

  // Los ajustes de esta persona: «No molestar», el cristal y si la radio ya sonaba.
  useEffect(() => {
    setDnd(stored(DND_KEY, false, raw => raw === '1'));
    setGlass(stored(GLASS_KEY, 0.35, raw => Math.min(1, Math.max(0, Number(raw) || 0))));
    setJazz(getAmbience().isJazz());
  }, []);

  useEffect(() => {
    const onResize = () => setLayout(measure(mode));
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('scroll', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('scroll', onResize);
    };
  }, [mode]);

  // Un tic por segundo: la hora y la cuenta atrás del despegue.
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
      setScene(latest.current.status());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Entrar: la pantalla sale de la del móvil 3D y crece hasta su sitio; el marco y el fondo aparecen.
  useLayoutEffect(() => {
    const place = placeRef.current;
    const screen = screenRef.current;
    if (!place || !screen) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tl = gsap.timeline();
    if (origin && !still) {
      tl.fromTo(place, { ...fit(place, screen, origin), transformOrigin: '0 0' }, { x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 0.8, ease: 'power3.inOut' }, 0);
      tl.fromTo(screen, { opacity: 0 }, { opacity: 1, duration: 0.2 }, 0);
      if (mode === 'full') tl.fromTo(screen, { borderRadius: 46 }, { borderRadius: 0, duration: 0.8, ease: 'power3.inOut' }, 0);
    } else {
      tl.fromTo(place, { opacity: 0, scale: 0.96, transformOrigin: '50% 50%' }, { opacity: 1, scale: 1, duration: still ? 0.15 : 0.45, ease: 'power2.out' }, 0);
    }
    if (frameRef.current) tl.fromTo(frameRef.current, { opacity: 0 }, { opacity: 1, duration: 0.5 }, still ? 0 : 0.15);
    if (backdropRef.current) tl.fromTo(backdropRef.current, { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0);
    if (outsideRef.current) tl.fromTo(outsideRef.current, { opacity: 0 }, { opacity: 1, duration: 0.4 }, still ? 0 : 0.5);
    enter.current = tl;
    return () => {
      tl.revert();
    };
    // Solo al abrir el móvil.
  }, []);

  /** Salir: el móvil se bloquea y vuelve a la pantalla del móvil 3D (o se desvanece), y luego se avisa. */
  const finish = useCallback((action: Leave) => {
    if (leaving.current) return;
    leaving.current = true;
    pending.current = null;
    stack.current = [];
    enter.current?.progress(1);
    setApp(null);
    setClosingApp(false);
    setDetail(null);
    setClosingDetail(false);
    setOverlay(null);
    setBanner(null);
    setLocked(true);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const to = action.kind === 'exit' && !still ? latest.current.target() : null;
    const done = () => (action.kind === 'exit' ? latest.current.onExit() : latest.current.onClassic(action.section));
    // Un cuadro para que se vea la pantalla de bloqueo; luego el móvil vuelve a su sitio.
    requestAnimationFrame(() => {
      const place = placeRef.current;
      const screen = screenRef.current;
      if (!place || !screen) {
        done();
        return;
      }
      const tl = gsap.timeline({ onComplete: done });
      if (to) {
        tl.to(place, { ...fit(place, screen, to), transformOrigin: '0 0', duration: 0.7, ease: 'power3.inOut' }, 0);
        tl.to(screen, { opacity: 0, duration: 0.2 }, 0.55);
        if (mode === 'full') tl.to(screen, { borderRadius: 46, duration: 0.7, ease: 'power3.inOut' }, 0);
      } else {
        tl.to(place, { opacity: 0, scale: 0.96, transformOrigin: '50% 50%', duration: still ? 0.12 : 0.35 }, 0);
      }
      if (frameRef.current) tl.to(frameRef.current, { opacity: 0, duration: 0.35 }, to ? 0.2 : 0);
      if (backdropRef.current) tl.to(backdropRef.current, { opacity: 0, duration: 0.5 }, 0);
      if (outsideRef.current) tl.to(outsideRef.current, { opacity: 0, duration: 0.25 }, 0);
    });
  }, [mode]);

  // ---- the history: one entry per open layer

  const pushLayer = (layer: Layer) => {
    stack.current.push(layer);
    window.history.pushState({ kbos: stack.current.length }, '');
  };
  /**
   * Vuelve en el historial hasta dejar `layer` (y lo que tenga encima) cerrado. Un paso a la vez: dos
   * toques seguidos (o Escape dos veces) no deben retroceder de más y sacar a nadie del sitio.
   */
  const backPast = (layer: Layer) => {
    if (stepping.current) return true;
    const index = stack.current.lastIndexOf(layer);
    if (index < 0) return false;
    stepping.current = true;
    window.history.go(-(stack.current.length - index));
    window.setTimeout(() => {
      stepping.current = false;
    }, 800);
    return true;
  };

  useEffect(() => {
    const depth = (window.history.state as HistoryState)?.kbos ?? 0;
    if (!depth) pushLayer('phone');
    else if (!stack.current.length) stack.current = ['phone'];
    const close = (layer: Layer) => {
      if (layer === 'detail') setClosingDetail(true);
      else if (layer === 'app') setClosingApp(true);
      else if (layer === 'nc' || layer === 'cc') setClosingOverlay(true);
      else finish(pending.current ?? { kind: 'exit' });
    };
    const onPop = (event: PopStateEvent) => {
      stepping.current = false;
      const to = (event.state as HistoryState)?.kbos ?? 0;
      if (to > stack.current.length) return;
      while (stack.current.length > to) close(stack.current.pop()!);
      // Una salida pedida mientras se retrocedía un paso: ahora sí, con el historial al día.
      const waiting = deferred.current;
      deferred.current = null;
      if (waiting && stack.current.length) leaveRef.current(waiting);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // Una vez: el historial del móvil.
  }, [finish]);

  /** Salir desde un botón: primero se deshacen las entradas del historial del móvil. */
  const leave = useCallback((action: Leave) => {
    if (leaving.current || pending.current) return;
    if (stepping.current) {
      deferred.current = action;
      return;
    }
    if (stack.current.length) {
      pending.current = action;
      window.history.go(-stack.current.length);
      // Si el navegador no responde, se sale igual.
      window.setTimeout(() => pending.current && finish(pending.current), 700);
    } else finish(action);
  }, [finish]);

  const leaveRef = useRef(leave);
  useEffect(() => {
    leaveRef.current = leave;
  }, [leave]);

  const closeApp = useCallback(() => {
    if (!backPast('app')) setClosingApp(true);
  }, []);
  const closeDetail = useCallback(() => {
    if (!backPast('detail')) setClosingDetail(true);
  }, []);
  const closeOverlay = useCallback(() => {
    const open = overlayRef.current;
    if (!open || !backPast(open)) setClosingOverlay(true);
  }, []);

  const openOverlay = (kind: 'nc' | 'cc') => {
    if (leaving.current || overlayRef.current) return;
    setBanner(null);
    pushLayer(kind);
    setClosingOverlay(false);
    setOverlay(kind);
  };

  // Escape: cierra lo de más arriba (un centro, la página, la app) o sale del móvil.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || leaving.current) return;
      event.preventDefault();
      if (overlayRef.current) closeOverlay();
      else if (detailRef.current) closeDetail();
      else if (appRef.current) closeApp();
      else leave({ kind: 'exit' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeApp, closeDetail, closeOverlay, leave]);

  /** Un elemento de la pantalla, en píxeles lógicos del móvil. */
  const localRect = (el: HTMLElement | null): LocalRect | null => {
    const screen = screenRef.current;
    if (!el || !screen) return null;
    const s = screen.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const k = layoutRef.current.scale;
    return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, width: r.width / k, height: r.height / k };
  };

  const openApp = (id: AppId, icon: HTMLElement | null) => {
    if (leaving.current || appRef.current) return;
    pushLayer('app');
    lastApp.current = id;
    setClosingApp(false);
    setDetail(null);
    setApp({ id, from: localRect(icon), key: Date.now() });
  };

  /** Abre una app desde fuera del inicio (una notificación, otra app): sin crecer desde un ícono. */
  const showApp = useCallback((id: AppId, focus?: string) => {
    if (leaving.current) return;
    lastApp.current = id;
    setClosingApp(false);
    setDetail(null);
    setClosingDetail(false);
    setApp({ id, from: null, key: Date.now(), focus });
  }, []);

  /** Una referencia tocada (en un aviso, en el centro de notificaciones o en el bloqueo): la abre en su app. */
  const openReference = useCallback((index: number) => {
    if (leaving.current) return;
    const top = stack.current[stack.current.length - 1];
    if (top === 'nc' || top === 'cc') {
      // El centro deja su lugar en el historial a la app, si debajo estaba el inicio.
      if (stack.current.includes('app')) backPast(top);
      else stack.current[stack.current.length - 1] = 'app';
      setClosingOverlay(true);
    } else if (!stack.current.includes('app')) pushLayer('app');
    else if (top === 'detail') backPast('detail');
    showApp('references', String(index));
  }, [showApp]);

  const appClosed = useCallback(() => {
    setApp(null);
    setClosingApp(false);
    setDetail(null);
    setClosingDetail(false);
  }, []);
  // Al cerrar una app, el foco vuelve a su ícono (cuando el inicio ya no está inerte).
  useEffect(() => {
    const id = lastApp.current;
    if (app || locked || overlay || !id) return;
    screenRef.current?.querySelector<HTMLElement>(`[data-app="${id}"]`)?.focus({ preventScroll: true });
  }, [app, locked, overlay]);

  const unlock = useCallback(() => setLocked(false), []);
  useEffect(() => {
    if (!locked) screenRef.current?.querySelector<HTMLElement>('[data-app]')?.focus({ preventScroll: true });
  }, [locked]);

  // ---- notifications: a reference arrives after unlocking, and the launch when it lifts off

  const notify = useCallback((data: Notice) => {
    if (dndRef.current || leaving.current || overlayRef.current) return;
    setBanner({ ...data, key: Date.now() });
    getAmbience().notify();
    navigator.vibrate?.(12);
  }, []);

  useEffect(() => {
    if (locked || greeted.current || testimonials.length < 2) return;
    const id = window.setTimeout(() => {
      greeted.current = true;
      notify({ kind: 'reference', index: 1 });
    }, 2600);
    return () => window.clearTimeout(id);
  }, [locked, notify]);

  useEffect(() => {
    const phase = scene?.launch?.phase ?? null;
    if (phase === 'flight' && lastPhase.current === 'countdown') notify({ kind: 'launch' });
    lastPhase.current = phase;
  }, [scene, notify]);

  const openBanner = (data: BannerData) => {
    if (data.kind === 'reference') openReference(data.index);
    else leave({ kind: 'exit' });
  };

  const actions = useMemo<AppActions>(() => ({
    openDetail(id) {
      if (leaving.current || detailRef.current) return;
      pushLayer('detail');
      setClosingDetail(false);
      setDetail(id);
    },
    // De una app a otra (p. ej. de «Sobre mí» al CV): ocupa la misma entrada del historial.
    openApp: (id, focus) => showApp(id, focus),
    exit: () => leave({ kind: 'exit' }),
    classic: section => leave({ kind: 'classic', section }),
  }), [leave, showApp]);

  const toggleRadio = async () => setJazz(await latest.current.toggleRadio());
  const toggleDnd = () => {
    setDnd(value => {
      store(DND_KEY, value ? '0' : '1');
      return !value;
    });
  };
  const changeGlass = (value: number) => {
    setGlass(value);
    store(GLASS_KEY, value.toFixed(2));
  };

  const deviceW = framed ? SCREEN_W + 2 * BEZEL : layout.width;
  const deviceH = framed ? SCREEN_H + 2 * BEZEL : layout.height;
  const phoneState = useMemo(() => ({ now, battery, dnd }), [now, battery, dnd]);
  const bannerText = banner && (banner.kind === 'reference' ? `${testimonials[banner.index]?.name}: ${t(testimonials[banner.index]?.text ?? '')}` : ui.phone.notifications.launchNow);

  return (
    <PhoneContext.Provider value={phoneState}>
      <div className={`${styles.root} ${inter.variable}`} style={glassVars(glass)} role="dialog" aria-modal="true" aria-label={ui.phone.dialog}>
        {framed && <div ref={backdropRef} className={styles.backdrop} />}
        {framed && (
          <div ref={outsideRef} className={styles.outside}>
            <button type="button" className={styles.outsideBtn} onClick={actions.exit}>
              <Flame />
              {ui.phone.backToFire}
            </button>
            <button type="button" className={styles.outsideBtn} onClick={() => actions.classic()}>
              <Page />
              {ui.phone.classic}
            </button>
          </div>
        )}
        <div ref={placeRef} className={styles.place} style={{ left: layout.x, top: layout.y, width: deviceW * layout.scale, height: deviceH * layout.scale }}>
          <div className={styles.device} style={{ width: deviceW, height: deviceH, transform: `scale(${layout.scale})` }}>
            {framed && <div ref={frameRef} className={styles.frame} />}
            <div
              ref={screenRef}
              className={styles.screen}
              style={framed ? { left: BEZEL, top: BEZEL, width: SCREEN_W, height: SCREEN_H, borderRadius: 54 } : { left: 0, top: 0, width: layout.width, height: layout.height }}
            >
              <HomeScreen status={scene} behind={locked || Boolean(app) || Boolean(overlay)} onOpen={openApp} onWatchLaunch={actions.exit} />
              {app && (
                <AppView
                  key={app.key}
                  id={app.id}
                  from={app.from}
                  closing={closingApp}
                  detail={detail}
                  closingDetail={closingDetail}
                  focus={app.focus}
                  actions={actions}
                  onClose={closeApp}
                  onClosed={appClosed}
                  onCloseDetail={closeDetail}
                  onDetailClosed={() => {
                    setDetail(null);
                    setClosingDetail(false);
                  }}
                />
              )}
              {locked && (
                <LockScreen
                  now={now}
                  status={scene}
                  scale={layout.scale}
                  onUnlock={unlock}
                  onOpenReference={index => {
                    unlock();
                    openReference(index);
                  }}
                  onExit={actions.exit}
                  onClassic={() => actions.classic()}
                />
              )}
              {!overlay && <PullZones notifications={!locked} onNotifications={() => openOverlay('nc')} onControl={() => openOverlay('cc')} />}
              {overlay === 'nc' && (
                <NotificationCenter
                  status={scene}
                  closing={closingOverlay}
                  cleared={cleared}
                  onClear={() => setCleared(true)}
                  onClose={closeOverlay}
                  onClosed={() => {
                    setOverlay(null);
                    setClosingOverlay(false);
                  }}
                  onOpenReference={openReference}
                  onWatchLaunch={actions.exit}
                />
              )}
              {overlay === 'cc' && (
                <ControlCenter
                  status={scene}
                  closing={closingOverlay}
                  onClose={closeOverlay}
                  onClosed={() => {
                    setOverlay(null);
                    setClosingOverlay(false);
                  }}
                  dnd={dnd}
                  onDnd={toggleDnd}
                  glass={glass}
                  onGlass={changeGlass}
                  jazz={jazz}
                  onRadio={toggleRadio}
                  onExit={actions.exit}
                  onClassic={() => actions.classic()}
                />
              )}
              {banner && <Banner key={banner.key} data={banner} top={framed ? 54 : 10} onOpen={openBanner} onDone={() => setBanner(null)} />}
              {framed && <div className={styles.island} />}
            </div>
          </div>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {bannerText}
        </p>
      </div>
    </PhoneContext.Provider>
  );
}
