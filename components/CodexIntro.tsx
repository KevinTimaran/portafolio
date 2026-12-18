'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { AnnounceKey, ExperienceHandle, ScreenRect } from '@/lib/scene/experience';
import { PHONE_QUERY, isPhoneDevice } from '@/lib/device';
import { useLanguage } from '@/lib/i18n';
import { getAmbience } from '@/lib/scene/ambience';
import LanguageToggle from './LanguageToggle';
import SoundToggle from './SoundToggle';

// El móvil (KB OS) se descarga aparte: se precarga cuando la escena está lista, así abre al instante.
const loadPhone = () => import('./phone/PhoneOS');
const PhoneOS = dynamic(loadPhone, { ssr: false });

type Status = 'loading' | 'ready' | 'fallback';
type Target = 'book' | 'radio' | 'phone';

const IntroContext = createContext<{ backToFire(): void }>({ backToFire: () => {} });
/** Permite que el portafolio vuelva a mostrar la escena 3D. */
export const useIntro = () => useContext(IntroContext);

const DISPLAY = "'Cormorant Garamond', Georgia, serif";
const CAPS = "'Cinzel', Georgia, serif";

function Hotspot({ label, refCallback }: { label: string; refCallback: (el: HTMLDivElement | null) => void }) {
  return (
    <div
      ref={refCallback}
      aria-hidden="true"
      className="pointer-events-none absolute left-0 top-0 flex flex-col items-center gap-2.5 text-[#eadcc3] opacity-0 transition-opacity duration-500"
    >
      <span className="size-[7px] rotate-45 border border-[#e8cf9e] shadow-[0_0_18px_#dca96755]" />
      <i className="whitespace-nowrap text-sm [text-shadow:0_1px_12px_#000]" style={{ fontFamily: DISPLAY }}>
        {label}
      </i>
    </div>
  );
}

/**
 * Portada 3D: la fogata en la punta norte de Grímsey, bajo la aurora, con el libro, la radio y el móvil.
 * El libro abre el portafolio (`children`, la versión clásica de una página); el móvil abre KB OS, que
 * sale de la pantalla del móvil 3D. En un celular solo el móvil abre el portafolio, a pantalla completa.
 * Mientras carga se ve un cielo con aurora en CSS; si el equipo no puede con la escena, una imagen fija.
 */
