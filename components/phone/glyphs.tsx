/** Íconos de KB OS: trazos propios (ni los íconos de Apple ni SF Symbols, que no se pueden usar en la web). */

type Props = { className?: string };

export const Signal = (props: Props) => (
  <svg viewBox="0 0 18 12" width="18" height="12" fill="currentColor" aria-hidden="true" {...props}>
    <rect x="0" y="8" width="3" height="4" rx=".9" /><rect x="5" y="5.5" width="3" height="6.5" rx=".9" />
    <rect x="10" y="3" width="3" height="9" rx=".9" /><rect x="15" y="0" width="3" height="12" rx=".9" />
  </svg>
);

export const Wifi = (props: Props) => (
  <svg viewBox="0 0 16 12" width="16" height="12" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M8 11.6 5.6 9a3.4 3.4 0 0 1 4.8 0z" />
    <path d="M8 5.4c1.9 0 3.6.7 4.9 1.9l1.2-1.3A8.6 8.6 0 0 0 8 3.6 8.6 8.6 0 0 0 1.9 6l1.2 1.3A7 7 0 0 1 8 5.4z" />
    <path d="M8 1.8c2.9 0 5.5 1.1 7.5 3l1.1-1.2A12.3 12.3 0 0 0 8 0 12.3 12.3 0 0 0-.6 3.6L.5 4.8a10.6 10.6 0 0 1 7.5-3z" />
  </svg>
);

/** La batería, llena hasta `level` (0 a 1). */
export const Battery = ({ level, className }: Props & { level: number }) => (
  <svg viewBox="0 0 28 13" width="28" height="13" fill="currentColor" aria-hidden="true" className={className}>
    <rect x=".6" y=".6" width="23.4" height="11.8" rx="3.6" fill="none" stroke="currentColor" strokeOpacity=".45" strokeWidth="1.1" />
    <rect x="2.2" y="2.2" width={Math.max(2, 19.2 * level)} height="8.6" rx="2.1" />
    <path d="M25.6 4.4v4.2c.9-.3 1.6-1.1 1.6-2.1s-.7-1.8-1.6-2.1z" fillOpacity=".45" />
  </svg>
);

export const Lock = (props: Props) => (
  <svg viewBox="0 0 16 20" width="16" height="20" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M8 1.5a4.5 4.5 0 0 1 4.5 4.5v2.5h.5a1.5 1.5 0 0 1 1.5 1.5v7.5a1.5 1.5 0 0 1-1.5 1.5H3a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 3 8.5h.5V6A4.5 4.5 0 0 1 8 1.5zm0 1.8A2.7 2.7 0 0 0 5.3 6v2.5h5.4V6A2.7 2.7 0 0 0 8 3.3z" />
  </svg>
);

export const Moon = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.6 8.6 0 1 0 11.1 11.1z" />
  </svg>
);

export const Speaker = ({ on = true, ...props }: Props & { on?: boolean }) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M4 9h3.6L12.5 5v14l-4.9-4H4z" />
    {on ? (
      <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    ) : (
      <path d="m16 9.5 5 5m0-5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    )}
  </svg>
);

export const Share = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M12 2.6 7.6 7l1.3 1.3 2.2-2.2v9.4h1.8V6.1l2.2 2.2L16.4 7z" />
    <path d="M6 10h2v1.8H6.6v8.4h10.8v-8.4H16V10h2a1.6 1.6 0 0 1 1.6 1.6v9a1.6 1.6 0 0 1-1.6 1.6H6a1.6 1.6 0 0 1-1.6-1.6v-9A1.6 1.6 0 0 1 6 10z" />
  </svg>
);

export const Play = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M7 4.6v14.8c0 .8.9 1.3 1.6.9l12-7.4c.6-.4.6-1.4 0-1.8l-12-7.4C7.9 3.3 7 3.8 7 4.6z" />
  </svg>
);

export const Pause = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
    <rect x="5.5" y="4" width="4.5" height="16" rx="1.4" />
    <rect x="14" y="4" width="4.5" height="16" rx="1.4" />
  </svg>
);

export const Sun = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
    <circle cx="12" cy="12" r="4.4" />
    <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** El cristal: un panel con un brillo en diagonal. */
export const GlassIcon = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true" {...props}>
    <rect x="4" y="4" width="16" height="16" rx="5" />
    <path d="M8 13.5 13.5 8M9.5 16.5l7-7" strokeLinecap="round" opacity=".7" />
  </svg>
);

