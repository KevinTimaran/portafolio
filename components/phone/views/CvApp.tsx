'use client';

import { profile } from '@/data/profile';
import { useLanguage } from '@/lib/i18n';
import { DownloadIcon, OpenIcon } from '../glyphs';
import { cx } from '../screens';
import styles from '../phone.module.css';

/** El CV: una vista previa del documento, abrir o descargar, y la lista de documentos. */
export default function CvApp() {
  const { t, ui } = useLanguage();
  const main = profile.documents[0];
  const lines = (widths: number[]) => widths.map((width, i) => <span key={i} className={styles.paperLine} style={{ width: `${width}%` }} />);

  return (
    <>
      <h1 className={styles.large}>{ui.phone.apps.cv}</h1>
      {main && (
        <>
          <div className={styles.paperWrap}>
            <a className={styles.paper} href={main.url} target="_blank" rel="noopener noreferrer" aria-label={`${t(main.title)} · ${ui.phone.cv.open} (${ui.phone.newTab})`}>
              <span className={styles.paperName}>{profile.fullName}</span>
              <span className={styles.paperRole}>{t(profile.role)}</span>
              <span className={styles.paperRule} />
              <span className={styles.paperHeading}>{ui.phone.about.about}</span>
              {lines([100, 94, 97, 72])}
              <span className={styles.paperHeading}>{ui.experience.eyebrow}</span>
              {lines([88, 96, 64, 92, 78, 55])}
              <span className={styles.paperHeading}>{ui.stack.eyebrow}</span>
              {lines([84, 70, 46])}
              <span className={styles.paperBadge}>{ui.phone.cv.kind}</span>
            </a>
          </div>
          <div className={styles.buttons}>
            <a className={cx(styles.btn, styles.btnPrimary)} href={main.url} target="_blank" rel="noopener noreferrer" aria-label={`${ui.phone.cv.open} (${ui.phone.newTab})`}>
              <OpenIcon />
              {ui.phone.cv.open}
            </a>
            <a className={cx(styles.btn, styles.btnGlass)} href={main.url} download>
              <DownloadIcon />
              {ui.phone.cv.download}
            </a>
          </div>
        </>
      )}

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{ui.phone.cv.documents}</h2>
        <div className={styles.list}>
          {profile.documents.map(doc => (
            <div key={doc.url} className={styles.docRow}>
              <span className={styles.docIcon} aria-hidden="true">
                {ui.phone.cv.kind}
              </span>
              <span>
                <span className={styles.rowTitle}>{t(doc.title)}</span>
                <span className={styles.rowSub}>{doc.url.split('/').pop()}</span>
              </span>
              <span className={styles.docActions}>
                <a className={styles.iconBtn} href={doc.url} target="_blank" rel="noopener noreferrer" aria-label={`${ui.phone.cv.open}: ${t(doc.title)} (${ui.phone.newTab})`}>
                  <OpenIcon />
                </a>
                <a className={styles.iconBtn} href={doc.url} download aria-label={`${ui.phone.cv.download}: ${t(doc.title)}`}>
                  <DownloadIcon />
                </a>
              </span>
            </div>
          ))}
        </div>
        <p className={styles.note}>{ui.phone.cv.note}</p>
      </section>
    </>
  );
}
