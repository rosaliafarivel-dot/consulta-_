import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { CarpetaGarantiaCarnet, ConsultorExterno } from '../models/clinico.model';
import { Paciente } from '../models/persona.model';
import { Reserva } from '../models/reserva.model';

export interface EstadoAfiliadoConsulta {
  paciente: Paciente;
  numeroCarpetaSugerido: string;
  carpetaActiva: CarpetaGarantiaCarnet | null;
  historialCarpetas: CarpetaGarantiaCarnet[];
  requiereCarnetGarantiaObligatorio: boolean;
  esPrimeraVez: boolean;
  cicloPasos?: {
    afiliadoVerificado: boolean;
    enCesantia: boolean;
    carpetaAbierta: boolean;
    consultaRegistrada: boolean;
    derivacionEmitida: boolean;
    carnetRetenidoPendiente: boolean;
    cicloCerradoDevolucion: boolean;
  };
  interconsultas: Array<{
    itc_id: number;
    itc_especialidad_nombre: string;
    itc_tipo_derivacion: 'INTERNA' | 'EXTERNA' | 'TRANSFERENCIA' | string;
    itc_consultor_externo_nombre: string | null;
    itc_destino_transferencia?: string | null;
    itc_numero_dm11?: string | null;
    itc_motivo: string;
    itc_estado: string;
    itc_fecha_solicitud: string;
  }>;
  cantidadNotasPrevias: number;
  cantidadEstudiosRecientes: number;
}

@Injectable({ providedIn: 'root' })
export class ConsultaExternaService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/consulta-externa`;
  private readonly _cambiosGarantia = new Subject<void>();
  /** Emite cada vez que se retiene o devuelve un carnet en garantía. */
  readonly cambiosGarantia$ = this._cambiosGarantia.asObservable();

  obtenerEstadoAfiliado(personaId: number): Observable<EstadoAfiliadoConsulta> {
    return this.http
      .get<{ data: EstadoAfiliadoConsulta }>(`${this.base}/afiliado/${personaId}/estado`)
      .pipe(map(({ data }) => data));
  }

  admisionDirectaAfiliado(payload: {
    personaId: number;
    especialidadId?: number | null;
    entregarFichaClinica: boolean;
    carnetRetenido: boolean;
    numeroDocumentoCarnet?: string;
    fileEntregadoDetalle?: string;
    observaciones?: string;
  }): Observable<{
    paciente: Paciente;
    reserva: Reserva;
    carpeta: CarpetaGarantiaCarnet;
    especialidad: { spc_id: number; spc_codigo: string | null; spc_nombre: string };
  }> {
    return this.http
      .post<{ data: any }>(`${this.base}/admision-directa`, payload)
      .pipe(
        map(({ data }) => data),
        tap(() => this._cambiosGarantia.next())
      );
  }

  emitirSolicitudDm11(payload: {
    personaId: number;
    tipoDerivacion?: 'EXTERNA' | 'TRANSFERENCIA';
    consultorExternoId?: number | null;
    destinoTransferencia?: string;
    especialidadDestinoId?: number | null;
    especialidadOrigenId?: number | null;
    medicoSolicitante: string;
    tipoAtencionDm11: 'VALORACION' | 'CONTROL' | 'ESTUDIO' | 'TRANSFERENCIA';
    motivo?: string;
    lugarFunciones?: string;
    documentosAdjuntos?: string;
    fileEntregadoDetalle?: string;
    carnetRetenido: boolean;
    numeroDocumentoCarnet?: string;
    urgente?: boolean;
  }): Observable<{ interconsulta: any; carpeta: CarpetaGarantiaCarnet }> {
    return this.http
      .post<{ data: any }>(`${this.base}/dm11/emitir`, payload)
      .pipe(
        map(({ data }) => data),
        tap(() => this._cambiosGarantia.next())
      );
  }

  listarCarpetasGarantia(soloRetenidos = false, personaId?: number): Observable<CarpetaGarantiaCarnet[]> {
    let params = new HttpParams();
    if (soloRetenidos) params = params.set('soloRetenidos', 'true');
    if (personaId != null) params = params.set('personaId', String(personaId));
    return this.http
      .get<{ data: CarpetaGarantiaCarnet[] }>(`${this.base}/carpetas-garantia`, { params })
      .pipe(map(({ data }) => data));
  }

  abrirCarpetaGarantia(payload: {
    personaId: number;
    reservaId?: number | null;
    entregarFichaClinica?: boolean;
    carnetRetenido?: boolean;
    numeroDocumentoCarnet?: string;
    motivoRetencion?: string;
    fileEntregadoDetalle?: string;
    observaciones?: string;
  }): Observable<CarpetaGarantiaCarnet> {
    return this.http
      .post<{ data: CarpetaGarantiaCarnet }>(`${this.base}/carpetas-garantia/abrir`, payload)
      .pipe(
        map(({ data }) => data),
        tap(() => this._cambiosGarantia.next())
      );
  }

  devolverCarnetGarantia(
    carpetaId: number,
    payload: { fileDevuelto?: boolean; informeRecibido?: string; observaciones?: string } | string = {}
  ): Observable<CarpetaGarantiaCarnet> {
    const body = typeof payload === 'string' ? { observaciones: payload, fileDevuelto: true } : payload;
    return this.http
      .post<{ data: CarpetaGarantiaCarnet }>(`${this.base}/carpetas-garantia/${carpetaId}/devolver-carnet`, body)
      .pipe(
        map(({ data }) => data),
        tap(() => this._cambiosGarantia.next())
      );
  }

  descargarComprobanteGarantiaPdf(carpetaId: number): Observable<HttpResponse<Blob>> {
    return this.http.post(
      `${this.base}/carpetas-garantia/${carpetaId}/documentos/comprobante`,
      {},
      { observe: 'response', responseType: 'blob' }
    );
  }

  listarConsultoresExternos(incluirInactivos = false): Observable<ConsultorExterno[]> {
    const params = incluirInactivos ? new HttpParams().set('incluirInactivos', 'true') : undefined;
    return this.http
      .get<{ data: ConsultorExterno[] }>(`${this.base}/consultores-externos`, { params })
      .pipe(map(({ data }) => data));
  }

  crearConsultorExterno(payload: Partial<ConsultorExterno>): Observable<ConsultorExterno> {
    return this.http
      .post<{ data: ConsultorExterno }>(`${this.base}/consultores-externos`, payload)
      .pipe(map(({ data }) => data));
  }

  actualizarConsultorExterno(id: number, payload: Partial<ConsultorExterno>): Observable<ConsultorExterno> {
    return this.http
      .patch<{ data: ConsultorExterno }>(`${this.base}/consultores-externos/${id}`, payload)
      .pipe(map(({ data }) => data));
  }
}
