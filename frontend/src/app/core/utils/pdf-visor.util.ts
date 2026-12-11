import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

export interface VisorPdfDocumento {
  url: string;
  segura: SafeResourceUrl;
  titulo: string;
  nombreArchivo: string;
}

/** Construye un visor PDF seguro desde un Blob para embeber en <iframe> y descargar. */
export function crearVisorPdf(
  sanitizer: DomSanitizer,
  blob: Blob,
  titulo: string,
  nombreArchivo: string
): VisorPdfDocumento {
  const url = window.URL.createObjectURL(blob);
  return {
    url,
    segura: sanitizer.bypassSecurityTrustResourceUrl(url),
    titulo,
    nombreArchivo,
  };
}

/** Libera el ObjectURL del visor PDF cuando se cierra o destruye el componente. */
export function revocarVisorPdf(visor: VisorPdfDocumento | null): void {
  if (visor?.url) {
    window.URL.revokeObjectURL(visor.url);
  }
}

/** Dispara la descarga directa del PDF mediante un enlace temporal. */
export function descargarVisorPdf(visor: VisorPdfDocumento | null): void {
  if (!visor?.url) return;
  const enlace = document.createElement('a');
  enlace.href = visor.url;
  enlace.download = visor.nombreArchivo || 'documento.pdf';
  enlace.click();
}

/** Abre el PDF en una pestaña nueva bajo acción directa del usuario. */
export function abrirVisorEnPestana(visor: VisorPdfDocumento | null): void {
  if (!visor?.url) return;
  window.open(visor.url, '_blank', 'noopener');
}
