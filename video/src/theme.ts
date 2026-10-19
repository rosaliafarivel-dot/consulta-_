export const FPS = 30;
export const ANCHO = 1920;
export const ALTO = 1080;
export const DURACION = 5400; // 180 s

/** 120 BPM → 1 beat = 0.5 s = 15 frames. Todo corte cae en un múltiplo. */
export const BEAT = 15;
export const beats = (n: number) => n * BEAT;

export const COLOR = {
  rojo: '#E21E2A',
  verde: '#0B8242',
  amarillo: '#FFCE00',
  /** Azul de marca real del producto (--brand-primary en variables.scss). */
  marca: '#0B4FC4',
  blanco: '#FFFFFF',
  negro: '#0B0D12',
  grisOscuro: '#1C2029',
  grisTexto: '#5B5B5F',
  lienzo: '#F4F6FB',
} as const;

export type Acento = 'rojo' | 'verde' | 'amarillo';

/** Cada capítulo tiene acento y fondo propios; el amarillo va sobre negro. */
export const PALETA: Record<Acento, { acento: string; fondo: string; texto: string }> = {
  rojo: { acento: COLOR.rojo, fondo: COLOR.lienzo, texto: COLOR.negro },
  verde: { acento: COLOR.verde, fondo: COLOR.lienzo, texto: COLOR.negro },
  amarillo: { acento: COLOR.amarillo, fondo: COLOR.negro, texto: COLOR.blanco },
};

export const FUENTE =
  '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
