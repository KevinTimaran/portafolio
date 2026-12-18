export type Tier = 'high' | 'medium' | 'low';

const FORCED: Record<string, Tier | 'static'> = {
  alta: 'high', high: 'high',
  media: 'medium', medium: 'medium',
  baja: 'low', low: 'low',
  estatica: 'static', static: 'static',
};

const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render/i;

/**
 * Starting quality for this device, or 'static' when the 3D scene should not run at all (no WebGL 2,
 * or a software renderer that would draw a couple of frames per second and heat up the computer).
 * `?calidad=alta|media|baja|estatica` forces a tier, to test each one.
 */
export function detectTier(narrow: boolean): Tier | 'static' {
  const forced = new URLSearchParams(window.location.search).get('calidad')?.toLowerCase();
  if (forced && forced in FORCED) return FORCED[forced];

  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return 'static';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (SOFTWARE_GPU.test(gpu)) return 'static';

  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory ?? 8;
  if (nav.connection?.saveData) return 'low';
  if (narrow) return cores <= 4 || memory <= 3 ? 'low' : 'medium';
  if (cores <= 2 || memory <= 2) return 'low';
  if (cores <= 4 && memory <= 4) return 'medium';
  return 'high';
}

/** Pixel ratio for a tier: never above 1.5 on a computer or 1 on a phone. */
export function pixelRatioFor(tier: Tier, narrow: boolean) {
  const cap = narrow ? 1 : tier === 'high' ? 1.5 : tier === 'medium' ? 1.25 : 1;
  return Math.min(window.devicePixelRatio || 1, cap);
}
