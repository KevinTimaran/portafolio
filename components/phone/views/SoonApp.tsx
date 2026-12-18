'use client';

import { useLanguage } from '@/lib/i18n';
import { APPS, type AppId } from '../apps';
import type { AppActions } from '../AppView';
import { AppGlyphs, Page } from '../glyphs';
import { iconColors } from '../screens';
import styles from '../phone.module.css';

/** Mientras una app se termina: su ícono, una nota y el atajo a la misma sección de la versión clásica. */
export default function SoonApp({ id, actions }: { id: AppId; actions: AppActions }) {
  const { ui } = useLanguage();
  const section = APPS[id].section;
  return (
    <>
      <h1 className={styles.large}>{ui.phone.apps[id]}</h1>
      <div className={styles.soonCard}>
        <span className={styles.icon} style={iconColors(id)}>
          {AppGlyphs[id]}
        </span>
        <p className={styles.soonText}>{ui.phone.soon}</p>
        {section && (
          <button type="button" className={styles.cta} onClick={() => actions.classic(section)}>
            <Page />
            {ui.phone.openClassic}
          </button>
        )}
      </div>
    </>
  );
}
