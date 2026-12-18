import { socialLinks } from '@/data/profile';
import { projects } from '@/data/projects';
import { testimonials } from '@/data/testimonials';

export type AppId =
  | 'projects' | 'about' | 'experience' | 'stack' | 'references' | 'books'
  | 'github' | 'linkedin' | 'messages' | 'cv' | 'music' | 'settings';

export interface AppDef {
  id: AppId;
  /** Fondo del ícono, de arriba abajo. */
  colors: [string, string];
  /** Se abre fuera del móvil, en una pestaña nueva (un perfil, el CV). */
  href?: string;
  /** Sección de la versión clásica con el mismo contenido, mientras la app se termina. */
  section?: string;
  /** Número rojo sobre el ícono. */
  badge?: number;
}

const social = (label: string) => socialLinks.find(item => item.label === label)?.url || undefined;

export const APPS: Record<AppId, AppDef> = {
  projects: { id: 'projects', colors: ['#7c95ff', '#6a3dff'], section: 'proyectos', badge: projects.length },
  about: { id: 'about', colors: ['#4ce3b8', '#127a68'], section: 'sobre-mi' },
  experience: { id: 'experience', colors: ['#ffc061', '#ef7420'], section: 'experiencia' },
  stack: { id: 'stack', colors: ['#323846', '#0f1117'], section: 'stack' },
  references: { id: 'references', colors: ['#ff86b0', '#d6346c'], section: 'testimonios', badge: testimonials.length },
  books: { id: 'books', colors: ['#ffae5c', '#c9461a'], section: 'sobre-mi' },
  github: { id: 'github', colors: ['#2b313b', '#0b0d12'], href: social('GitHub') },
  linkedin: { id: 'linkedin', colors: ['#1e86e8', '#0a4f9e'], href: social('LinkedIn') },
  messages: { id: 'messages', colors: ['#5ff08a', '#1aa54a'], section: 'contacto', badge: 1 },
  cv: { id: 'cv', colors: ['#ffffff', '#e4e5ea'] },
  music: { id: 'music', colors: ['#ff6a7d', '#e5193f'] },
  settings: { id: 'settings', colors: ['#a3a8b0', '#5b6068'] },
};

/** Las apps de la pantalla de inicio y las del dock, en orden. */
export const GRID: AppId[] = ['projects', 'about', 'experience', 'stack', 'references', 'books', 'github', 'linkedin'];
export const DOCK: AppId[] = ['messages', 'cv', 'music', 'settings'];
