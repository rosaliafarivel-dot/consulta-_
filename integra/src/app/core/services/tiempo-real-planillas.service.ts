import { Injectable, NgZone, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StorageService } from './storage.service';

export interface ActualizacionPlanillas { conectado: boolean; cambio: boolean; }

@Injectable({ providedIn: 'root' })
export class TiempoRealPlanillasService {
  private readonly zona = inject(NgZone);
  private readonly storage = inject(StorageService);

  observar(portal = false): Observable<ActualizacionPlanillas> {
    return new Observable(sub => this.zona.runOutsideAngular(() => {
      const controller = new AbortController();
      let activo = true, conectado = false, reintento: ReturnType<typeof setTimeout> | undefined;
      const emitir = (cambio: boolean) => this.zona.run(() => sub.next({ conectado, cambio }));
      // La consulta de respaldo siempre recupera estado confirmado, nunca reproduce escrituras.
      const respaldo = setInterval(() => emitir(true), 20000);
      const conectar = async () => {
        try {
          const sesion = portal ? JSON.parse(sessionStorage.getItem('integra_portal_empleador') || 'null') as { token?: string } | null
            : this.storage.obtenerSesion<{ token?: string }>();
          if (!sesion?.token) { conectado = false; emitir(false); return; }
          const url = `${environment.apiUrl}/${portal ? 'portal-empleador' : 'cotizaciones/gestion-planillas'}/eventos`;
          const r = await fetch(url, { headers: { Authorization: `Bearer ${sesion.token}`, Accept: 'text/event-stream' }, signal: controller.signal, cache: 'no-store' });
          if (!r.ok || !r.body) throw new Error('Canal no disponible');
          conectado = true; emitir(false);
          const lector = r.body.getReader(), decoder = new TextDecoder();
          let pendiente = '';
          while (activo) {
            const parte = await lector.read(); if (parte.done) break;
            pendiente += decoder.decode(parte.value, { stream: true });
            let corte: number;
            while ((corte = pendiente.indexOf('\n\n')) >= 0) {
              const evento = pendiente.slice(0, corte); pendiente = pendiente.slice(corte + 2);
              if (evento.startsWith('event: cambio\n')) emitir(true);
            }
          }
        } catch { /* La pantalla conserva datos confirmados y muestra recuperación. */ }
        if (activo) { conectado = false; emitir(false); reintento = setTimeout(conectar, 3000); }
      };
      emitir(false); void conectar();
      return () => { activo = false; controller.abort(); clearInterval(respaldo); clearTimeout(reintento); };
    }));
  }
}
