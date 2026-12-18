'use client';

import Image from 'next/image';
import { useMemo, useState, type CSSProperties } from 'react';
import { projects } from '@/data/projects';
import { useLanguage } from '@/lib/i18n';
import type { Project } from '@/types/portfolio';
import type { AppActions } from '../AppView';
import { OpenIcon } from '../glyphs';
import { cx } from '../screens';
import styles from '../phone.module.css';

type Filter = 'all' | 'web' | 'mobile' | 'ai' | 'backend';
const FILTERS: Filter[] = ['all', 'web', 'mobile', 'ai', 'backend'];
const AI_TAGS = /gemini|openai|tripo/i;
const BACKEND_TAGS = /spring|fastapi|postgres|neo4j|supabase|firebase|mongo/i;

/** A qué filtros pertenece un proyecto, por su categoría (en español) y sus tecnologías. */
function kinds(project: Project): Set<Filter> {
  const category = typeof project.category === 'string' ? project.category : project.category.es;
  const tags = project.tags.join(' ');
  const set = new Set<Filter>(['all']);
  if (/web/i.test(category)) set.add('web');
  if (/móvil|wearable/i.test(category)) set.add('mobile');
  if (/\bIA\b/.test(category) || AI_TAGS.test(tags)) set.add('ai');
  if (/backend/i.test(category) || BACKEND_TAGS.test(tags)) set.add('backend');
  return set;
}

const PALETTE: [string, string][] = [
  ['#2b6cff', '#173c8f'], ['#7c95ff', '#6a3dff'], ['#ff9f5a', '#c9461a'],
  ['#4ce3b8', '#127a68'], ['#ff86b0', '#d6346c'], ['#8a94a6', '#3b4150'],
];
/** Colores de la miniatura de un proyecto sin captura. */
const colors = (index: number) => ({ '--c1': PALETTE[index % PALETTE.length][0], '--c2': PALETTE[index % PALETTE.length][1] }) as CSSProperties;
const initials = (title: string) => title.split(/[\s·]+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase();

/** La captura del proyecto, o sus iniciales sobre un color si todavía no tiene. */
function Thumb({ project, index, hero }: { project: Project; index: number; hero?: boolean }) {
  const { t, ui } = useLanguage();
  const title = t(project.title);
  return (
    <span className={hero ? styles.hero : styles.thumb} style={colors(index)}>
      {project.image ? (
        <Image src={project.image} alt={hero ? ui.projects.screenshot(title) : ''} fill sizes={hero ? '(max-width: 600px) 100vw, 393px' : '60px'} style={{ objectFit: 'cover' }} />
      ) : (
        <span aria-hidden="true">{initials(title)}</span>
      )}
    </span>
  );
}

/** El catálogo, como una tienda de apps: filtros, un proyecto destacado y la lista. */
export default function ProjectsApp({ actions }: { actions: AppActions }) {
  const { t, ui } = useLanguage();
  const [filter, setFilter] = useState<Filter>('all');
  const list = useMemo(() => projects.map((project, index) => ({ project, index })).filter(({ project }) => kinds(project).has(filter)), [filter]);
  const featured = list.find(({ project }) => project.image) ?? null;
  const rest = list.filter(item => item !== featured);

  return (
    <>
      <h1 className={styles.large}>{ui.phone.apps.projects}</h1>
      <p className={styles.subtitle}>
        {ui.projects.title.before} {ui.projects.title.em}
      </p>
      <div className={styles.filters} role="group" aria-label={ui.phone.apps.projects}>
        {FILTERS.map(id => (
          <button key={id} type="button" aria-pressed={filter === id} className={cx(styles.filter, filter === id && styles.filterOn)} onClick={() => setFilter(id)}>
            {ui.phone.projects.filters[id]}
          </button>
        ))}
      </div>

      {featured && (
        <button type="button" className={styles.featured} onClick={() => actions.openDetail(String(featured.index))}>
          <Image src={featured.project.image} alt="" fill sizes="(max-width: 600px) 92vw, 360px" style={{ objectFit: 'cover' }} />
          <span className={styles.featuredText}>
            <span>
              <span className={styles.eyebrow}>
                {ui.phone.projects.featured} · {featured.project.year}
              </span>
              <span className={styles.featuredTitle}>{t(featured.project.title)}</span>
              <span className={styles.featuredCat}>{t(featured.project.category)}</span>
            </span>
            <span className={cx(styles.pill, styles.pillGlass)}>{ui.phone.projects.see}</span>
          </span>
        </button>
      )}

      <div className={styles.projectList}>
        {rest.map(({ project, index }) => (
          <button key={index} type="button" className={styles.projectRow} onClick={() => actions.openDetail(String(index))}>
            <Thumb project={project} index={index} />
            <span>
              <span className={styles.rowTitle}>{t(project.title)}</span>
              <span className={styles.rowSub}>
                {t(project.category)} · {project.year}
              </span>
              <span className={styles.rowTags}>{project.tags.slice(0, 3).join(' · ')}</span>
            </span>
            <span className={styles.pill}>{ui.phone.projects.see}</span>
          </button>
        ))}
      </div>
      {list.length === 0 && <p className={styles.empty}>{ui.phone.projects.empty}</p>}
    </>
  );
}

/** El título de un proyecto (para la barra de la ficha). */
export const projectTitle = (id: string) => projects[Number(id)]?.title ?? '';

/** La ficha de un proyecto: captura, qué es, enlaces y tecnologías. */
export function ProjectDetail({ id }: { id: string }) {
  const { t, ui } = useLanguage();
  const index = Number(id);
  const project = projects[index];
  if (!project) return null;
  const demoLabel = project.demoLabel ? t(project.demoLabel) : ui.projects.demo;

  return (
    <>
      <Thumb project={project} index={index} hero />
      <div className={styles.detailHead}>
        <h1 className={styles.detailTitle}>{t(project.title)}</h1>
        <p className={styles.detailMeta}>
          {t(project.category)} · {project.year}
        </p>
        <div className={styles.buttons}>
          {project.demo ? (
            <a className={cx(styles.btn, styles.btnPrimary)} href={project.demo} target="_blank" rel="noopener noreferrer" aria-label={`${demoLabel} (${ui.phone.newTab})`}>
              {demoLabel}
              <OpenIcon />
            </a>
          ) : (
            <span className={cx(styles.btn, styles.btnGlass, styles.btnOff)}>
              {ui.projects.demo} · {ui.projects.pending}
            </span>
          )}
          {project.github ? (
            <a className={cx(styles.btn, styles.btnGlass)} href={project.github} target="_blank" rel="noopener noreferrer" aria-label={`GitHub (${ui.phone.newTab})`}>
              GitHub
              <OpenIcon />
            </a>
          ) : (
            <span className={cx(styles.btn, styles.btnGlass, styles.btnOff)}>GitHub · {ui.projects.pending}</span>
          )}
        </div>
      </div>
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{ui.phone.projects.about}</h2>
        <p className={styles.para}>{t(project.description)}</p>
      </section>
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{ui.phone.projects.tech}</h2>
        <div className={styles.tags}>
          {project.tags.map(tag => (
            <span key={tag} className={styles.tag}>
              <i />
              {tag}
            </span>
          ))}
        </div>
      </section>
    </>
  );
}
