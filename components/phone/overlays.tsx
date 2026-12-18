'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { gsap } from 'gsap';
import type { SceneStatus } from '@/lib/scene/experience';
import { getAmbience } from '@/lib/scene/ambience';
import { phoneClock } from '@/lib/phone/clock';
import { useLanguage } from '@/lib/i18n';
import { profile } from '@/data/profile';
import { testimonials } from '@/data/testimonials';
import { usePhone } from './context';
import { Aurora, Check, Close, DownloadIcon, Flame, GlassIcon, Moon, Page, Pause, Play, Quote, Rocket, Share, Speaker } from './glyphs';
import { StatusBar, auroraView, cx, launchView } from './screens';
import styles from './phone.module.css';

const SOUND_EVENT = 'codex-sound-change';
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Las iniciales de una persona, para su avatar. */
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();
const AVATARS: [string, string][] = [['#4ce3b8', '#13806b'], ['#8fa6ff', '#5a3fe0'], ['#ffb15e', '#d9531c'], ['#ff86b0', '#d6346c']];
export const avatarColors = (index: number) => ({ '--c1': AVATARS[index % AVATARS.length][0], '--c2': AVATARS[index % AVATARS.length][1] }) as CSSProperties;

/** Arrastrar hacia arriba (o tocar) la barra de abajo: cierra la capa. */
function HomeHandle({ label, onClose }: { label: string; onClose(): void }) {
  const start = useRef<{ y: number; id: number } | null>(null);
  return (
    <>
      <div className={styles.homeBar} />
      <button
        type="button"
        className={styles.homeBarHit}
        aria-label={label}
        onClick={onClose}
        onPointerDown={event => {
          start.current = { y: event.clientY, id: event.pointerId };
        }}
        onPointerUp={event => {
          if (start.current && start.current.id === event.pointerId && start.current.y - event.clientY > 24) onClose();
          start.current = null;
        }}
      />
    </>
  );
}

/* ---------- pulling down from the top: notifications (left) and Control Center (right) ---------- */

/** Dos zonas invisibles sobre la barra de estado: tocar o deslizar hacia abajo abre cada centro. */
export function PullZones({ notifications, onNotifications, onControl }: { notifications: boolean; onNotifications(): void; onControl(): void }) {
  const { ui } = useLanguage();
  const start = useRef<{ y: number; id: number } | null>(null);
  const zone = (label: string, open: () => void, className: string) => (
    <button
      type="button"
      className={className}
      aria-label={label}
      title={label}
      onPointerDown={event => {
        start.current = { y: event.clientY, id: event.pointerId };
      }}
      onPointerMove={event => {
        if (start.current && start.current.id === event.pointerId && event.clientY - start.current.y > 16) {
          start.current = null;
          open();
        }
      }}
      onPointerUp={() => {
        start.current = null;
      }}
      onClick={open}
    />
  );
  return (
    <>
      {notifications && zone(ui.phone.notifications.open, onNotifications, styles.pullLeft)}
      {zone(ui.phone.control.open, onControl, styles.pullRight)}
    </>
  );
}

/* ---------- a notification banner ---------- */

/** Lo que avisa un banner: una referencia o el despegue. */
export type Notice = { kind: 'reference'; index: number } | { kind: 'launch' };
export type BannerData = Notice & { key: number };

