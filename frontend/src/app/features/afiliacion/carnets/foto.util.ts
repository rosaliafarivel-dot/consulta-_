/**
 * Preparación de la foto del carnet en el navegador, antes de subirla.
 *
 * Se recorta al mismo aspecto que el marco del carnet y se reduce: así no viajan
 * fotos de varios MB desde un celular y el servidor guarda decenas de KB.
 */

export interface Rectangulo {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface EncuadreFoto {
  zoom: number;
  horizontal: number;
  vertical: number;
}

export const ENCUADRE_INICIAL: Readonly<EncuadreFoto> = { zoom: 1, horizontal: 0, vertical: 0 };

/** Fotos de origen más grandes que esto ni se intentan decodificar (evita colgar el navegador). */
export const MAX_BYTES_ORIGEN = 25 * 1024 * 1024;
export const TIPOS_ACEPTADOS = ['image/jpeg', 'image/png', 'image/webp'];

/** Encuadra con la proporción del carnet y mantiene el recorte dentro de la foto. */
export function rectanguloEncuadre(
  anchoOrigen: number,
  altoOrigen: number,
  aspecto: number,
  encuadre: EncuadreFoto
): Rectangulo {
  if (!(anchoOrigen > 0) || !(altoOrigen > 0) || !(aspecto > 0)) {
    throw new Error('Dimensiones de imagen inválidas');
  }
  const zoom = Math.max(1, encuadre.zoom);
  const sw = Math.min(anchoOrigen, altoOrigen * aspecto) / zoom;
  const sh = Math.min(altoOrigen, anchoOrigen / aspecto) / zoom;
  const proporcion = (valor: number): number => (Math.max(-1, Math.min(1, valor)) + 1) / 2;
  return {
    sx: (anchoOrigen - sw) * proporcion(encuadre.horizontal),
    sy: (altoOrigen - sh) * proporcion(encuadre.vertical),
    sw,
    sh,
  };
}

/** Motivo por el que un archivo no se puede usar como foto, o null si está bien. */
export function validarArchivoFoto(archivo: { type: string; size: number }): string | null {
  if (!TIPOS_ACEPTADOS.includes(archivo.type)) return 'La foto debe ser JPEG, PNG o WebP';
  if (archivo.size > MAX_BYTES_ORIGEN) return 'La foto pesa demasiado (máximo 25 MB)';
  if (archivo.size === 0) return 'El archivo está vacío';
  return null;
}

/** Dibuja en el mismo lienzo que se exporta al guardar. */
export function dibujarEncuadre(
  lienzo: HTMLCanvasElement,
  imagen: HTMLCanvasElement | ImageBitmap,
  encuadre: EncuadreFoto
): void {
  const { width: ancho, height: alto } = lienzo;
  const { sx, sy, sw, sh } = rectanguloEncuadre(imagen.width, imagen.height, ancho / alto, encuadre);
  const contexto = lienzo.getContext('2d');
  if (!contexto) throw new Error('El navegador no permite procesar imágenes');
  // Fondo blanco para las fotos PNG o WebP con transparencia.
  contexto.fillStyle = '#fff';
  contexto.fillRect(0, 0, ancho, alto);
  contexto.imageSmoothingQuality = 'high';
  contexto.drawImage(imagen, sx, sy, sw, sh, 0, 0, ancho, alto);
}

export function lienzoAJpeg(lienzo: HTMLCanvasElement, calidad: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    lienzo.toBlob(blob => (blob ? resolve(blob) : reject(new Error('No se pudo generar la foto'))), 'image/jpeg', calidad);
  });
}

/** Blob → data URL, que es lo que acepta el generador de PDF. */
export function blobADataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result));
    lector.onerror = () => reject(lector.error ?? new Error('No se pudo leer la foto'));
    lector.readAsDataURL(blob);
  });
}
