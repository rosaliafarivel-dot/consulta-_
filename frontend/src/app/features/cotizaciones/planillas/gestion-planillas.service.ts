import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map } from 'rxjs/operators';
import { environment } from '../../../../environments/environment';
import type { ExpedienteDocumentalPortal } from './documentos-portal';
import { AccionDocumento, CambioComprobante, ConsultaGestion, DeclaracionGestion, DisponibilidadComprobante, EmpresaGestion, FiltrosGestion, HistorialExpediente, OperacionPlanillas, PagoGestion, SeleccionGestion, TipoRequisito } from './gestion-planillas.model';

export interface VersionRechazadaGestion {
  id: string;
  codigo: string;
  periodo: string;
  version: number;
  totalVersiones?: number;
  empresa?: {
    id: number;
    razonSocial: string;
    nit: string;
    numeroPatronal: string | null;
    tipoEmpleador: string;
  };
  presentadoEn?: string;
  recibidoEn?: string;
  rechazadoEn: string | null;
  funcionario?: string | null;
  motivo: string | null;
  observacionesInstitucionales?: {
    justificacionExcepcional: string | null;
    documentos: { tipo: string; nombre: string; estadoRevision: string; observaciones: string | null }[];
  };
  datosSalariales?: {
    dependientes: number;
    totalHaberBasico: number | string | null;
    totalGanadoGlobal: number | string | null;
    subtotalPlanillaGeneral: number | string | null;
    subtotalPlanillaDiferencia: number | string | null;
    trabajadoresBajoSmn: number | null;
    convalidacion: { id: string; version: number; nombreArchivo?: string; fechaConvalidacion?: string } | null;
  };
  nomina?: any[];
  importes?: {
    aporte: string;
    complementarios: string;
    recargos: string;
    actualizacion: number | string | null;
    intereses: number | string | null;
    multas: number | string | null;
    total: string;
  };
  documentos?: any[];
  documentosEmitidos?: {
    uuid: string;
    codigo: string;
    tipo: string;
    titulo: string;
    version: number;
    estado: string;
    emitidoEn: string;
    expedienteCodigo?: string;
  }[];
  representantes?: {
    version: number;
    tipo: string;
    nombre: string;
    documento: string;
    complemento?: string | null;
    fecha?: string;
  }[];
  sustituidaPor: string | null;
  versionSustituta?: {
    id: string;
    codigo: string;
    version: number;
    estado: string;
    recibidoEn: string;
  } | null;
  estadoVigente: string;
  codigoVigente?: string;
  idVigente?: string;
}

@Injectable({ providedIn: 'root' })
export class GestionPlanillasService {
  rechazadas(id: string) {
    return this.http.get<{ data: VersionRechazadaGestion[] }>(`${this.base}/${encodeURIComponent(id)}/rechazadas`).pipe(map(r => r.data));
  }
  listarRechazadas(filtros: { q?: string; periodo?: string; tipoEmpleador?: string; pagina?: number } = {}) {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([k, v]) => { if (v !== '' && v !== undefined && v !== null) params = params.set(k, String(v)); });
    return this.http.get<{ data: { registros: VersionRechazadaGestion[]; total: number; pagina: number; paginas: number } }>(`${this.base}/rechazadas`, { params }).pipe(map(r => r.data));
  }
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
  sigepOriginal(id: string, operacionId?: string) {
    return this.http.get(`${this.base}/${encodeURIComponent(id)}/sigep/original`, { responseType: 'blob', params: operacionId ? { operacionId } : undefined });
  }
  sigepConvalidada(id: string, operacionId?: string) {
    return this.http.get(`${this.base}/${encodeURIComponent(id)}/sigep/convalidada`, { responseType: 'blob', params: operacionId ? { operacionId } : undefined });
  }
  decidir(d: DeclaracionGestion, tipo: string, motivo: string, claveOperacion: string, revisionRecibos?: string) {
    return this.http.post<{ data: DeclaracionGestion }>(`${this.base}/${d.id}/decision`, { revision: d.revision, tipo, motivo, claveOperacion, confirmado: true, ...(revisionRecibos && { revisionRecibos }) }).pipe(map(r => r.data));
  }
  vistaRecibosIndividual(d: DeclaracionGestion) {
    return this.http.post<{ data: { revision: string; confirmacion: string; archivos: { tipo: string; titulo: string; pdf: string }[] } }>(
      `${this.base}/${d.id}/recibos-institucionales/vista-previa`, { revision: d.revision }).pipe(map(r => r.data));
  }
  reciboInstitucionalIndividual(id: string, uuid: string) {
    return this.http.get(`${this.base}/${id}/recibos-institucionales/${uuid}`, { responseType: 'blob' });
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
  decidirOperacion(op: OperacionPlanillas, tipo: 'APROBADA' | 'RECHAZADA' | 'OBSERVADA', motivo: string, claveOperacion: string, revisionRecibos?: string) {
    return this.http.post<{ data: OperacionPlanillas }>(`${this.base}/operaciones/${op.id}/decision`, { revision: op.revision, tipo, motivo, claveOperacion, confirmado: true, revisionRecibos }).pipe(map(r => r.data));
  }
}
