'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, type CSSProperties } from 'react';
import { gsap } from 'gsap';
import type { SceneStatus } from '@/lib/scene/experience';
import { useLanguage } from '@/lib/i18n';
import { phoneClock } from '@/lib/phone/clock';
import { profile } from '@/data/profile';
import { testimonials } from '@/data/testimonials';
import { APPS, DOCK, GRID, type AppId } from './apps';
import { usePhone } from './context';
import { AppGlyphs, Aurora, Battery, Flame, Lock, Moon, Page, Quote, Rocket, Signal, Wifi } from './glyphs';
import styles from './phone.module.css';

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ');

/** Colores del ícono de una app como variables de CSS. */
export const iconColors = (id: AppId) => ({ '--c1': APPS[id].colors[0], '--c2': APPS[id].colors[1] }) as CSSProperties;

/** La cuenta atrás del próximo despegue (m:ss y cuánto falta), o el vuelo en curso. */
export function launchView(status: SceneStatus | null) {
  const launch = status?.launch;
  if (!launch) return null;
  if (launch.phase === 'flight') return { flying: true as const };
  const s = Math.max(0, Math.ceil(launch.seconds));
  return {
    flying: false as const,
    time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
    progress: 1 - Math.min(1, launch.seconds / launch.period),
  };
}

/** Qué tan intensa está la aurora de la escena: nivel (débil, moderada, intensa) y de 0 a 100. */
export function auroraView(status: SceneStatus | null) {
  const a = status?.aurora ?? 0.8;
  return { index: a < 0.6 ? 0 : a < 0.95 ? 1 : 2, fill: Math.round(Math.min(1, Math.max(0, a - 0.3)) * 100) };
}

/** La barra de estado: la hora (o un nombre), «No molestar», la señal, el wifi y la batería. */
export function StatusBar({ label }: { label?: string }) {
  const { lang } = useLanguage();
  const { now, battery, dnd } = usePhone();
  return (
    <div className={styles.status} aria-hidden="true">
      <span className={styles.statusLeft}>
        {label ?? phoneClock(lang, now).time}
        {dnd && <Moon className={styles.statusMoon} />}
      </span>
      <span className={styles.statusRight}>
        <Signal />
        <Wifi />
        <Battery level={battery} />
      </span>
    </div>
  );
}

interface LockProps {
  now: Date;
  status: SceneStatus | null;
  /** Píxeles de pantalla por píxel lógico (el móvil está escalado). */
  scale: number;
  onUnlock(): void;
  /** Tocar la notificación desbloquea y abre esa referencia. */
  onOpenReference(index: number): void;
  onExit(): void;
  onClassic(): void;
}

