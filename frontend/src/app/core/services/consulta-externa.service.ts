import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { CarpetaGarantiaCarnet, ConsultorExterno, Interconsulta } from '../models/clinico.model';
import { Paciente } from '../models/persona.model';

export interface EstadoAfiliadoConsulta {
  paciente: Paciente;
  numeroCarpetaSugerido: string;
  carpetaActiva: CarpetaGarantiaCarnet | null;
  historialCarpetas: CarpetaGarantiaCarnet[];
  esPrimeraVez: boolean;
  cicloPasos?: {
    afiliadoVerificado: boolean;
    enCesantia: boolean;
    carpetaAbierta: boolean;
    consultaRegistrada: boolean;
    derivacionEmitida: boolean;
  };
  ultimaAtencionDiagnostico?: {
    notaId: number;
    fecha: string;
    subjetivo?: string | null;
    objetivo?: string | null;
    analisis?: string | null;
    plan?: string | null;
    indicaciones?: string | null;
    diagnosticoId?: number | null;
    diagnosticoCodigo?: string | null;
    diagnosticoNombre?: string | null;
    diagnosticoTipo?: string | null;
    reservaId?: number | null;
    especialidadId?: number | null;
    especialidadNombre?: string | null;
    medicoNombre?: string | null;
  } | null;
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
  alergias?: Array<{
    id: number;
    tipo: string;
    sustancia: string;
    reaccion?: string | null;
    gravedad: 'leve' | 'moderada' | 'grave' | string;
    observaciones?: string | null;
  }>;
}

@Injectable({ providedIn: 'root' })
export class ConsultaExternaService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/consulta-externa`;

  obtenerEstadoAfiliado(personaId: number): Observable<EstadoAfiliadoConsulta> {
    return this.http
      .get<{ data: EstadoAfiliadoConsulta }>(`${this.base}/afiliado/${personaId}/estado`)
      .pipe(map(({ data }) => data));
  }

  emitirSolicitudDm11(payload: {
    personaId: number;
    tipoDerivacion?: 'EXTERNA' | 'TRANSFERENCIA';
    consultorExternoId?: number | null;
    destinoTransferencia?: string;
    especialidadDestinoId?: number | null;
    especialidadOrigenId?: number | null;
    medicoSolicitante: string;
    tipoAtencionDm11: 'CONSULTA_EXTERNA' | 'CONSULTA_ESTUDIOS' | 'PROCEDIMIENTO' | 'VALORACION' | 'CONTROL' | 'ESTUDIO' | 'TRANSFERENCIA';
    motivo?: string;
    lugarFunciones?: string;
    documentosAdjuntos?: string;
    carnetRetenido?: boolean;
    urgente?: boolean;
  }): Observable<{ interconsulta: Interconsulta; carpeta: CarpetaGarantiaCarnet | null }> {
    return this.http
      .post<{ data: { interconsulta: Interconsulta; carpeta: CarpetaGarantiaCarnet | null } }>(`${this.base}/dm11/emitir`, payload)
      .pipe(map(({ data }) => data));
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
