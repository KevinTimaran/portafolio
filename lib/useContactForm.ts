'use client';

import { useState, type FormEvent } from 'react';
import { deliverMessage } from '@/lib/contact';
import { useLanguage } from '@/lib/i18n';

export type ContactState = { kind: 'idle' | 'sending' | 'sent' | 'error'; message?: string };

/**
 * Lógica del formulario de contacto de la versión clásica (el chat del móvil usa la misma entrega).
 * Envía con Formspree si hay ID; si no, abre el correo del visitante con el mensaje listo.
 */
export function useContactForm() {
  const [state, setState] = useState<ContactState>({ kind: 'idle' });
  const { ui } = useLanguage();
  const f = ui.form;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('nombre') ?? '').trim();
    const email = String(data.get('email') ?? '').trim();
    const message = String(data.get('mensaje') ?? '').trim();
    if (!name || !email || !message) {
      setState({ kind: 'error', message: f.missing });
      return;
    }
    setState({ kind: 'sending' });
    const result = await deliverMessage({ name, email, message }, f);
    if (result.kind === 'sent' || result.kind === 'mail') {
      form.reset();
      setState({ kind: 'sent', message: result.message });
    } else setState({ kind: 'error', message: result.message });
  }

  return { state, handleSubmit };
}
