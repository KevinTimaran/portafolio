import { profile } from '@/data/profile';
import type { UiStrings } from '@/data/ui';

export type Delivery =
  | { kind: 'sent'; message: string }
  | { kind: 'mail'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'offline'; message: string };

/**
 * Entrega un mensaje de contacto: con Formspree si hay ID; si no, abre el correo del visitante con el
 * mensaje listo; sin ninguno de los dos, avisa que no está conectado. Lo usan el formulario de la
 * versión clásica y el chat del móvil.
 */
export async function deliverMessage(fields: { name: string; email: string; message: string; topic?: string }, f: UiStrings['form']): Promise<Delivery> {
  const { name, email, message, topic } = fields;
  if (profile.formspreeId) {
    const data = new FormData();
    data.set('nombre', name);
    data.set('email', email);
    data.set('mensaje', message);
    if (topic) data.set('tema', topic);
    try {
      const response = await fetch(`https://formspree.io/f/${profile.formspreeId}`, { method: 'POST', headers: { Accept: 'application/json' }, body: data });
      if (!response.ok) throw new Error(String(response.status));
      return { kind: 'sent', message: f.sent(name) };
    } catch {
      return { kind: 'error', message: f.failed };
    }
  }
  if (profile.email) {
    const subject = encodeURIComponent(f.subject(name));
    const body = encodeURIComponent(`${topic ? `${topic}\n\n` : ''}${message}\n\n— ${name} (${email})`);
    window.location.href = `mailto:${profile.email}?subject=${subject}&body=${body}`;
    return { kind: 'mail', message: f.mailOpened(name) };
  }
  return { kind: 'offline', message: f.notConnected };
}
