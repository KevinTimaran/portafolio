'use client';

import { useState } from 'react';
import { academic, work } from '@/data/experience';
import { useLanguage } from '@/lib/i18n';
import { cx } from '../screens';
import styles from '../phone.module.css';

/** La trayectoria como una línea de tiempo, laboral o académica. */
export default function ExperienceApp() {
  const { t, ui } = useLanguage();
  const [tab, setTab] = useState<'work' | 'academic'>(work.length ? 'work' : 'academic');
  const items = tab === 'work' ? work : academic;

  return (
    <>
      <h1 className={styles.large}>{ui.phone.apps.experience}</h1>
      <p className={styles.subtitle}>
        {ui.experience.title.before} {ui.experience.title.em}
      </p>
      <div className={styles.segmented} role="group" aria-label={ui.phone.apps.experience}>
        <span className={cx(styles.segThumb, tab === 'academic' && styles.segThumbRight)} aria-hidden="true" />
        <button type="button" aria-pressed={tab === 'work'} onClick={() => setTab('work')}>
          {ui.experience.work}
        </button>
        <button type="button" aria-pressed={tab === 'academic'} onClick={() => setTab('academic')}>
          {ui.experience.academic}
        </button>
      </div>
      <ol className={styles.timeline}>
        {items.map(item => (
          <li key={t(item.title)} className={styles.tlItem}>
            <span className={styles.tlDot} aria-hidden="true" />
            <p className={styles.tlPeriod}>{ui.phone.experience.since(t(item.start), t(item.end))}</p>
            <h2 className={styles.tlTitle}>{t(item.title)}</h2>
            <p className={styles.tlPlace}>{t(item.place)}</p>
            <p className={styles.tlText}>{t(item.description)}</p>
          </li>
        ))}
      </ol>
    </>
  );
}