/** Pantalla de bloqueo: la hora, dos widgets de la escena y la última referencia. Se abre deslizando hacia arriba. */
export function LockScreen({ now, status, scale, onUnlock, onOpenReference, onExit, onClassic }: LockProps) {
  const { lang, t, ui } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const { time, date } = phoneClock(lang, now);
  const launch = launchView(status);
  const aurora = auroraView(status);
  const latest = testimonials[0];

  const unlock = useCallback((then: () => void = onUnlock) => {
    const el = ref.current;
    if (!el) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    gsap.to(el, still ? { opacity: 0, duration: 0.2, onComplete: then } : { y: -el.clientHeight, duration: 0.42, ease: 'power3.in', onComplete: then });
  }, [onUnlock]);

  // Deslizar hacia arriba: la pantalla sigue al dedo; pasado un quinto de la altura (o con un gesto rápido) se abre.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { y: number; id: number } | null = null;
    let dragging = false;
    let last = { y: 0, t: 0 };
    let speed = 0;
    const down = (event: PointerEvent) => {
      if (event.button !== 0) return;
      start = { y: event.clientY, id: event.pointerId };
      dragging = false;
      last = { y: event.clientY, t: event.timeStamp };
      speed = 0;
    };
    const move = (event: PointerEvent) => {
      if (!start || event.pointerId !== start.id) return;
      const dy = (event.clientY - start.y) / scale;
      if (!dragging && Math.abs(dy) > 8) {
        dragging = true;
        el.setPointerCapture(event.pointerId);
      }
      if (!dragging) return;
      const dt = event.timeStamp - last.t;
      if (dt > 0) speed = (event.clientY - last.y) / scale / dt;
      last = { y: event.clientY, t: event.timeStamp };
      gsap.set(el, { y: Math.min(0, dy) });
    };
    const up = (event: PointerEvent) => {
      if (!start || event.pointerId !== start.id) return;
      const dy = (event.clientY - start.y) / scale;
      start = null;
      if (!dragging) return;
      dragging = false;
      if (dy < -el.clientHeight * 0.2 || speed < -0.5) gsap.to(el, { y: -el.clientHeight, duration: 0.28, ease: 'power2.in', onComplete: onUnlock });
      else gsap.to(el, { y: 0, duration: 0.45, ease: 'back.out(1.6)' });
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, [scale, onUnlock]);

  return (
    <div ref={ref} className={styles.lock}>
      <div className={styles.wall} />
      <div className={styles.wallShade} />
      <StatusBar label="KB OS" />
      <Lock className={styles.lockIcon} />
      <div className={styles.date}>{date}</div>
      <div className={styles.clock}>{time}</div>
      <div className={styles.lockWidgets}>
        <div className={cx(styles.glass, styles.lockWidget)} style={{ width: 176 }}>
          <Rocket />
          <div>
            <div className={styles.k}>{ui.phone.launch.short}</div>
            <div className={styles.v}>{launch ? (launch.flying ? ui.phone.launch.flying : ui.phone.launch.in(launch.time)) : '—'}</div>
          </div>
        </div>
        <div className={cx(styles.glass, styles.lockWidget)} style={{ width: 150 }}>
          <div className={styles.ring} style={{ '--level': `${aurora.fill}%` } as CSSProperties}>
            <Aurora />
          </div>
          <div>
            <div className={styles.k}>{ui.phone.aurora.short}</div>
            <div className={styles.v}>{ui.phone.aurora.levels[aurora.index]}</div>
          </div>
        </div>
      </div>
      {latest && (
        <div className={styles.stack}>
          <button type="button" className={cx(styles.glass, styles.dark, styles.notif)} onClick={() => unlock(() => onOpenReference(0))}>
            <span className={styles.notifIcon}>
              <Quote />
            </span>
            <span className={styles.notifTop}>
              <span>{latest.name}</span>
              <time>{ui.phone.now}</time>
            </span>
            <span className={styles.notifSub}>
              {ui.phone.apps.references} · {t(latest.role)}
            </span>
            <span className={styles.notifBody}>«{t(latest.text)}»</span>
          </button>
          {testimonials.length > 1 && <span className={cx(styles.glass, styles.dark, styles.behind, styles.behind1)} />}
          {testimonials.length > 2 && <span className={cx(styles.glass, styles.dark, styles.behind, styles.behind2)} />}
        </div>
      )}
      {testimonials.length > 1 && <div className={styles.more}>{ui.phone.moreReferences(testimonials.length - 1)}</div>}
      <button type="button" className={cx(styles.glass, styles.dark, styles.corner, styles.cornerLeft)} onClick={onExit} aria-label={ui.phone.backToFire} title={ui.phone.backToFire}>
        <Flame />
      </button>
      <button type="button" className={cx(styles.glass, styles.dark, styles.corner, styles.cornerRight)} onClick={onClassic} aria-label={ui.phone.classic} title={ui.phone.classic}>
        <Page />
      </button>
      {/* El móvil es un diálogo: el foco entra en él por aquí. */}
      <button type="button" className={styles.unlockHint} onClick={() => unlock()} aria-label={ui.phone.unlockLabel} autoFocus>
        {ui.phone.unlock}
      </button>
      <div className={styles.homeBar} />
    </div>
  );
}

function AppIcon({ id, dock, onOpen }: { id: AppId; dock?: boolean; onOpen(id: AppId, icon: HTMLElement | null): void }) {
  const { ui } = useLanguage();
  const app = APPS[id];
  const label = ui.phone.apps[id];
  const inner = (
    <>
      <span className={styles.iconWrap}>
        <span className={styles.icon} style={iconColors(id)} data-icon="">
          {AppGlyphs[id]}
        </span>
        {app.badge ? <span className={styles.badge}>{app.badge}</span> : null}
      </span>
      {!dock && <span className={styles.appLabel}>{label}</span>}
    </>
  );
  const className = dock ? styles.dockApp : styles.app;
  if (app.href) {
    return (
      <a className={className} href={app.href} target="_blank" rel="noopener noreferrer" aria-label={`${label} (${ui.phone.newTab})`} data-app={id}>
        {inner}
      </a>
    );
  }
  return (
    <button type="button" className={className} aria-label={label} data-app={id} onClick={event => onOpen(id, event.currentTarget.querySelector<HTMLElement>('[data-icon]'))}>
      {inner}
    </button>
  );
}