export const Check = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const Close = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true" {...props}>
    <path d="m7 7 10 10M17 7 7 17" />
  </svg>
);

export const Flame = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...props}>
    <path d="M12.5 2c.4 3.2 4.9 5.3 4.9 10.4A5.4 5.4 0 0 1 12 18a5.4 5.4 0 0 1-5.4-5.6c0-2.4 1.3-4 2.6-5.3.2 1.6.9 2.7 2 3.2C11 7.5 11.5 4.6 12.5 2z" fill="#ffb15e" />
    <path d="M12 22c-3.6 0-6-1.2-6-2.8 0-.9.8-1.6 2.1-2.1.9 1.6 2.3 2.4 3.9 2.4s3-.8 3.9-2.4c1.3.5 2.1 1.2 2.1 2.1 0 1.6-2.4 2.8-6 2.8z" fill="#ff7a3c" />
  </svg>
);

/** La versión clásica: una página de una columna. */
export const Page = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true" {...props}>
    <rect x="4" y="3.5" width="16" height="3" rx="1.5" /><rect x="4" y="9" width="16" height="3" rx="1.5" />
    <rect x="4" y="14.5" width="16" height="3" rx="1.5" /><rect x="4" y="20" width="10" height="1.6" rx=".8" opacity=".6" />
  </svg>
);

export const Rocket = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...props}>
    <path d="M12 2.2c2.6 1.9 4 4.9 4 8.6v5.4l2.3 2.6c.3.3.1.9-.4.9H6.1c-.5 0-.7-.6-.4-.9L8 16.2v-5.4c0-3.7 1.4-6.7 4-8.6z" fill="#fff" />
    <circle cx="12" cy="9.6" r="1.7" fill="#2a2522" />
    <path d="M10.4 20.2h3.2l-.7 2.1h-1.8z" fill="#ff9f5a" />
  </svg>
);

export const Aurora = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" strokeWidth="2" strokeLinecap="round" aria-hidden="true" {...props}>
    <path d="M3 15c3-6 6-9 9-9s6 3 9 9" stroke="#7ef7da" />
    <path d="M6 18c2-3.5 4-5 6-5s4 1.5 6 5" stroke="#b6a8ff" />
  </svg>
);

export const ChevronLeft = (props: Props) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M15 4 7 12l8 8" />
  </svg>
);

export const ChevronRight = (props: Props) => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="m9 5 7 7-7 7" />
  </svg>
);

export const Quote = (props: Props) => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="#fff" aria-hidden="true" {...props}>
    <path d="M5 17.6c-1.1 0-2-.9-2-2V12c0-3.4 1.6-5.9 4.7-7.3l.9 1.6C6.8 7.3 5.9 8.7 5.8 10.5H8a2 2 0 0 1 2 2v3.1a2 2 0 0 1-2 2zm10.2 0c-1.1 0-2-.9-2-2V12c0-3.4 1.6-5.9 4.7-7.3l.9 1.6c-1.8 1-2.7 2.4-2.8 4.2h2.2a2 2 0 0 1 2 2v3.1a2 2 0 0 1-2 2z" />
  </svg>
);

/* ---------- small icons in the text color (buttons inside the apps) ---------- */

export const ChatIcon = (props: Props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M12 3.4c5.1 0 9.2 3.4 9.2 7.6s-4.1 7.6-9.2 7.6c-1 0-2-.1-2.9-.4l-4.6 2.3c-.4.2-.8-.2-.7-.6l1.1-3.5C3.6 15 2.8 13.1 2.8 11c0-4.2 4.1-7.6 9.2-7.6z" />
  </svg>
);

export const DocIcon = (props: Props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M6.5 2.8h7.6l4.4 4.4v12.6a1.4 1.4 0 0 1-1.4 1.4H6.5a1.4 1.4 0 0 1-1.4-1.4V4.2a1.4 1.4 0 0 1 1.4-1.4z" />
    <path d="M14 2.8v4.5h4.5M8.5 12.5h7M8.5 16h5" strokeLinecap="round" />
  </svg>
);

export const GitHubIcon = (props: Props) => (
  <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
  </svg>
);

export const LinkedInIcon = (props: Props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M5.3 3.6a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3.6 9.2h3.5v11.2H3.6zM9.3 9.2h3.3v1.6c.5-.9 1.7-1.9 3.5-1.9 3.6 0 4.3 2.4 4.3 5.4v6.1h-3.5v-5.4c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9v5.5H9.3z" />
  </svg>
);

