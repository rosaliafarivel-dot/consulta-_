import { Injectable, NgZone } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

const MIME_CANDIDATOS = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4'
];

/**
 * Graba audio con MediaRecorder y transcribe con la API Whisper de OpenAI.
 * Se prefiere esto sobre la Web Speech API del navegador (SpeechRecognition)
 * porque esa depende de las claves privadas de Google embebidas en el build
 * de Chrome: falla con error "network" en Brave, Chromium sin firmar, y no
 * existe en Firefox. MediaRecorder + getUserMedia sí son soportados por igual
 * en Chrome, Brave y Firefox.
 */
@Injectable({ providedIn: 'root' })
export class VozService {
  private mediaRecorder: MediaRecorder | null = null;
  private stream: MediaStream | null = null;
  private detenerSolicitado = false;
  escuchando = false;

  constructor(private http: HttpClient, private zone: NgZone) {}

  get disponible(): boolean {
    return !!(navigator.mediaDevices && (window as any).MediaRecorder);
  }

  iniciarEscucha(lang = 'es-ES'): Observable<string> {
    return new Observable(observer => {
      if (!this.disponible) {
        observer.error('Grabación de audio no disponible en este navegador');
        return;
      }

      this.detenerSolicitado = false;

      navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
        this.stream = stream;
        const mimeType = MIME_CANDIDATOS.find(t => MediaRecorder.isTypeSupported?.(t));
        this.mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);

        const partes: BlobPart[] = [];

        this.mediaRecorder.ondataavailable = evento => {
          if (evento.data.size > 0) partes.push(evento.data);
        };

        this.mediaRecorder.onerror = () => {
          // MediaRecorder es una API nativa del WebView: sus callbacks pueden
          // correr fuera de la zona de Angular, dejando la UI sin repintar
          // hasta la próxima interacción. Reingresar explícitamente a la zona.
          this.zone.run(() => {
            this.escuchando = false;
            this.detenerPistas();
            observer.error('Error al grabar audio');
          });
        };

        this.mediaRecorder.onstop = () => {
          this.zone.run(() => {
            this.escuchando = false;
            this.detenerPistas();

            const blob = new Blob(partes, { type: mimeType || 'audio/webm' });
            if (blob.size === 0) {
              observer.error('No se detectó audio');
              return;
            }

            this.transcribir(blob, mimeType, lang).subscribe({
              next: texto => {
                if (texto) {
                  observer.next(texto);
                  observer.complete();
                } else {
                  observer.error('No se detectó audio');
                }
              },
              error: err => observer.error(err?.message || 'Error al transcribir con OpenAI')
            });
          });
        };

        this.escuchando = true;
        this.mediaRecorder.start();

        // El usuario pudo haber pedido detener mientras se esperaba el permiso
        // del micrófono (getUserMedia es async); honrar ese pedido ahora.
        if (this.detenerSolicitado) {
          this.mediaRecorder.stop();
        }
      }).catch(err => {
        this.zone.run(() => observer.error(err?.message || 'No se pudo acceder al micrófono'));
      });

      return () => {
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
          this.mediaRecorder.stop();
        }
        this.detenerPistas();
      };
    });
  }

  detener(): void {
    this.detenerSolicitado = true;
    if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.stop();
    }
  }

  private detenerPistas(): void {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
  }

  private transcribir(blob: Blob, mimeType: string | undefined, lang: string): Observable<string> {
    const extension = mimeType?.includes('ogg') ? 'ogg' : mimeType?.includes('mp4') ? 'mp4' : 'webm';

    const form = new FormData();
    form.append('file', blob, `dictado.${extension}`);
    form.append('language', lang.split('-')[0]);

    return this.http.post<{ data: { text: string } }>(
      `${environment.apiUrl}/ia/voz/transcribir`,
      form
    ).pipe(
      map(({ data }) => (data.text || '').trim()),
      catchError(err => {
        const msg = err?.error?.error?.message || err?.message || 'Error al transcribir el audio';
        return throwError(() => new Error(msg));
      })
    );
  }
}