/** Un aviso que baja desde arriba: se va solo, se aparta deslizándolo hacia arriba y al tocarlo se abre. */
export function Banner({ data, top, onOpen, onDone }: { data: BannerData; top: number; onOpen(data: BannerData): void; onDone(): void }) {
  const { t, ui } = useLanguage();
  const ref = useRef<HTMLButtonElement>(null);
  const gone = useRef(false);
  const swipe = useRef<{ y: number; id: number } | null>(null);
  const swiped = useRef(false);

  const hide = useCallback((then?: () => void) => {
    if (gone.current) return;
    gone.current = true;
    const el = ref.current;
    const end = () => {
      onDone();
      then?.();
    };
    if (!el) return end();
    gsap.to(el, { yPercent: -150, opacity: 0, duration: still() ? 0.1 : 0.32, ease: 'power2.in', onComplete: end });
  }, [onDone]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tween = gsap.fromTo(el, { yPercent: -150, opacity: 0 }, { yPercent: 0, opacity: 1, duration: still() ? 0.15 : 0.55, ease: 'back.out(1.4)' });
    const timer = window.setTimeout(() => hide(), 6500);
    return () => {
      tween.kill();
      window.clearTimeout(timer);
    };
    // Una vez por aviso.
  }, []);

  const person = data.kind === 'reference' ? testimonials[data.index] : null;
  return (
    <button
      ref={ref}
      type="button"
      className={cx(styles.glass, styles.dark, styles.notif, styles.banner)}
      style={{ top }}
      onClick={() => {
        if (swiped.current) return;
        hide(() => onOpen(data));
      }}
      onPointerDown={event => {
        swiped.current = false;
        swipe.current = { y: event.clientY, id: event.pointerId };
      }}
      onPointerUp={event => {
        if (swipe.current && swipe.current.id === event.pointerId && swipe.current.y - event.clientY > 18) {
          swiped.current = true;
          hide();
        }
        swipe.current = null;
      }}
    >
      {person ? (
        <>
          <span className={styles.notifIcon}>
            <Quote />
          </span>
          <span className={styles.notifTop}>
            <span>{person.name}</span>
            <time>{ui.phone.now}</time>
          </span>
          <span className={styles.notifSub}>
            {ui.phone.apps.references} · {t(person.role)}
          </span>
          <span className={styles.notifBody}>«{t(person.text)}»</span>
        </>
      ) : (
        <>
          <span className={cx(styles.notifIcon, styles.notifIconDark)}>
            <Rocket />
          </span>
          <span className={styles.notifTop}>
            <span>{ui.phone.notifications.launchTitle}</span>
            <time>{ui.phone.now}</time>
          </span>
          <span className={styles.notifBody} style={{ gridRow: 'span 2' }}>
            {ui.phone.notifications.launchNow}
          </span>
        </>
      )}
    </button>
  );
}

/* ---------- Notification Center ---------- */

interface CenterProps {
  status: SceneStatus | null;
  closing: boolean;
  cleared: boolean;
  onClear(): void;
  onClose(): void;
  onClosed(): void;
  onOpenReference(index: number): void;
  onWatchLaunch(): void;
}

/** El centro de notificaciones: baja desde arriba con tus referencias y el estado del despegue. */
export function NotificationCenter({ status, closing, cleared, onClear, onClose, onClosed, onOpenReference, onWatchLaunch }: CenterProps) {
  const { lang, t, ui } = useLanguage();
  const { now } = usePhone();
  const ref = useRef<HTMLDivElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const { time, date } = phoneClock(lang, now);
  const launch = launchView(status);
  const shown = collapsed ? testimonials.slice(0, 1) : testimonials;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tween = still() ? gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.15 }) : gsap.fromTo(el, { yPercent: -100 }, { yPercent: 0, duration: 0.5, ease: 'power3.out' });
    return () => {
      tween.kill();
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!closing || !el) return;
    const tween = still() ? gsap.to(el, { opacity: 0, duration: 0.12, onComplete: onClosed }) : gsap.to(el, { yPercent: -100, duration: 0.38, ease: 'power3.in', onComplete: onClosed });
    return () => {
      tween.kill();
    };
    // Solo cuando se pide cerrarlo.
  }, [closing]);

  return (
    <div ref={ref} className={styles.layer} role="region" aria-label={ui.phone.notifications.open}>
      <div className={styles.layerWall} />
      <StatusBar />
      <div className={styles.layerScroll}>
        <div className={styles.centerTime}>
          <b>{time}</b>
          <span>{date}</span>
        </div>
        {!cleared && testimonials.length > 0 && (
          <section>
            <div className={styles.ncHead}>
              <h2>{ui.phone.apps.references}</h2>
              <span className={styles.ncBtns}>
                {testimonials.length > 1 && (
                  <button type="button" className={cx(styles.glass, styles.pillBtn)} onClick={() => setCollapsed(value => !value)}>
                    {collapsed ? ui.phone.notifications.showMore(testimonials.length - 1) : ui.phone.notifications.showLess}
                  </button>
                )}
                <button type="button" className={cx(styles.glass, styles.pillBtn, styles.pillRound)} onClick={onClear} aria-label={ui.phone.notifications.clear}>
                  <Close />
                </button>
              </span>
            </div>
            <div className={styles.ncStack}>
              {shown.map((person, index) => (
                <button key={person.name} type="button" className={cx(styles.glass, styles.dark, styles.ref)} onClick={() => onOpenReference(index)}>
                  <span className={styles.refWho}>
                    <span className={styles.ini} style={avatarColors(index)}>
                      {initials(person.name)}
                    </span>
                    <span>
                      <span className={styles.refName}>{person.name}</span>
                      <span className={styles.refRole}>{t(person.role)}</span>
                    </span>
                    {index === 0 && <time className={styles.refTime}>{ui.phone.now}</time>}
                  </span>
                  <span className={styles.refText}>{t(person.text)}</span>
                </button>
              ))}
              {collapsed && testimonials.length > 1 && (
                <>
                  <span className={cx(styles.glass, styles.dark, styles.behind, styles.behind1)} />
                  {testimonials.length > 2 && <span className={cx(styles.glass, styles.dark, styles.behind, styles.behind2)} />}
                </>
              )}
            </div>
          </section>
        )}
        {launch && (
          <button type="button" className={cx(styles.glass, styles.dark, styles.sys)} onClick={onWatchLaunch}>
            <span className={cx(styles.notifIcon, styles.notifIconDark)}>
              <Rocket />
            </span>
            <span className={styles.notifTop}>
              <span>{ui.phone.notifications.launchTitle}</span>
            </span>
            <span className={styles.notifBody} style={{ gridRow: 'span 2' }}>
              {launch.flying ? ui.phone.notifications.launchNow : ui.phone.notifications.launchSoon(launch.time)}
            </span>
          </button>
        )}
        {cleared && !launch && <p className={styles.ncEmpty}>{ui.phone.notifications.cleared}</p>}
      </div>
      <HomeHandle label={ui.phone.notifications.close} onClose={onClose} />
    </div>
  );
}

