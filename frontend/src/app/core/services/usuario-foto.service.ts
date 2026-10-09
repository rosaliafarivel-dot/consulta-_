import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, Subject } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

/** Lado, en píxeles, de la foto de perfil que se sube (cuadrada). Sobra para mostrarla nítida. */
const LADO_FOTO = 384;
export const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_ENTRADA_BYTES = 10 * 1024 * 1024;

/**
 * Fotos de perfil de usuarios. La imagen está protegida por JWT, así que no puede ir directo en un
 * `<img src>`: se descarga con el interceptor y se muestra como URL de objeto. Se guarda una por
 * usuario y versión, de modo que cada foto se baja una sola vez por sesión.
 */
@Injectable({ providedIn: 'root' })
export class UsuarioFotoService {
  private readonly cache = new Map<string, Observable<string | null>>();
  private readonly urls = new Map<string, string>();

  /** Avisa cuando la foto de un usuario cambió (el id), para refrescar donde se muestre. */
  readonly cambios$ = new Subject<number>();

  constructor(private http: HttpClient) {}

  /** URL mostrable de la foto, o null si no la tiene o no se pudo bajar. `version` evita la foto vieja. */
  obtenerUrl(usuarioId: number, version: number | null): Observable<string | null> {
    const clave = `${usuarioId}:${version ?? 0}`;
    let pedido = this.cache.get(clave);
    if (!pedido) {
      pedido = this.http.get(`${environment.apiUrl}/usuarios/${usuarioId}/foto`, { responseType: 'blob' }).pipe(
        map(blob => {
          const url = URL.createObjectURL(blob);
          this.urls.set(clave, url);
          return url;
        }),
        catchError(() => of(null)),
        shareReplay(1)
      );
      this.cache.set(clave, pedido);
    }
    return pedido;
  }

  /** Olvida las fotos guardadas de un usuario (al cambiarla o quitarla) y avisa a quien la muestre. */
  invalidar(usuarioId: number): void {
    for (const clave of [...this.cache.keys()]) {
      if (!clave.startsWith(`${usuarioId}:`)) continue;
      this.cache.delete(clave);
      const url = this.urls.get(clave);
      if (url) {
        URL.revokeObjectURL(url);
        this.urls.delete(clave);
      }
    }
    this.cambios$.next(usuarioId);
  }

  /** Mensaje de por qué no sirve el archivo, o null si es una imagen aceptable. */
  validarArchivo(archivo: File): string | null {
    if (!TIPOS_FOTO.includes(archivo.type)) return 'La foto debe ser JPG, PNG o WebP';
    if (archivo.size > MAX_ENTRADA_BYTES) return 'La imagen pesa más de 10 MB';
    return null;
  }

  /**
   * Recorta la imagen al cuadrado central y la reduce a LADO_FOTO px, en JPEG. Así lo que viaja al
   * servidor pesa decenas de KB aunque la foto original sea de varios MB.
   */
  async prepararFoto(archivo: File): Promise<Blob> {
    const bitmap = await createImageBitmap(archivo);
    try {
      const lado = Math.min(bitmap.width, bitmap.height);
      const lienzo = document.createElement('canvas');
      lienzo.width = LADO_FOTO;
      lienzo.height = LADO_FOTO;
      const ctx = lienzo.getContext('2d');
      if (!ctx) throw new Error('El navegador no permite procesar la imagen');
      // Fondo blanco: un PNG con transparencia no debe quedar negro al pasar a JPEG.
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, LADO_FOTO, LADO_FOTO);
      ctx.drawImage(bitmap, (bitmap.width - lado) / 2, (bitmap.height - lado) / 2, lado, lado, 0, 0, LADO_FOTO, LADO_FOTO);
      return await new Promise<Blob>((resolver, rechazar) =>
        lienzo.toBlob(b => (b ? resolver(b) : rechazar(new Error('No se pudo procesar la imagen'))), 'image/jpeg', 0.85)
      );
    } finally {
      bitmap.close();
    }
  }
}
