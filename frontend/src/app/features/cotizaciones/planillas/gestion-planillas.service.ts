import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import type { ExpedienteDocumentalPortal } from './documentos-portal';
import { AccionDocumento, CambioComprobante, ConsultaGestion, DeclaracionGestion, DisponibilidadComprobante, EmpresaGestion, FiltrosGestion, HistorialExpediente, OperacionPlanillas, PagoGestion, SeleccionGestion, TipoRequisito } from './gestion-planillas.model';

@Injectable({ providedIn: 'root' })
export class GestionPlanillasService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/cotizaciones/gestion-planillas`;
  sesion() { return this.http.get<{ data: { puedeRevisar: boolean; nombre: string } }>(`${this.base}/sesion`).pipe(map(r => r.data)); }
  listar(f: FiltrosGestion) {
    let params = new HttpParams();
    Object.entries(f).forEach(([k, v]) => { if (v !== '' && v !== undefined) params = params.set(k, String(v)); });
    return this.http.get<{ data: ConsultaGestion }>(`${this.base}/declaraciones`, { params }).pipe(map(r => r.data));
  }
  empresas(q: string) { return this.http.get<{ data: EmpresaGestion[] }>(`${this.base}/empresas`, { params: { q } }).pipe(map(r => r.data)); }
  buscar(codigo: string) { return this.http.get<{ data: DeclaracionGestion }>(`${this.base}/buscar`, { params: { codigo } }).pipe(map(r => r.data)); }
  detalle(id: string) { return this.http.get<{ data: DeclaracionGestion }>(`${this.base}/${encodeURIComponent(id)}`).pipe(map(r => r.data)); }
  sincronizar() { return this.http.post<{ data: { incorporadas: number; hayMas: boolean; incidencias: string[] } }>(`${this.base}/sincronizar`, {}).pipe(map(r => r.data)); }
  verificar(d: DeclaracionGestion, tipo: TipoRequisito, verificado: boolean, observaciones: string, inconsistencia: boolean, pago?: PagoGestion, faltante = false,
    opciones?: { instancia: string; accion?: AccionDocumento; archivoId?: string | null; presentado?: boolean; confirmarRetiro?: boolean; operacionId?: string }) {
    const datosPago = pago ? { comprobante: pago.comprobante, fechaPago: pago.fechaPago, monto: pago.monto } : undefined;
    return this.http.post<{ data: DeclaracionGestion }>(`${this.base}/${d.id}/verificaciones`, { revision: d.revision, tipo, verificado, observaciones, inconsistencia, pago: datosPago, faltante, ...opciones }).pipe(map(r => r.data));
  }
  casoExcepcional(d: DeclaracionGestion, excepcional: boolean, justificacion: string, confirmarArchivo: boolean, operacionId?: string) {
    return this.http.post<{ data: DeclaracionGestion }>(`${this.base}/${d.id}/caso-excepcional`, { revision: d.revision, excepcional, justificacion, confirmarArchivo, operacionId }).pipe(map(r => r.data));
  }
  comprobar(id: string, tipo: TipoRequisito, instancia: string, comprobante: string, operacionId?: string) {
    return this.http.post<{ data: DisponibilidadComprobante }>(`${this.base}/${id}/disponibilidad-comprobante`, { tipo, instancia, comprobante, operacionId }).pipe(map(r => r.data));
  }
  archivo(id: string, archivo: string, operacionId?: string) {
    return this.http.get(`${this.base}/${id}/documentos/${archivo}`, { responseType: 'blob', params: operacionId ? { operacionId } : undefined });
  }
  documentosPortal(id: string, operacionId?: string) {
    return this.http.get<{ data: ExpedienteDocumentalPortal }>(`${this.base}/${id}/documentos-portal`, { params: operacionId ? { operacionId } : undefined }).pipe(map(r => r.data));
  }
  decidir(d: DeclaracionGestion, tipo: string, motivo: string, claveOperacion: string) {
    return this.http.post<{ data: DeclaracionGestion }>(`${this.base}/${d.id}/decision`, { revision: d.revision, tipo, motivo, claveOperacion, confirmado: true }).pipe(map(r => r.data));
  }
  recibo(id: string) { return this.http.post(`${this.base}/${id}/recibo`, {}, { responseType: 'blob' }); }
  reciboExcel(id: string) { return this.http.get(`${this.base}/${id}/recibo.xlsx`, { responseType: 'blob' }); }
  complementaria(id: string) { return this.http.get(`${this.base}/${id}/complementaria`, { responseType: 'blob' }); }
  historial(id: string, pagina: number) {
    return this.http.get<{ data: HistorialExpediente }>(`${this.base}/${encodeURIComponent(id)}/historial`, { params: { pagina } }).pipe(map(r => r.data));
  }
  seleccion(empresaId: number, ids: string[]) {
    return this.http.post<{ data: SeleccionGestion }>(`${this.base}/seleccion`, { empresaId, ids }).pipe(map(r => r.data));
  }
  iniciarOperacion(ids: string[]) {
    return this.http.post<{ data: OperacionPlanillas }>(`${this.base}/operaciones`, { ids }).pipe(map(r => r.data));
  }
  operacion(id: string) {
    return this.http.get<{ data: OperacionPlanillas }>(`${this.base}/operaciones/${id}`).pipe(map(r => r.data));
  }
  ajustarOperacion(op: OperacionPlanillas, ids: string[], confirmarArchivo: boolean) {
    return this.http.put<{ data: OperacionPlanillas }>(`${this.base}/operaciones/${op.id}/periodos`, { ids, confirmarArchivo, revision: op.revision }).pipe(map(r => r.data));
  }
  comprobanteOperacion(op: OperacionPlanillas, cambio: CambioComprobante) {
    return this.http.post<{ data: OperacionPlanillas }>(`${this.base}/operaciones/${op.id}/comprobantes`, { ...cambio, revision: op.revision }).pipe(map(r => r.data));
  }
  comprobarOperacion(op: OperacionPlanillas, id: string, numero: string) {
    return this.http.post<{ data: DisponibilidadComprobante }>(`${this.base}/operaciones/${op.id}/disponibilidad`, { id, numero }).pipe(map(r => r.data));
  }
  adjuntarEvidencia(op: OperacionPlanillas, id: string, archivo: File) {
    const datos = new FormData();
    datos.append('archivo', archivo);
    datos.append('revision', String(op.revision));
    return this.http.post<{ data: OperacionPlanillas }>(`${this.base}/operaciones/${op.id}/comprobantes/${id}/evidencia`, datos).pipe(map(r => r.data));
  }
  evidenciaOperacion(operacionId: string, id: string) {
    return this.http.get(`${this.base}/operaciones/${operacionId}/comprobantes/${id}/evidencia`, { responseType: 'blob' });
  }
  vistaRecibos(op: OperacionPlanillas) {
    return this.http.post<{ data: { revision: string; confirmacion: string; archivos: { tipo: string; titulo: string; pdf: string }[] } }>(
      `${this.base}/operaciones/${op.id}/recibos/vista-previa`, { revision: op.revision }).pipe(map(r => r.data));
  }
  historialPagadores(id: string) {
    return this.http.get<{ data: { periodos: string[]; versiones: (import('../../../core/models/representante-pagador.model').RepresentantePagador & { actor: string })[] }[] }>(
      `${this.base}/operaciones/${id}/representantes/historial`).pipe(map(r => r.data));
  }
  reciboInstitucional(id: string, uuid: string) {
    return this.http.get(`${this.base}/operaciones/${id}/recibos/${uuid}`, { responseType: 'blob' });
  }
  decidirOperacion(op: OperacionPlanillas, tipo: 'APROBADA' | 'RECHAZADA', motivo: string, claveOperacion: string, revisionRecibos?: string) {
    return this.http.post<{ data: OperacionPlanillas }>(`${this.base}/operaciones/${op.id}/decision`, { revision: op.revision, tipo, motivo, claveOperacion, confirmado: true, revisionRecibos }).pipe(map(r => r.data));
  }
}