/* ---------- Control Center ---------- */

/** Un control deslizante vertical, como los de iOS (se arrastra o se mueve con las flechas). */
function Slider({ label, value, onChange, children }: { label: string; value: number; onChange(value: number): void; children: ReactNode }) {
  const set = (target: HTMLElement, clientY: number) => {
    const rect = target.getBoundingClientRect();
    onChange(clamp01(1 - (clientY - rect.top) / rect.height));
  };
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      className={cx(styles.glass, styles.dark, styles.slider)}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        set(event.currentTarget, event.clientY);
      }}
      onPointerMove={event => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) set(event.currentTarget, event.clientY);
      }}
      onKeyDown={event => {
        const step = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 0.1 : event.key === 'ArrowDown' || event.key === 'ArrowLeft' ? -0.1 : 0;
        if (!step) return;
        event.preventDefault();
        onChange(clamp01(value + step));
      }}
    >
      <span className={styles.sliderFill} style={{ height: `${value * 100}%` }} />
      <span className={styles.sliderIcon}>{children}</span>
    </div>
  );
}

interface ControlProps {
  status: SceneStatus | null;
  closing: boolean;
  onClose(): void;
  onClosed(): void;
  dnd: boolean;
  onDnd(): void;
  glass: number;
  onGlass(value: number): void;
  jazz: boolean;
  onRadio(): void;
  onExit(): void;
  onClassic(): void;
}

