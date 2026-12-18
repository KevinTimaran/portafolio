'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { deliverMessage } from '@/lib/contact';
import { useLanguage } from '@/lib/i18n';
import { profile, socialLinks } from '@/data/profile';
import type { AppActions } from '../AppView';
import { OpenIcon } from '../glyphs';
import { cx } from '../screens';
import styles from '../phone.module.css';

type Step = 'intro' | 'name' | 'email' | 'message' | 'sending' | 'done';
interface Bubble { from: 'kevin' | 'me'; text: string; link?: { href: string; label: string } }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * El contacto como un chat con Kevin: saluda, pregunta el nombre, el correo y el mensaje, y lo envía
 * (con Formspree o el correo del visitante, como la versión clásica). Sin conexión, ofrece LinkedIn.
 */
export default function MessagesApp({ actions }: { actions: AppActions }) {
  const { ui } = useLanguage();
  const m = ui.phone.messages;
  const [shownIntro, setShownIntro] = useState(0);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [step, setStep] = useState<Step>('intro');
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const fields = useRef({ topic: '', name: '', email: '' });
  const timers = useRef<number[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const linkedin = socialLinks.find(link => link.label === 'LinkedIn')?.url;

  const later = (ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, still() ? 0 : ms));
  };
  useEffect(() => () => timers.current.forEach(id => window.clearTimeout(id)), []);

  // Kevin saluda: sus mensajes llegan uno tras otro, con el «escribiendo…» entre ellos.
  useEffect(() => {
    if (shownIntro >= m.intro.length) return;
    setTyping(true);
    later(shownIntro === 0 ? 450 : 900, () => {
      setTyping(false);
      setShownIntro(count => count + 1);
    });
    // Un paso por mensaje de saludo.
  }, [shownIntro]);

  // Siempre a la vista el último mensaje.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: still() ? 'auto' : 'smooth' });
  }, [bubbles, typing, shownIntro]);

  /** Kevin responde después de «escribir» un momento. */
  const reply = (bubble: Omit<Bubble, 'from'>, next?: Step) => {
    setTyping(true);
    later(Math.min(1500, 600 + bubble.text.length * 9), () => {
      setTyping(false);
      setBubbles(list => [...list, { from: 'kevin', ...bubble }]);
      if (next) setStep(next);
      if (next && next !== 'done') input.current?.focus({ preventScroll: true });
    });
  };
  const say = (text: string) => setBubbles(list => [...list, { from: 'me', text }]);

  function start(topic: string) {
    fields.current.topic = topic;
    say(topic);
    setStep('sending');
    reply({ text: m.askName }, 'name');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || typing || step === 'sending') return;
    setDraft('');
    if (step === 'intro' || step === 'done') {
      if (step === 'done' && fields.current.name && fields.current.email) {
        fields.current.topic = '';
        await send(text);
        return;
      }
      start(text);
      return;
    }
    say(text);
    if (step === 'name') {
      fields.current.name = text;
      setStep('sending');
      reply({ text: m.askEmail(text) }, 'email');
    } else if (step === 'email') {
      if (!EMAIL.test(text)) {
        reply({ text: m.badEmail });
        return;
      }
      fields.current.email = text;
      setStep('sending');
      reply({ text: m.askMessage }, 'message');
    } else if (step === 'message') await send(text, false);
  }

  /** Entrega el mensaje y Kevin cuenta qué pasó. */
  async function send(text: string, echo = true) {
    if (echo) say(text);
    setStep('sending');
    setTyping(true);
    const result = await deliverMessage({ name: fields.current.name, email: fields.current.email, message: text, topic: fields.current.topic }, ui.form);
    setTyping(false);
    if (result.kind === 'sent' || result.kind === 'mail') reply({ text: result.message }, 'done');
    else if (result.kind === 'offline') reply({ text: m.offline, link: linkedin ? { href: linkedin, label: m.linkedin } : undefined }, 'done');
    else reply({ text: result.message }, 'message');
  }

  const placeholder = step === 'name' ? m.placeholder.name : step === 'email' ? m.placeholder.email : step === 'message' ? m.placeholder.message : m.placeholder.idle;
  const intro = m.intro.slice(0, shownIntro);
  const lastMine = bubbles.map(bubble => bubble.from).lastIndexOf('me');

  return (
    <div className={styles.chat}>
      <div className={styles.chatHead}>
        <span className={styles.chatAvatar}>
          {profile.portrait && <Image src={profile.portrait} alt="" fill sizes="58px" style={{ objectFit: 'cover', objectPosition: '50% 22%' }} />}
        </span>
        <span className={cx(styles.glass, styles.dark, styles.chatName)}>{profile.name.split(' ')[0]}</span>
        <span className={styles.chatStatus}>
          <i className={styles.dot} />
          {m.status}
        </span>
      </div>

      <div ref={scroller} className={styles.chatScroll}>
        <div className={styles.chatLog} role="log" aria-live="polite">
          <p className={styles.chatDay}>{m.today}</p>
          {intro.map((text, index) => (
            <p key={`intro-${index}`} className={cx(styles.bubble, styles.bubbleIn)}>
              {text}
            </p>
          ))}
          {bubbles.map((bubble, index) => (
            <div key={index} className={cx(styles.bubbleRow, bubble.from === 'me' && styles.bubbleRowMe)}>
              <p className={cx(styles.bubble, bubble.from === 'me' ? styles.bubbleOut : styles.bubbleIn)}>
                {bubble.text}
                {bubble.link && (
                  <a className={styles.bubbleLink} href={bubble.link.href} target="_blank" rel="noopener noreferrer" aria-label={`${bubble.link.label} (${ui.phone.newTab})`}>
                    {bubble.link.label}
                    <OpenIcon />
                  </a>
                )}
              </p>
              {index === lastMine && <span className={styles.delivered}>{m.delivered}</span>}
            </div>
          ))}
          {typing && (
            <p className={cx(styles.bubble, styles.bubbleIn, styles.typing)} aria-label={m.typing}>
              <i />
              <i />
              <i />
            </p>
          )}
        </div>
      </div>

      {(step === 'intro' || step === 'done') && shownIntro >= m.intro.length && !typing && (
        <div className={styles.quickReplies}>
          {step === 'intro' ? (
            <>
              <button type="button" className={cx(styles.glass, styles.dark, styles.quickReply)} onClick={() => start(m.quick.hire)}>
                💼 {m.quick.hire}
              </button>
              <button type="button" className={cx(styles.glass, styles.dark, styles.quickReply)} onClick={() => actions.openApp('cv')}>
                📄 {m.quick.cv}
              </button>
              <button type="button" className={cx(styles.glass, styles.dark, styles.quickReply)} onClick={() => start(m.quick.hello)}>
                👋 {m.quick.hello}
              </button>
            </>
          ) : (
            <button
              type="button"
              className={cx(styles.glass, styles.dark, styles.quickReply)}
              onClick={() => {
                setStep(fields.current.email ? 'message' : 'name');
                reply({ text: fields.current.email ? m.askMessage : m.askName });
              }}
            >
              ✍️ {m.again}
            </button>
          )}
        </div>
      )}

      <form className={styles.composer} onSubmit={submit}>
        <span className={cx(styles.glass, styles.dark, styles.field)}>
          <input
            ref={input}
            value={draft}
            onChange={event => setDraft(event.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            type={step === 'email' ? 'email' : 'text'}
            inputMode={step === 'email' ? 'email' : 'text'}
            autoComplete={step === 'name' ? 'name' : step === 'email' ? 'email' : 'off'}
            enterKeyHint="send"
            maxLength={step === 'message' ? 2000 : 120}
            disabled={step === 'sending'}
          />
          <button type="submit" className={styles.send} aria-label={m.send} disabled={!draft.trim() || step === 'sending'}>
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 19V5M6 11l6-6 6 6" />
            </svg>
          </button>
        </span>
      </form>
    </div>
  );
}
