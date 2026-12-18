/**
 * La hora y la fecha como las muestra el móvil: horas y minutos en el formato del visitante
 * (12 o 24 h, sin «a. m.»), y la fecha larga en el idioma de la interfaz.
 * La usan la interfaz del móvil y la pantalla del móvil 3D, para que coincidan.
 */
export function phoneClock(lang: 'es' | 'en', date = new Date()) {
  const own = typeof navigator === 'undefined' ? '' : navigator.language || '';
  const locale = own.toLowerCase().startsWith(lang) ? own : lang === 'en' ? 'en-US' : 'es-CO';
  const parts = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? '';
  return {
    time: `${pick('hour')}:${pick('minute')}`,
    date: new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(date),
  };
}
