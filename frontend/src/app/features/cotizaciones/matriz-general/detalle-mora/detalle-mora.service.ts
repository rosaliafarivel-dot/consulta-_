import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { environment } from '../../../../../environments/environment';
import {
  CanalNotificacion,
  ConsultaDetalleMora,
  CorteMora,
  DetalleCorteMora,
  DocumentoCobranza,
  EmpresaArchivoMora,
  EmpresaMora,
  EtapaNotificable,
  FiltrosDetalleMora,
  NotificacionMoraRegistro,
  ResultadoBarridoAutomatico,
  ResultadoNotificacionManual,
  VistaPreviaNotificacion,
  VistaPreviaCongelamiento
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

  vistaPrevia(empresaId: number, etapa?: EtapaNotificable) {
    return this.http
      .get<{ data: VistaPreviaNotificacion }>(`${this.base}/${empresaId}/vista-previa`, { params: etapa ? { etapa } : {} })
      .pipe(timeout(20000), map(r => r.data));
  }

  notificarEmpresa(empresaId: number, canales: CanalNotificacion[], forzarReenvio = false, etapa?: EtapaNotificable) {
    return this.http
      .post<{ data: ResultadoNotificacionManual }>(`${this.base}/${empresaId}/notificar`, { canales, forzarReenvio, etapa })
      .pipe(timeout(60000), map(r => r.data));
  }

  descargarNotaAvisoPdf(empresaId: number, etapa: EtapaNotificable = 'NOTA_DE_AVISO') {
    return this.http
      .get(`${this.base}/${empresaId}/nota-aviso-pdf`, { params: { etapa }, responseType: 'blob' })
      .pipe(timeout(60000));
  }

  historialNotificaciones(empresaId: number) {
    return this.http
      .get<{ data: NotificacionMoraRegistro[] }>(`${this.base}/${empresaId}/notificaciones`)
      .pipe(timeout(20000), map(r => r.data));
  }

  empresa(id: number) {
    return this.http.get<{ data: EmpresaMora }>(`${this.base}/${id}`).pipe(map(r => r.data));
  }

  buscarArchivo(q: string) {
    return this.http.get<{ data: EmpresaArchivoMora[] }>(`${this.base}/archivo`, { params: { q } }).pipe(map(r => r.data));
  }

  historico(id: number, filtro: { desde: string; hasta: string; gestion: string; periodo: string; rango: string }) {
    let params = new HttpParams();
    for (const [campo, valor] of Object.entries(filtro)) if (valor) params = params.set(campo, valor);
    return this.http.get<{ data: CorteMora[] }>(`${this.base}/${id}/historico`, { params }).pipe(map(r => r.data));
  }

  detalleCorte(id: number, corteId: number) {
    return this.http.get<{ data: DetalleCorteMora }>(`${this.base}/${id}/historico/${corteId}`).pipe(map(r => r.data));
  }

  previsualizarCongelamiento(id: number, fecha: string, informeId: number) {
    return this.http.get<{ data: VistaPreviaCongelamiento }>(`${this.base}/${id}/congelamientos/previsualizar`, { params: { fecha, informeId } }).pipe(map(r => r.data));
  }

  congelar(id: number, datos: FormData) {
    return this.http.post(`${this.base}/${id}/congelamientos`, datos);
  }

  respaldo(id: number, congelamientoId: number) {
    return this.http.get(`${this.base}/${id}/congelamientos/${congelamientoId}/respaldo`, { responseType: 'blob' });
  }

  emitir(id: number, periodo: string, documento: DocumentoCobranza) {
    return this.http.post(`${this.base}/${id}/periodos/${periodo}/${documento}`, {});
  }
}