/** El centro de control: radio, idioma, sonido, «No molestar», compartir, cristal, volumen y salidas. */
export function ControlCenter(props: ControlProps) {
  const { status, closing, onClose, onClosed, dnd, onDnd, glass, onGlass, jazz, onRadio, onExit, onClassic } = props;
  const { lang, setLang, ui } = useLanguage();
  const c = ui.phone.control;
  const ref = useRef<HTMLDivElement>(null);
  const [sound, setSound] = useState(false);
  const [volume, setVolume] = useState(1);
  const [copied, setCopied] = useState(false);
  const launch = launchView(status);
  const aurora = auroraView(status);
  const cv = profile.documents[0]?.url ?? profile.cvUrl;

  useEffect(() => {
    const ambience = getAmbience();
    setSound(ambience.isEnabled());
    setVolume(ambience.getVolume());
    const sync = (event: Event) => setSound((event as CustomEvent<boolean>).detail);
    window.addEventListener(SOUND_EVENT, sync);
    return () => window.removeEventListener(SOUND_EVENT, sync);
  }, []);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tween = gsap.fromTo(el, { opacity: 0, scale: still() ? 1 : 1.06 }, { opacity: 1, scale: 1, duration: still() ? 0.15 : 0.35, ease: 'power2.out' });
    return () => {
      tween.kill();
    };
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!closing || !el) return;
    const tween = gsap.to(el, { opacity: 0, scale: still() ? 1 : 1.06, duration: still() ? 0.12 : 0.25, ease: 'power2.in', onComplete: onClosed });
    return () => {
      tween.kill();
    };
    // Solo cuando se pide cerrarlo.
  }, [closing]);

  async function toggleSound() {
    const next = await getAmbience().toggle();
    window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: next }));
  }

  async function share() {
    const url = window.location.origin + window.location.pathname;
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      /* Compartir cancelado o sin permiso: no pasa nada. */
    }
  }

  return (
    <div ref={ref} className={styles.layer} role="region" aria-label={c.open}>
      <div className={cx(styles.layerWall, styles.layerWallDark)} />
      {/* Tocar fuera de los controles lo cierra, como en iOS. */}
      <button type="button" className={styles.layerDismiss} aria-label={c.close} onClick={onClose} />
      <StatusBar />
      <div className={styles.cc}>
        <div className={cx(styles.glass, styles.dark, styles.tile, styles.music)}>
          <span className={styles.musicArt}>
            <Flame />
          </span>
          <span className={styles.musicTitle}>{c.radio}</span>
          <span className={styles.musicSub}>{c.radioSub}</span>
          <span className={styles.musicRow}>
            <span className={cx(styles.eq, jazz && styles.eqOn)} aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <button type="button" className={styles.musicBtn} onClick={onRadio} aria-pressed={jazz} aria-label={jazz ? c.pause : c.play}>
              {jazz ? <Pause /> : <Play />}
            </button>
          </span>
        </div>
        <button type="button" className={cx(styles.glass, styles.dark, styles.toggle, styles.toggleAurora)} aria-label={`${c.language}: ${lang.toUpperCase()}`} onClick={() => setLang(lang === 'es' ? 'en' : 'es')}>
          <span className={styles.toggleText}>{lang.toUpperCase()}</span>
        </button>
        <button type="button" className={cx(styles.glass, styles.dark, styles.toggle, sound && styles.toggleOn)} aria-pressed={sound} aria-label={c.sound} onClick={toggleSound}>
          <Speaker on={sound} />
        </button>
        <button type="button" className={cx(styles.glass, styles.dark, styles.toggle, dnd && styles.toggleViolet)} aria-pressed={dnd} aria-label={c.dnd} onClick={onDnd}>
          <Moon />
        </button>
        <button type="button" className={cx(styles.glass, styles.dark, styles.toggle, copied && styles.toggleOn)} aria-label={copied ? c.copied : `${c.share} · ${c.shareSub}`} onClick={share}>
          {copied ? <Check /> : <Share />}
        </button>

        <Slider label={c.glass} value={glass} onChange={onGlass}>
          <GlassIcon />
        </Slider>
        <Slider
          label={c.volume}
          value={volume}
          onChange={value => {
            setVolume(value);
            getAmbience().setVolume(value);
          }}
        >
          <Speaker on={volume > 0} />
        </Slider>
        <button type="button" className={cx(styles.glass, styles.dark, styles.tile, styles.wide)} onClick={onClassic}>
          <span className={styles.wideIcon}>
            <Page />
          </span>
          <span>
            {ui.phone.classic}
            <small>{c.classicSub}</small>
          </span>
        </button>
        <a className={cx(styles.glass, styles.dark, styles.tile, styles.wide)} href={cv} download>
          <span className={styles.wideIcon}>
            <DownloadIcon />
          </span>
          <span>
            {c.cv}
            <small>{ui.phone.cv.kind}</small>
          </span>
        </a>

        <button type="button" className={cx(styles.glass, styles.dark, styles.tile, styles.fire)} onClick={onExit}>
          <Flame />
          {ui.phone.backToFire}
        </button>
        <div className={cx(styles.glass, styles.dark, styles.tile, styles.now)}>
          <Aurora />
          <span>
            {c.now}
            <small>
              {ui.phone.aurora.title} {ui.phone.aurora.levels[aurora.index].toLowerCase()}
              {launch && ` · ${launch.flying ? ui.phone.launch.flying.toLowerCase() : `${ui.phone.launch.short.toLowerCase()} ${ui.phone.launch.in(launch.time)}`}`}
            </small>
          </span>
        </div>
      </div>
      <HomeHandle label={c.close} onClose={onClose} />
    </div>
  );
}
