'use client';

import Image from 'next/image';
import { useEffect, useState, type CSSProperties } from 'react';
import { getAmbience } from '@/lib/scene/ambience';
import { languages, useLanguage } from '@/lib/i18n';
import { profile } from '@/data/profile';
import type { AppActions } from '../AppView';
import { ChevronRight, Flame, Page } from '../glyphs';
import { cx } from '../screens';
import styles from '../phone.module.css';

const SOUND_EVENT = 'codex-sound-change';
const tint = (c1: string, c2: string) => ({ '--c1': c1, '--c2': c2 }) as CSSProperties;

/** Ajustes: idioma, sonido, salir del móvil (a la fogata o a la versión clásica) y qué es KB OS. */
export default function SettingsApp({ actions }: { actions: AppActions }) {
  const { lang, setLang, t, ui } = useLanguage();
  const [sound, setSound] = useState(false);

  useEffect(() => {
    setSound(getAmbience().isEnabled());
    const sync = (event: Event) => setSound((event as CustomEvent<boolean>).detail);
    window.addEventListener(SOUND_EVENT, sync);
    return () => window.removeEventListener(SOUND_EVENT, sync);
  }, []);

  async function toggleSound() {
    const next = await getAmbience().toggle();
    window.dispatchEvent(new CustomEvent(SOUND_EVENT, { detail: next }));
  }

  return (
    <>
      <h1 className={styles.large}>{ui.phone.apps.settings}</h1>
      <button type="button" className={styles.me} onClick={() => actions.openApp('about')}>
        <span className={styles.meAvatar}>
          {profile.portrait && <Image src={profile.portrait} alt="" fill sizes="60px" style={{ objectFit: 'cover', objectPosition: '50% 22%' }} />}
        </span>
        <span style={{ flex: 1 }}>
          <span className={styles.meName}>{profile.fullName}</span>
          <span className={styles.meSub}>{t(profile.role)}</span>
        </span>
        <ChevronRight />
      </button>

      <div className={styles.group}>
        <div className={styles.groupTitle}>{ui.phone.settings.general}</div>
        <div className={styles.list}>
          <div className={styles.row}>
            <span className={styles.rowIcon} style={tint('#4f8dff', '#1f57d6')}>
              <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" aria-hidden="true">
                <circle cx="12" cy="12" r="8.5" />
                <path d="M3.5 12h17M12 3.5c2.4 2.4 3.4 5.3 3.4 8.5s-1 6.1-3.4 8.5c-2.4-2.4-3.4-5.3-3.4-8.5s1-6.1 3.4-8.5z" />
              </svg>
            </span>
            <span className={styles.rowLabel}>{ui.phone.settings.language}</span>
            <span className={styles.seg} role="group" aria-label={ui.languageToggle.label}>
              {languages.map(code => (
                <button key={code} type="button" lang={code} aria-pressed={lang === code} aria-label={ui.languageToggle[code]} onClick={() => setLang(code)}>
                  {code.toUpperCase()}
                </button>
              ))}
            </span>
          </div>
          <div className={styles.row}>
            <span className={styles.rowIcon} style={tint('#ff6a7d', '#e5193f')}>
              <svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true">
                <path d="M4 9h3.6L12.5 5v14l-4.9-4H4z" />
                <path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
            <span className={styles.rowLabel}>{ui.phone.settings.sound}</span>
            <button type="button" role="switch" aria-checked={sound} aria-label={ui.phone.settings.sound} className={cx(styles.switch, sound && styles.switchOn)} onClick={toggleSound} />
          </div>
        </div>
      </div>

      <div className={styles.group}>
        <div className={styles.groupTitle}>{ui.phone.settings.leave}</div>
        <div className={styles.list}>
          <button type="button" className={styles.row} onClick={actions.exit}>
            <span className={styles.rowIcon} style={tint('#3a2a20', '#1a120d')}>
              <Flame />
            </span>
            <span className={styles.rowLabel}>{ui.phone.backToFire}</span>
            <span className={styles.rowValue}>
              <ChevronRight />
            </span>
          </button>
          <button type="button" className={styles.row} onClick={() => actions.classic()}>
            <span className={styles.rowIcon} style={tint('#8b7bff', '#5b4ce0')}>
              <Page />
            </span>
            <span className={styles.rowLabel}>{ui.phone.classic}</span>
            <span className={styles.rowValue}>
              <ChevronRight />
            </span>
          </button>
        </div>
      </div>

      <div className={styles.group}>
        <div className={styles.groupTitle}>{ui.phone.settings.about}</div>
        <p className={styles.aboutText}>{ui.phone.settings.aboutText}</p>
      </div>
      <p className={styles.version}>KB OS 1.0</p>
    </>
  );
}
