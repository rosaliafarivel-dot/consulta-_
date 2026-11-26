import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { environment } from '../../../../../environments/environment';
import {
  CanalNotificacion,
  ConsultaDetalleMora,
  FiltrosDetalleMora,
  NotificacionMoraRegistro,
  ResultadoBarridoAutomatico,
  ResultadoNotificacionManual,
  VistaPreviaNotificacion
} from './detalle-mora.model';

@Injectable({ providedIn: 'root' })
export class DetalleMoraService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/cotizaciones/reportes/detalle-mora`;

  listar(filtros: FiltrosDetalleMora = {}) {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([clave, valor]) => { if (valor) params = params.set(clave, String(valor)); });
    return this.http.get<{ data: ConsultaDetalleMora }>(this.base, { params }).pipe(timeout(30000), map(r => r.data));
  }

  ejecutarAutomaticas(soloSimulacion = false) {
    return this.http
      .post<{ data: ResultadoBarridoAutomatico }>(`${this.base}/notificar-automatico`, { soloSimulacion })
      .pipe(timeout(60000), map(r => r.data));
  }

  vistaPrevia(empresaId: number) {
    return this.http
      .get<{ data: VistaPreviaNotificacion }>(`${this.base}/${empresaId}/vista-previa`)
      .pipe(timeout(20000), map(r => r.data));
  }

  notificarEmpresa(empresaId: number, canales: CanalNotificacion[], forzarReenvio = false) {
    return this.http
      .post<{ data: ResultadoNotificacionManual }>(`${this.base}/${empresaId}/notificar`, { canales, forzarReenvio })
      .pipe(timeout(30000), map(r => r.data));
  }

  historialNotificaciones(empresaId: number) {
    return this.http
      .get<{ data: NotificacionMoraRegistro[] }>(`${this.base}/${empresaId}/notificaciones`)
      .pipe(timeout(20000), map(r => r.data));
  }
}