interface HomeProps {
  status: SceneStatus | null;
  /** Hay una app abierta (o el móvil está bloqueado): el inicio queda atrás, más pequeño y oscuro. */
  behind: boolean;
  onOpen(id: AppId, icon: HTMLElement | null): void;
  /** El widget del despegue lleva a la fogata, a verlo. */
  onWatchLaunch(): void;
}

/** Pantalla de inicio: tu tarjeta, las apps, los widgets de Grímsey y del despegue, y el dock. */
export function HomeScreen({ status, behind, onOpen, onWatchLaunch }: HomeProps) {
  const { t, ui } = useLanguage();
  const launch = launchView(status);
  const aurora = auroraView(status);
  const location = profile.facts[0] ? t(profile.facts[0].value) : '';

  return (
    <div className={cx(styles.home, behind && styles.homeBehind)} inert={behind}>
      <div className={styles.wall} />
      <div className={styles.wallShade} style={{ background: 'rgba(0,0,0,.22)' }} />
      <StatusBar />
      <div className={styles.homeContent}>
        <button
          type="button"
          className={cx(styles.glass, styles.dark, styles.profile)}
          aria-label={`${profile.fullName} · ${ui.phone.apps.about}`}
          onClick={event => onOpen('about', event.currentTarget)}
        >
          <span className={styles.avatar}>
            {profile.portrait && <Image src={profile.portrait} alt="" fill sizes="74px" style={{ objectFit: 'cover', objectPosition: '50% 22%' }} />}
          </span>
          <span>
            <span className={styles.profileName}>
              {profile.name}
              <br />
              {profile.surname}
            </span>
            <span className={styles.profileRole}>{t(profile.role)}</span>
          </span>
          <span className={styles.avail}>
            <span>
              <i className={styles.dot} />
              {ui.phone.available}
            </span>
            <span>{location}</span>
          </span>
        </button>

        <div className={styles.apps}>
          {GRID.map(id => (
            <AppIcon key={id} id={id} onOpen={onOpen} />
          ))}
        </div>

        <div className={styles.widgets}>
          <div className={cx(styles.small, styles.weather)}>
            <span className={styles.wTitle}>{ui.phone.aurora.place}</span>
            <span className={styles.wBig}>{ui.phone.aurora.levels[aurora.index]}</span>
            <span className={styles.meter} aria-hidden="true">
              {[0, 1, 2, 3, 4].map(i => (
                <i key={i} className={i < Math.max(1, Math.round(aurora.fill / 20)) ? styles.on : undefined} />
              ))}
            </span>
            <span className={styles.wFoot}>
              {ui.phone.aurora.title}
              <small>{ui.phone.aurora.night}</small>
            </span>
          </div>
          <button type="button" className={cx(styles.small, styles.launch)} onClick={onWatchLaunch} aria-label={`${ui.phone.launch.title} · ${ui.phone.launch.watch}`}>
            <span className={styles.lK}>{ui.phone.launch.title}</span>
            {launch ? (
              launch.flying ? <span className={styles.lMid}>{ui.phone.launch.flying} 🚀</span> : <span className={styles.lBig}>{launch.time}</span>
            ) : (
              <span className={styles.lMid}>{ui.phone.launch.none}</span>
            )}
            <span className={styles.bar}>
              <i style={{ width: `${(launch ? (launch.flying ? 1 : launch.progress) : 0) * 100}%` }} />
            </span>
            <span className={styles.lFoot}>{launch?.flying ? ui.phone.launch.watch : ui.phone.launch.pad}</span>
          </button>
        </div>
      </div>

      <div className={cx(styles.glass, styles.dock)}>
        {DOCK.map(id => (
          <AppIcon key={id} id={id} dock onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}
