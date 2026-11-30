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

/** Fotos de origen más grandes que esto ni se intentan decodificar (evita colgar el navegador). */
export const MAX_BYTES_ORIGEN = 25 * 1024 * 1024;
export const TIPOS_ACEPTADOS = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Recorte "cover": el mayor rectángulo del aspecto pedido que cabe en la imagen, centrado
 * horizontalmente y algo más arriba que el centro en vertical (en un retrato, la cara está en
 * el tercio superior; centrar del todo suele cortar la frente).
 */
export function rectanguloCover(anchoOrigen: number, altoOrigen: number, aspecto: number): Rectangulo {
  if (!(anchoOrigen > 0) || !(altoOrigen > 0) || !(aspecto > 0)) {
    throw new Error('Dimensiones de imagen inválidas');
  }
  const aspectoOrigen = anchoOrigen / altoOrigen;
  if (aspectoOrigen > aspecto) {
    const sw = Math.round(altoOrigen * aspecto);
    return { sx: Math.round((anchoOrigen - sw) / 2), sy: 0, sw, sh: altoOrigen };
  }
  const sh = Math.round(anchoOrigen / aspecto);
  const sobrante = altoOrigen - sh;
  return { sx: 0, sy: Math.round(sobrante * 0.35), sw: anchoOrigen, sh };
}

/** Motivo por el que un archivo no se puede usar como foto, o null si está bien. */
export function validarArchivoFoto(archivo: { type: string; size: number }): string | null {
  if (!TIPOS_ACEPTADOS.includes(archivo.type)) return 'La foto debe ser JPEG, PNG o WebP';
  if (archivo.size > MAX_BYTES_ORIGEN) return 'La foto pesa demasiado (máximo 25 MB)';
  if (archivo.size === 0) return 'El archivo está vacío';
  return null;
}

/** Recorta y reduce la foto a `ancho × alto` y la devuelve como JPEG. */
export async function recortarFoto(archivo: Blob, ancho: number, alto: number, calidad: number): Promise<Blob> {
  // `from-image` respeta la orientación EXIF: una foto de celular tomada en vertical no sale girada.
  const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  try {
    const { sx, sy, sw, sh } = rectanguloCover(imagen.width, imagen.height, ancho / alto);
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = alto;
    const ctx = lienzo.getContext('2d');
    if (!ctx) throw new Error('El navegador no permite procesar imágenes');
    // Fondo blanco: un PNG con transparencia saldría negro al pasar a JPEG.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, ancho, alto);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imagen, sx, sy, sw, sh, 0, 0, ancho, alto);
    return await new Promise<Blob>((resolve, reject) => {
      lienzo.toBlob(b => (b ? resolve(b) : reject(new Error('No se pudo generar la foto'))), 'image/jpeg', calidad);
    });
  } finally {
    imagen.close();
  }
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