export default function CodexIntro({ children }: { children: React.ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hotspots = useRef<Record<Target, HTMLDivElement | null>>({ book: null, radio: null, phone: null });
  const handle = useRef<ExperienceHandle | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [visible, setVisible] = useState(true);
  // Al saltar la escena se libera la GPU; al volver a la fogata se crea de nuevo.
  const [sceneKey, setSceneKey] = useState(0);
  const [announcement, setAnnouncement] = useState<AnnounceKey | null>(null);
  // El móvil abierto: a pantalla completa (celular) o en un marco (computador), saliendo de `origin`.
  const [phone, setPhone] = useState<{ mode: 'framed' | 'full'; origin: ScreenRect | null } | null>(null);
  const [phoneDevice, setPhoneDevice] = useState(false);
  const [hintAt, setHintAt] = useState(0);
  const classicSection = useRef<string | null>(null);
  // Se entró sin la escena («Entrar al portafolio» o la versión clásica): no se crea hasta volver a la fogata.
  const sceneOff = useRef(false);
  const { ui } = useLanguage();

  const reveal = useCallback(() => setVisible(false), []);

  useEffect(() => {
    const query = window.matchMedia(PHONE_QUERY);
    const sync = () => setPhoneDevice(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  /** El libro quedó abierto (versión clásica) o el móvil en la mano (KB OS sale de su pantalla). */
  const openFromScene = useCallback((mode: 'book' | 'phone') => {
    if (mode === 'phone') setPhone({ mode: isPhoneDevice() ? 'full' : 'framed', origin: handle.current?.phoneScreenRect() ?? null });
    else reveal();
  }, [reveal]);

  const announce = useCallback((key: AnnounceKey) => {
    setAnnouncement(key);
    if (key === 'phoneOnly') setHintAt(Date.now());
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const { book, radio, phone } = hotspots.current;
    if (!root || !canvas || !book || !radio || !phone) return;
    let cancelled = false;
    setStatus('loading');

    sceneOff.current = false;
    // three.js se carga solo en el navegador. Si mientras tanto se entró directo al portafolio, la escena
    // no se crea: no debe quedar dibujándose detrás (se crea al volver a la fogata).
    import('@/lib/scene/experience').then(({ createExperience }) => {
      if (cancelled || sceneOff.current) return;
      handle.current = createExperience({
        canvas,
        root,
        hotspots: { book, radio, phone },
        onStatus: setStatus,
        onAnnounce: announce,
        onOpen: openFromScene,
        bookEnabled: !isPhoneDevice(),
      });
    });

    return () => {
      cancelled = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [announce, openFromScene, sceneKey]);

  useEffect(() => {
    if (status === 'ready') void loadPhone();
  }, [status]);

  // Mientras la escena está a la vista, la página de abajo no se desplaza.
  useEffect(() => {
    document.documentElement.style.overflow = visible ? 'hidden' : '';
    if (visible) canvasRef.current?.focus({ preventScroll: true });
    else {
      // El portafolio empieza arriba, en la portada, o en la sección que pidió el móvil.
      const id = classicSection.current;
      classicSection.current = null;
      const section = id ? document.getElementById(id) : null;
      if (section) section.scrollIntoView({ behavior: 'instant', block: 'start' });
      else window.scrollTo({ top: 0, behavior: 'instant' });
    }
    return () => {
      document.documentElement.style.overflow = '';
    };
  }, [visible]);

  /** Entrar sin animación: se libera la escena para no gastar batería. En un celular se entra al móvil. */
  const skip = useCallback(() => {
    sceneOff.current = true;
    handle.current?.dispose();
    handle.current = null;
    if (isPhoneDevice()) setPhone({ mode: 'full', origin: null });
    else reveal();
  }, [reveal]);

  /** Del móvil a la fogata: la cámara se aleja del móvil (o la escena se crea otra vez si se había saltado). */
  const leavePhone = useCallback(() => {
    setPhone(null);
    if (handle.current) handle.current.close();
    else setSceneKey(key => key + 1);
  }, []);

  /** Del móvil a la versión clásica del portafolio, en la sección pedida. */
  const openClassic = useCallback((section?: string) => {
    setPhone(null);
    classicSection.current = section ?? null;
    sceneOff.current = true;
    handle.current?.dispose();
    handle.current = null;
    reveal();
  }, [reveal]);

  const backToFire = useCallback(() => {
    setVisible(true);
    if (handle.current) handle.current.close();
    else setSceneKey(key => key + 1);
  }, []);

  return (
    <IntroContext.Provider value={{ backToFire }}>
      <div inert={visible} aria-hidden={visible}>
        {children}
      </div>

      <div
        ref={rootRef}
        aria-hidden={!visible}
        inert={!visible}
        className={`group/scene aurora-backdrop fixed inset-0 z-[60] overflow-hidden text-[#eadcc3] transition-opacity duration-700 ${
          visible ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        <canvas
          // Un lienzo nuevo cada vez que se vuelve a la fogata: el contexto WebGL anterior se libera entero.
          key={sceneKey}
          ref={canvasRef}
          tabIndex={0}
          className={`block size-full touch-none outline-none transition-opacity duration-[1400ms] ${status === 'ready' ? 'opacity-100' : 'opacity-0'}`}
          aria-label={phoneDevice ? ui.scene.canvasPhone : ui.scene.canvas}
          inert={phone ? true : undefined}
        />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_51%_55%,transparent_30%,#04070b3a_70%,#03060aad_100%),linear-gradient(#04070b2b,transparent_30%,transparent_75%,#03060a91)]" />
        <div className="film-grain absolute inset-0" />

        <Hotspot label={ui.scene.book} refCallback={el => { hotspots.current.book = el; }} />
        <Hotspot label={ui.scene.radio} refCallback={el => { hotspots.current.radio = el; }} />
        <Hotspot label={ui.scene.phone} refCallback={el => { hotspots.current.phone = el; }} />

        <header className={`pointer-events-none absolute inset-x-[4.2%] top-6 flex items-center justify-between sm:top-8 ${phone ? 'hidden' : ''}`}>
          <span className="flex items-center gap-4 text-[9px] leading-[1.9] tracking-[2px] text-[#d2c0a0]" style={{ fontFamily: CAPS }}>
            <span className="pr-2 text-[39px] leading-none tracking-[-9px] text-[#d4b57e]" style={{ fontFamily: DISPLAY }}>
              K<span className="text-[30px]">B</span>
            </span>
            <span className="hidden sm:block">
              KEVIN STIVEN
              <br />
              BUESAQUILLO TIMARÁN
            </span>
          </span>
          <span className="pointer-events-auto flex items-center gap-2 text-[#cbb38e]">
            <LanguageToggle />
            <SoundToggle />
            <button
              type="button"
              onClick={skip}
              className="ml-1 hidden rounded-full border border-[#d4b57e]/50 px-4 py-2 text-[10px] tracking-[2px] text-[#eadcc3] transition hover:bg-[#d4b57e]/15 sm:inline-block"
              style={{ fontFamily: CAPS }}
            >
              {ui.scene.skip} →
            </button>
          </span>
        </header>

        <div className={`pointer-events-none absolute inset-x-0 bottom-6 px-4 text-center text-xs tracking-wide text-[#ab9c84] ${phone ? 'hidden' : ''}`}>
          {hintAt > 0 && (
            // En un celular, tocar el libro recuerda que el portafolio se abre en el móvil.
            <p key={hintAt} aria-hidden="true" className="mx-auto mb-3 w-fit animate-[toast_3.4s_ease_forwards] rounded-full border border-[#d4b57e]/50 bg-[#100e0a]/80 px-4 py-2 text-[12px] text-[#eadcc3] backdrop-blur-sm">
              {ui.scene.phoneOnly}
            </p>
          )}
          {status === 'loading' && (
            <>
              <span className="inline-flex items-center gap-2">
                <span className="inline-block animate-[breathe_2s_ease-in-out_infinite] text-[#bea175]">✧</span> {ui.scene.loading}
              </span>
              {/* En celular el botón de la cabecera no cabe: la entrada directa está aquí desde el primer momento. */}
              <button type="button" onClick={skip} className="pointer-events-auto mx-auto mt-3 block text-[11px] underline underline-offset-4 sm:hidden">
                {ui.scene.skip} →
              </button>
            </>
          )}
          {status === 'ready' && (
            <>
              {/* En celular el libro y el móvil pueden quedar fuera de la vista: botones directos. */}
              <div className="mb-3 hidden flex-wrap justify-center gap-2.5 group-data-[scene-state=idle]/scene:flex sm:!hidden">
                {!phoneDevice && (
                  <button
                    type="button"
                    onClick={() => handle.current?.openBook()}
                    className="pointer-events-auto rounded-full border border-[#d4b57e]/60 bg-[#100e0a]/70 px-5 py-2.5 text-[11px] tracking-[2px] text-[#eadcc3] backdrop-blur-sm transition active:scale-95"
                    style={{ fontFamily: CAPS }}
                  >
                    📖 {ui.scene.openBookButton}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handle.current?.openPhone()}
                  className="pointer-events-auto rounded-full border border-[#d4b57e]/60 bg-[#100e0a]/70 px-5 py-2.5 text-[11px] tracking-[2px] text-[#eadcc3] backdrop-blur-sm transition active:scale-95"
                  style={{ fontFamily: CAPS }}
                >
                  📱 {ui.scene.openPhoneButton}
                </button>
                <button type="button" onClick={skip} className="pointer-events-auto w-full pt-1 text-[11px] underline underline-offset-4">
                  {ui.scene.skip} →
                </button>
              </div>
              <span className="hidden sm:inline">{ui.scene.hintDesktop}</span>
              <span className="sm:hidden">{ui.scene.hintMobile}</span>
            </>
          )}
        </div>

        {status === 'fallback' && (
          // Último recurso (sin WebGL, GPU por software o cuadros muy lentos): la escena como imagen fija.
          <div className="absolute inset-0 flex flex-col items-center justify-end gap-5 p-8 pb-20 text-center">
            <Image src="/assets/grimsey-fallback.webp" alt="" fill unoptimized className="-z-10 object-cover" />
            <div className="absolute inset-0 -z-10 bg-[linear-gradient(transparent_35%,#03060acc_80%)]" />
            <p className="text-3xl sm:text-4xl" style={{ fontFamily: DISPLAY }}>{ui.scene.fallbackTitle}</p>
            <span className="text-[#c9bca6]">{ui.scene.fallbackText}</span>
            <button
              type="button"
              onClick={skip}
              className="border border-[#bea175]/60 bg-[#04070b]/60 px-7 py-3 text-xs tracking-[2px] backdrop-blur-sm"
              style={{ fontFamily: CAPS }}
            >
              {ui.scene.fallbackButton}
            </button>
          </div>
        )}

        <p className="sr-only" role="status" aria-live="polite">
          {announcement ? ui.scene.announce[announcement] : ''}
        </p>

        {phone && (
          <PhoneOS
            mode={phone.mode}
            origin={phone.origin}
            target={() => handle.current?.phoneScreenRect() ?? null}
            status={() => handle.current?.status() ?? null}
            toggleRadio={() => (handle.current ? handle.current.toggleRadio() : getAmbience().toggleJazz())}
            onExit={leavePhone}
            onClassic={openClassic}
          />
        )}
      </div>
    </IntroContext.Provider>
  );
}
