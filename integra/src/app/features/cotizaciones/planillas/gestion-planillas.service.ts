import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import type { ExpedienteDocumentalPortal } from './documentos-portal';
import { AccionDocumento, ConsultaGestion, DeclaracionGestion, DisponibilidadComprobante, EmpresaGestion, FiltrosGestion, HistorialExpediente, PagoGestion, TipoRequisito } from './gestion-planillas.model';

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
    opciones?: { instancia: string; accion?: AccionDocumento; archivoId?: string | null; presentado?: boolean; confirmarRetiro?: boolean }) {
    const datosPago = pago ? { comprobante: pago.comprobante, fechaPago: pago.fechaPago, monto: pago.monto } : undefined;
    return this.http.post<{ data: DeclaracionGestion }>(`${this.base}/${d.id}/verificaciones`, { revision: d.revision, tipo, verificado, observaciones, inconsistencia, pago: datosPago, faltante, ...opciones }).pipe(map(r => r.data));
  }
  casoExcepcional(d: DeclaracionGestion, excepcional: boolean, justificacion: string, confirmarArchivo: boolean) {
    return this.http.post<{ data: DeclaracionGestion }>(`${this.base}/${d.id}/caso-excepcional`, { revision: d.revision, excepcional, justificacion, confirmarArchivo }).pipe(map(r => r.data));
  }
  comprobar(id: string, tipo: TipoRequisito, instancia: string, comprobante: string) {
    return this.http.post<{ data: DisponibilidadComprobante }>(`${this.base}/${id}/disponibilidad-comprobante`, { tipo, instancia, comprobante }).pipe(map(r => r.data));
  }
  archivo(id: string, archivo: string) { return this.http.get(`${this.base}/${id}/documentos/${archivo}`, { responseType: 'blob' }); }
  documentosPortal(id: string) { return this.http.get<{ data: ExpedienteDocumentalPortal }>(`${this.base}/${id}/documentos-portal`).pipe(map(r => r.data)); }
  decidir(d: DeclaracionGestion, tipo: string, motivo: string, claveOperacion: string) {
    return this.http.post<{ data: DeclaracionGestion }>(`${this.base}/${d.id}/decision`, { revision: d.revision, tipo, motivo, claveOperacion, confirmado: true }).pipe(map(r => r.data));
  }
  recibo(id: string) { return this.http.post(`${this.base}/${id}/recibo`, {}, { responseType: 'blob' }); }
  reciboExcel(id: string) { return this.http.get(`${this.base}/${id}/recibo.xlsx`, { responseType: 'blob' }); }
  complementaria(id: string) { return this.http.get(`${this.base}/${id}/complementaria`, { responseType: 'blob' }); }
  historial(id: string, pagina: number) {
    return this.http.get<{ data: HistorialExpediente }>(`${this.base}/${encodeURIComponent(id)}/historial`, { params: { pagina } }).pipe(map(r => r.data));
  }
}
