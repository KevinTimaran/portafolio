'use client';

import Image from 'next/image';
import type { CSSProperties } from 'react';
import { profile, socialLinks } from '@/data/profile';
import { useLanguage } from '@/lib/i18n';
import type { AppActions } from '../AppView';
import { ChatIcon, DocIcon, GitHubIcon, LinkedInIcon } from '../glyphs';
import styles from '../phone.module.css';

/** Sobre mí, como una tarjeta de contacto: foto, quién eres, atajos y tus datos. */
export default function AboutApp({ actions }: { actions: AppActions }) {
  const { t, ui } = useLanguage();
  const github = socialLinks.find(link => link.label === 'GitHub')?.url;
  const linkedin = socialLinks.find(link => link.label === 'LinkedIn')?.url;
  const location = profile.facts[0] ? t(profile.facts[0].value) : '';

  return (
    <>
      <div className={styles.contactHead}>
        <span className={styles.bigAvatar}>
          {profile.portrait && <Image src={profile.portrait} alt={profile.fullName} fill sizes="112px" style={{ objectFit: 'cover', objectPosition: '50% 22%' }} />}
        </span>
        <h1 className={styles.contactName}>{profile.fullName}</h1>
        <p className={styles.contactRole}>{t(profile.role)}</p>
        <span className={styles.statusChip}>
          <i className={styles.dot} />
          {ui.phone.available}
          {location && ` · ${location}`}
        </span>
      </div>

      <div className={styles.quick}>
        <button type="button" className={styles.quickBtn} onClick={() => actions.openApp('messages')}>
          <ChatIcon />
          {ui.phone.about.actions.message}
        </button>
        <button type="button" className={styles.quickBtn} onClick={() => actions.openApp('cv')}>
          <DocIcon />
          {ui.phone.about.actions.cv}
        </button>
        {github && (
          <a className={styles.quickBtn} href={github} target="_blank" rel="noopener noreferrer" aria-label={`GitHub (${ui.phone.newTab})`}>
            <GitHubIcon />
            {ui.phone.about.actions.github}
          </a>
        )}
        {linkedin && (
          <a className={styles.quickBtn} href={linkedin} target="_blank" rel="noopener noreferrer" aria-label={`LinkedIn (${ui.phone.newTab})`}>
            <LinkedInIcon />
            {ui.phone.about.actions.linkedin}
          </a>
        )}
      </div>

      <blockquote className={styles.quote}>«{t(profile.tagline)}»</blockquote>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{ui.phone.about.about}</h2>
        <div className={styles.card}>
          {profile.about.map(paragraph => (
            <p key={t(paragraph).slice(0, 24)} className={styles.para}>
              {t(paragraph)}
            </p>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{ui.phone.about.facts}</h2>
        <div className={styles.card}>
          {profile.facts.map(fact => (
            <div key={t(fact.label)} className={styles.fact}>
              <span className={styles.factLabel}>{t(fact.label)}</span>
              <span className={styles.factValue}>{t(fact.value)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{ui.phone.about.focus}</h2>
        <div className={styles.tags}>
          {profile.focus.map(item => (
            <span key={t(item)} className={styles.tag}>
              <i style={{ '--dot': '#3be3b0' } as CSSProperties} />
              {t(item)}
            </span>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{ui.about.beyondCode}</h2>
        <div className={styles.card}>
          <p className={styles.para}>{t(profile.beyondCode)}</p>
        </div>
        <div className={styles.tags} style={{ marginTop: 12 }}>
          {profile.hobbies.map(hobby => (
            <span key={t(hobby)} className={styles.tag}>
              <i style={{ '--dot': '#ff9f5a' } as CSSProperties} />
              {t(hobby)}
            </span>
          ))}
        </div>
      </section>
    </>
  );
}