/** Abrir afuera (una flecha que sale de un cuadro). */
export const OpenIcon = (props: Props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
  </svg>
);

export const DownloadIcon = (props: Props) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
    <path d="M12 4v11M7 10.5l5 5 5-5M5 19.5h14" />
  </svg>
);

/* ---------- app glyphs (drawn white on the icon's color, 24×24) ---------- */

export const AppGlyphs = {
  projects: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3 2.6 8 12 13l9.4-5z" fill="#fff" />
      <path d="M4.7 11.2 2.6 12.3 12 17.3l9.4-5-2.1-1.1L12 15.1z" fill="#fff" opacity=".78" />
      <path d="M4.7 15.4 2.6 16.5 12 21.5l9.4-5-2.1-1.1L12 19.3z" fill="#fff" opacity=".55" />
    </svg>
  ),
  about: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8.3" r="4.2" fill="#fff" />
      <path d="M3.9 20.4c.8-4.2 4.2-6.5 8.1-6.5s7.3 2.3 8.1 6.5c.1.5-.3 1-.8 1H4.7c-.5 0-.9-.5-.8-1z" fill="#fff" />
    </svg>
  ),
  experience: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 4.2h6a1.6 1.6 0 0 1 1.6 1.6v1.6h3.3a1.7 1.7 0 0 1 1.7 1.7v9.3a1.7 1.7 0 0 1-1.7 1.7H4.1a1.7 1.7 0 0 1-1.7-1.7V9.1a1.7 1.7 0 0 1 1.7-1.7h3.3V5.8A1.6 1.6 0 0 1 9 4.2zm.4 3.2h5.2V6.1H9.4z" fill="#fff" />
      <path d="M2.4 12.6h19.2" stroke="rgba(120,60,0,.35)" strokeWidth="1.3" />
    </svg>
  ),
  stack: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8.5 7 3.5 12l5 5M15.5 7l5 5-5 5M13.4 4.6l-2.8 14.8" fill="none" stroke="#7ef7da" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ),
  references: <Quote />,
  books: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.8 5.4c3-.9 6.1-.6 8.4 1.1v13.2c-2.3-1.6-5.4-1.9-8.4-1.1z" fill="#fff" />
      <path d="M21.2 5.4c-3-.9-6.1-.6-8.4 1.1v13.2c2.3-1.6 5.4-1.9 8.4-1.1z" fill="#fff" opacity=".82" />
    </svg>
  ),
  github: (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path fill="#fff" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
    </svg>
  ),
  linkedin: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#fff" d="M5.3 3.6a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM3.6 9.2h3.5v11.2H3.6zM9.3 9.2h3.3v1.6c.5-.9 1.7-1.9 3.5-1.9 3.6 0 4.3 2.4 4.3 5.4v6.1h-3.5v-5.4c0-1.3 0-3-1.8-3s-2.1 1.4-2.1 2.9v5.5H9.3z" />
    </svg>
  ),
  messages: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3.4c5.1 0 9.2 3.4 9.2 7.6s-4.1 7.6-9.2 7.6c-1 0-2-.1-2.9-.4l-4.6 2.3c-.4.2-.8-.2-.7-.6l1.1-3.5C3.6 15 2.8 13.1 2.8 11c0-4.2 4.1-7.6 9.2-7.6z" fill="#fff" />
    </svg>
  ),
  cv: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6.4 2.3h7.9l4.9 4.9v12.4a2.1 2.1 0 0 1-2.1 2.1H6.4a2.1 2.1 0 0 1-2.1-2.1V4.4a2.1 2.1 0 0 1 2.1-2.1z" fill="#ff5a48" />
      <path d="M14.3 2.3v3.8c0 .6.5 1.1 1.1 1.1h3.8z" fill="#ffc1b8" />
      <text x="11.7" y="17.4" textAnchor="middle" fontSize="6.6" fontWeight="800" fill="#fff" style={{ fontFamily: 'inherit' }}>CV</text>
    </svg>
  ),
  music: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19.2 3.5v11.4a3.1 3.1 0 1 1-2-2.9V7.9L9 9.7v7.3a3.1 3.1 0 1 1-2-2.9V6.3c0-.5.3-.9.8-1l10.2-2.3c.6-.1 1.2.3 1.2.9z" fill="#fff" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#fff" strokeWidth="1.9">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3.1" />
    </svg>
  ),
};
