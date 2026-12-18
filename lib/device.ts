/** Pantalla táctil y pequeña, en vertical o en horizontal: un celular (no una tablet). */
export const PHONE_QUERY = '(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px)';

/**
 * ¿El visitante está en un celular? Ahí el portafolio se abre solo desde el móvil de la escena,
 * a pantalla completa; en tablets y computadores también se abre desde el libro.
 */
export function isPhoneDevice() {
  return typeof window !== 'undefined' && window.matchMedia(PHONE_QUERY).matches;
}
