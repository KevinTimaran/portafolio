'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { testimonials } from '@/data/testimonials';
import { useLanguage } from '@/lib/i18n';
import { avatarColors, initials } from '../overlays';
import { cx } from '../screens';
import styles from '../phone.module.css';

/** Las referencias completas: quién es cada persona y lo que dice. `focus` resalta una al abrir. */
export default function ReferencesApp({ focus }: { focus?: string }) {
  const { t, ui } = useLanguage();
  const cards = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    if (focus === undefined) return;
    cards.current[Number(focus)]?.scrollIntoView({ block: 'center' });
  }, [focus]);

  return (
    <>
      <h1 className={styles.large}>{ui.phone.apps.references}</h1>
      <p className={styles.subtitle}>
        {ui.testimonials.title.before} {ui.testimonials.title.em}
      </p>
      {testimonials.map((person, index) => (
        <article
          key={person.name}
          ref={el => {
            cards.current[index] = el;
          }}
          className={cx(styles.refCard, focus === String(index) && styles.refFocus)}
        >
          <div className={styles.refWho}>
            <span className={styles.ini} style={avatarColors(index)}>
              {person.avatar ? <Image src={person.avatar} alt={ui.testimonials.photo(person.name)} fill sizes="44px" style={{ objectFit: 'cover' }} /> : initials(person.name)}
            </span>
            <span>
              <span className={styles.refName}>{person.name}</span>
              <span className={styles.refRole}>{t(person.role)}</span>
            </span>
          </div>
          <p className={styles.refFull}>«{t(person.text)}»</p>
        </article>
      ))}
    </>
  );
}
