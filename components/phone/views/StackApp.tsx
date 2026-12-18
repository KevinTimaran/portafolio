'use client';

import type { CSSProperties } from 'react';
import { profile } from '@/data/profile';
import { useLanguage } from '@/lib/i18n';
import styles from '../phone.module.css';

const DOTS = ['#8b7bff', '#3be3b0', '#ff9f5a', '#4f8dff', '#ff86b0', '#a3a8b0'];

/** Las tecnologías por área, sin porcentajes. */
export default function StackApp() {
  const { t, ui } = useLanguage();
  const total = profile.stack.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <>
      <h1 className={styles.large}>{ui.phone.apps.stack}</h1>
      <p className={styles.subtitle}>{ui.stack.description}</p>
      {profile.stack.map((group, index) => (
        <section key={t(group.group)} className={styles.stackGroup}>
          <h2 className={styles.sectionTitle}>{t(group.group)}</h2>
          <div className={styles.tags}>
            {group.items.map(item => (
              <span key={t(item)} className={styles.tag}>
                <i style={{ '--dot': DOTS[index % DOTS.length] } as CSSProperties} />
                {t(item)}
              </span>
            ))}
          </div>
        </section>
      ))}
      <p className={styles.countNote}>{ui.phone.stack.count(total)}</p>
    </>
  );
}
