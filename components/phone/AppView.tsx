'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { gsap } from 'gsap';
import { useLanguage } from '@/lib/i18n';
import type { AppId } from './apps';
import { AppGlyphs, ChevronLeft } from './glyphs';
import { StatusBar, cx, iconColors } from './screens';
import AboutApp from './views/AboutApp';
import CvApp from './views/CvApp';
import ExperienceApp from './views/ExperienceApp';
import MessagesApp from './views/MessagesApp';
import ProjectsApp, { ProjectDetail, projectTitle } from './views/ProjectsApp';
import ReferencesApp from './views/ReferencesApp';
import SettingsApp from './views/SettingsApp';
import SoonApp from './views/SoonApp';
import StackApp from './views/StackApp';
import styles from './phone.module.css';

/** Un rectángulo dentro de la pantalla del móvil, en píxeles lógicos. */
export interface LocalRect { x: number; y: number; width: number; height: number }

/** Lo que una app puede pedirle al sistema. */
export interface AppActions {
  /** Abre una página dentro de la app (p. ej. la ficha de un proyecto); entra en el historial. */
  openDetail(id: string): void;
  /** Pasa a otra app (con `focus`, algo dentro de ella: p. ej. una referencia). */
  openApp(id: AppId, focus?: string): void;
  /** Sale del móvil, a la fogata. */
  exit(): void;
  /** Sale a la versión clásica del portafolio, en una sección. */
  classic(section?: string): void;
}

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function AppContent({ id, focus, actions }: { id: AppId; focus?: string; actions: AppActions }) {
  switch (id) {
    case 'projects': return <ProjectsApp actions={actions} />;
    case 'references': return <ReferencesApp focus={focus} />;
    case 'about': return <AboutApp actions={actions} />;
    case 'experience': return <ExperienceApp />;
    case 'stack': return <StackApp />;
    case 'cv': return <CvApp />;
    case 'settings': return <SettingsApp actions={actions} />;
    default: return <SoonApp id={id} actions={actions} />;
  }
}

/** La barra de título que aparece al desplazar (el título grande se va con el contenido). */
function NavBar({ title, on }: { title: string; on: boolean }) {
  return (
    <>
      <div className={cx(styles.navBar, on && styles.navBarOn)} />
      <span className={cx(styles.navTitle, on && styles.navTitleOn)} aria-hidden="true">
        {title}
      </span>
    </>
  );
}

interface AppViewProps {
  id: AppId;
  /** El ícono (o widget) desde el que se abrió: la app crece desde ahí y vuelve ahí al cerrarse. */
  from: LocalRect | null;
  /** Se pidió cerrarla: anima la salida y luego avisa con `onClosed`. */
  closing: boolean;
  /** La página abierta dentro de la app (la ficha de un proyecto), y si se está cerrando. */
  detail: string | null;
  closingDetail: boolean;
  /** Algo que resaltar dentro de la app al abrirla (p. ej. una referencia). */
  focus?: string;
  actions: AppActions;
  onClose(): void;
  onClosed(): void;
  onCloseDetail(): void;
  onDetailClosed(): void;
}

/** Una app abierta: crece desde su ícono, con la barra de estado, el botón de volver y la barra de inicio. */
export default function AppView(props: AppViewProps) {
  const { id, from, closing, detail, closingDetail, focus, actions, onClose, onClosed, onCloseDetail, onDetailClosed } = props;
  const { t, ui } = useLanguage();
  const win = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const splash = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ y: number; id: number } | null>(null);
  const [scrolled, setScrolled] = useState(false);

  /** Cómo se ve la ventana cuando ocupa el rectángulo `rect` (un ícono). */
  const shrinkTo = (rect: LocalRect, el: HTMLElement) => {
    const scaleX = rect.width / el.offsetWidth;
    const scaleY = rect.height / el.offsetHeight;
    return { x: rect.x, y: rect.y, scaleX, scaleY, borderRadius: `${15 / scaleX}px / ${15 / scaleY}px` };
  };

  useLayoutEffect(() => {
    const el = win.current;
    if (!el) return;
    const tl = gsap.timeline({ onComplete: () => back.current?.focus({ preventScroll: true }) });
    if (from && !still()) {
      tl.fromTo(el, shrinkTo(from, el), { x: 0, y: 0, scaleX: 1, scaleY: 1, borderRadius: '0px / 0px', duration: 0.55, ease: 'power3.out' }, 0);
      tl.fromTo(splash.current, { opacity: 1 }, { opacity: 0, duration: 0.3, ease: 'power1.out' }, 0.18);
    } else {
      tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: still() ? 0.15 : 0.3 }, 0);
      tl.set(splash.current, { opacity: 0 }, 0);
    }
    return () => {
      tl.kill();
    };
    // Solo al abrir.
  }, []);

  useEffect(() => {
    const el = win.current;
    if (!closing || !el) return;
    const tl = gsap.timeline({ onComplete: onClosed });
    if (from && !still()) {
      tl.to(splash.current, { opacity: 1, duration: 0.2 }, 0.12);
      tl.to(el, { ...shrinkTo(from, el), duration: 0.42, ease: 'power3.in' }, 0);
    } else tl.to(el, { opacity: 0, duration: still() ? 0.12 : 0.25 }, 0);
    return () => {
      tl.kill();
    };
    // Solo cuando se pide cerrarla.
  }, [closing]);

  const title = ui.phone.apps[id];

  return (
    <div ref={win} className={styles.appWin} role="region" aria-label={title}>
      <StatusBar />
      <div ref={page} className={styles.page} inert={detail !== null}>
        {id === 'messages' ? (
          // El chat tiene su propia cabecera, su lista desplazable y la barra para escribir.
          <MessagesApp actions={actions} />
        ) : (
          <>
            <NavBar title={title} on={scrolled} />
            <div className={styles.appScroll} onScroll={event => setScrolled(event.currentTarget.scrollTop > 40)}>
              <AppContent id={id} focus={focus} actions={actions} />
            </div>
          </>
        )}
        <button ref={back} type="button" className={cx(styles.glass, styles.dark, styles.appBack)} onClick={onClose} aria-label={ui.phone.homeBar}>
          <ChevronLeft />
        </button>
      </div>
      {detail !== null && id === 'projects' && (
        <DetailLayer key={detail} under={page} title={t(projectTitle(detail))} closing={closingDetail} onBack={onCloseDetail} onClosed={onDetailClosed}>
          <ProjectDetail id={detail} />
        </DetailLayer>
      )}
      <div ref={splash} className={styles.appSplash} style={iconColors(id)} aria-hidden="true">
        {AppGlyphs[id]}
      </div>
      <div className={styles.homeBar} />
      <button
        type="button"
        className={styles.homeBarHit}
        aria-label={ui.phone.homeBar}
        onClick={onClose}
        onPointerDown={event => {
          swipe.current = { y: event.clientY, id: event.pointerId };
        }}
        onPointerUp={event => {
          if (swipe.current && swipe.current.id === event.pointerId && swipe.current.y - event.clientY > 24) onClose();
          swipe.current = null;
        }}
      />
    </div>
  );
}

interface DetailProps {
  /** La página de debajo: se corre a la izquierda y se oscurece, como en iOS. */
  under: RefObject<HTMLDivElement | null>;
  title: string;
  closing: boolean;
  onBack(): void;
  onClosed(): void;
  children: ReactNode;
}

/** Una página que entra desde la derecha sobre la app (y sale por donde vino). */
function DetailLayer({ under, title, closing, onBack, onClosed, children }: DetailProps) {
  const { ui } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const [scrolled, setScrolled] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const tl = gsap.timeline({ onComplete: () => back.current?.focus({ preventScroll: true }) });
    if (still()) tl.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.15 });
    else {
      tl.fromTo(el, { xPercent: 100 }, { xPercent: 0, duration: 0.45, ease: 'power3.out' }, 0);
      if (under.current) tl.to(under.current, { xPercent: -24, filter: 'brightness(0.6)', duration: 0.45, ease: 'power3.out' }, 0);
    }
    return () => {
      tl.revert();
    };
    // Solo al abrir.
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!closing || !el) return;
    const tl = gsap.timeline({ onComplete: onClosed });
    if (still()) tl.to(el, { opacity: 0, duration: 0.12 });
    else {
      tl.to(el, { xPercent: 100, duration: 0.35, ease: 'power3.in' }, 0);
      if (under.current) tl.to(under.current, { xPercent: 0, filter: 'brightness(1)', duration: 0.35, ease: 'power3.in' }, 0);
    }
    return () => {
      tl.kill();
    };
    // Solo cuando se pide cerrarla.
  }, [closing]);

  return (
    <div ref={ref} className={styles.detail}>
      <NavBar title={title} on={scrolled} />
      <button ref={back} type="button" className={cx(styles.glass, styles.dark, styles.appBack)} onClick={onBack} aria-label={ui.phone.back}>
        <ChevronLeft />
      </button>
      <div className={cx(styles.appScroll, styles.detailScroll)} onScroll={event => setScrolled(event.currentTarget.scrollTop > 170)}>
        {children}
      </div>
    </div>
  );
}
