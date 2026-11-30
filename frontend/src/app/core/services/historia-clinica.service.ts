import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { PadronService } from './padron.service';
import { Paciente, Pagina } from '../models/persona.model';
import { NotaConsulta } from './clinico.service';
import { Diagnostico } from '../models/clinico.model';
import { Prescripcion } from '../models/farmacia.model';
import { ConsultaOdontologica } from '../models/odontologia.model';
import { AplicacionVacuna } from '../models/vacuna.model';
import { CasoSocial } from '../models/caso-social.model';
import { ResultadoLab } from './laboratorio.service';
import { InformeImagen } from './imagenologia.service';

export interface EncuentroClinico {
  tipo: 'internacion' | 'emergencia_observacion' | 'emergencia_triaje';
  origenId: number;
  fecha: string | null;
  detalle: string;
  estado: string;
}

/**
 * Una atención de consulta externa: la nota SOAP con sus signos vitales, más el
 * diagnóstico ya resuelto contra el catálogo CIE-10 por el servidor.
 */
export interface ConsultaHistoria extends NotaConsulta {
  id: number;
  fecha: string;
  diagnostico: Diagnostico | null;
}

export type TipoAlergia = 'medicamento' | 'alimento' | 'ambiental' | 'otro';
export type GravedadAlergia = 'leve' | 'moderada' | 'grave';
export type CategoriaAntecedente = 'personal' | 'familiar' | 'quirurgico' | 'cronico' | 'habito' | 'medicacion_habitual';

export interface AlergiaPaciente {
  id: number;
  personaId: number;
  tipo: TipoAlergia;
  sustancia: string;
  reaccion: string | null;
  gravedad: GravedadAlergia;
  estado: 'activa' | 'inactiva';
  observaciones: string | null;
  creadoEn: string;
}

export interface AntecedentePaciente {
  id: number;
  personaId: number;
  categoria: CategoriaAntecedente;
  descripcion: string;
  parentesco: string | null;
  anioInicio: number | null;
  estado: 'activo' | 'resuelto';
  observaciones: string | null;
  creadoEn: string;
}

export interface NuevaAlergia {
  tipo: TipoAlergia;
  sustancia: string;
  reaccion?: string;
  gravedad: GravedadAlergia;
}

export interface NuevoAntecedente {
  categoria: CategoriaAntecedente;
  descripcion: string;
  parentesco?: string;
  anioInicio?: number | null;
}

export type TipoEvento =
  | 'consulta' | 'internacion' | 'prescripcion' | 'laboratorio' | 'imagen' | 'vacuna'
  | 'odontologia' | 'trabajo_social' | 'cirugia' | 'interconsulta' | 'transfusion'
  | 'ficha' | 'notificacion_epi';

export interface EventoTiempo {
  id: string;
  tipo: TipoEvento;
  fecha: string;
  titulo: string;
  detalle: string | null;
  estado: string | null;
}

export interface LineaTiempo {
  /** Total que cumple los filtros; `eventos` puede traer menos si se alcanzó el límite. */
  total: number;
  eventos: EventoTiempo[];
}

export interface FiltrosLineaTiempo {
  tipos?: TipoEvento[];
  desde?: string;
  hasta?: string;
}

export interface FichaEspecialidad {
  id: number;
  tipo: 'ginecologica' | 'obstetrica' | 'pediatrica' | 'oftalmologica';
  nombre: string;
  fecha: string;
  campos: { etiqueta: string; valor: string }[];
}

export interface CirugiaPaciente {
  id: number;
  fecha: string;
  hora: string;
  procedimiento: string;
  diagnostico: string;
  cirujano: string;
  quirofano: string;
  tipo: string;
  estado: string;
  nota_operatoria: {
    hallazgos: string | null; tecnica: string | null; incidentes: string | null;
    anestesia: string | null; duracion_min: number | null;
  } | null;
}

export interface ConsentimientoProcedimientoPaciente {
  id: number;
  fecha: string;
  origen: string;
  procedimiento: string;
  estado: string;
}

export interface InterconsultaPaciente {
  id: number;
  fecha: string;
  especialidad: string | null;
  medico_solicitante: string;
  motivo: string;
  urgente: boolean;
  estado: string;
  fecha_respuesta: string | null;
  respuesta: string | null;
}

export interface TransfusionPaciente {
  id: number;
  fecha: string;
  tipo_sangre: string;
  componente: string;
  unidades: number;
  urgente: boolean;
  estado: string;
}

export interface NotificacionEpiPaciente {
  id: number;
  fecha: string;
  enfermedad: string | null;
  codigo_cie10: string | null;
  estado: string;
  observaciones: string | null;
}

export interface ExpedientePaciente {
  fichas: FichaEspecialidad[];
  cirugias: CirugiaPaciente[];
  consentimientos_procedimiento: ConsentimientoProcedimientoPaciente[];
  interconsultas: InterconsultaPaciente[];
  transfusiones: TransfusionPaciente[];
  notificaciones_epidemiologicas: NotificacionEpiPaciente[];
}

export interface PacienteReciente {
  consentimiento_id: number;
  persona_id: number;
  nombre: string;
  documento: string | null;
  otorgado_en: string;
  /** Hasta cuándo puede volver a abrir la historia sin pedir otra autorización. */
  vigente_hasta: string;
  activa: boolean;
}

export interface DashboardHistoria {
  ventana_horas: number;
  resumen: { accesos_activos: number; autorizaciones_hoy: number; pacientes_hoy: number };
  recientes: PacienteReciente[];
}

export interface ResumenHistoria {
  numero_historia: string;
  asegurado: Paciente;
  ultima_consulta: string | null;
  internaciones_activas: number;
  prescripciones_vigentes: number;
  /** Incluye las inactivas (el banner de la cabecera muestra sólo las activas). */
  alergias: AlergiaPaciente[];
  antecedentes: AntecedentePaciente[];
  encuentros: EncuentroClinico[];
  consultas: ConsultaHistoria[];
  diagnosticos: Diagnostico[];
  prescripciones: Prescripcion[];
  resultados_laboratorio: ResultadoLab[];
  informes_imagen: InformeImagen[];
  casos_sociales: CasoSocial[];
  vacunas_aplicadas: AplicacionVacuna[];
  consultas_odontologicas: ConsultaOdontologica[];
}

export interface EventoTrazabilidad {
  id: number; fecha: string; hora: string; usuario: string;
  tipo: 'acceso' | 'modificacion' | 'eliminacion' | 'exportacion' | 'error';
  accion: string; modulo: string; detalle: string;
  ip: string;
}

export interface ConsentimientoAcceso {
  cac_id: number;
  cac_persona_id: number;
  cac_otorgado_por: string;
  cac_alcance: string;
  cac_expiracion: string;
  cac_estado: 'pendiente' | 'otorgado' | 'rechazado' | 'expirado';
  cac_creado_en: string;
}

@Injectable({ providedIn: 'root' })
export class HistoriaClinicaService {

  constructor(
    private http: HttpClient,
    private padron: PadronService
  ) {}

  /** Búsqueda del padrón (titulares y beneficiarios) resuelta en el servidor. */
  buscarPaciente(termino: string): Observable<Paciente[]> {
    return this.padron.buscar(termino);
  }

  buscarPacientes(q: string, page: number, limit: number): Observable<Pagina<Paciente>> {
    return this.padron.buscarPacientes({ q, page, limit });
  }

  /** Resumen clínico real, agregado en el backend a partir de internación/emergencias/prescripciones/lab/imagen. */
  obtenerResumenHistoria(personaId: number): Observable<ResumenHistoria | null> {
    return this.http.get<{ data: ResumenHistoria }>(`${environment.apiUrl}/historia-clinica/resumen/${personaId}`).pipe(
      map(({ data }) => data)
    );
  }

  listarTrazabilidad(): Observable<EventoTrazabilidad[]> {
    return this.http.get<{ data: EventoTrazabilidad[] }>(`${environment.apiUrl}/historia-clinica/trazabilidad`).pipe(
      map(({ data }) => data)
    );
  }

  /** Crea la solicitud de autorización real (formaliza el flujo QR con un registro persistido). */
  crearConsentimiento(personaId: number, otorgadoPor: string, alcance: string): Observable<ConsentimientoAcceso> {
    return this.http.post<{ data: ConsentimientoAcceso }>(`${environment.apiUrl}/historia-clinica/consentimientos`, {
      personaId, otorgadoPor, alcance
    }).pipe(map(({ data }) => data));
  }

  obtenerConsentimiento(id: number): Observable<ConsentimientoAcceso> {
    return this.http.get<{ data: ConsentimientoAcceso }>(`${environment.apiUrl}/historia-clinica/consentimientos/${id}`).pipe(
      map(({ data }) => data)
    );
  }

  /** `ci` es la reconfirmación del documento del paciente que el operador verifica
   *  físicamente antes de otorgar el acceso — el backend valida que coincida. */
  otorgarConsentimiento(id: number, ci: string): Observable<ConsentimientoAcceso> {
    return this.http.patch<{ data: ConsentimientoAcceso }>(`${environment.apiUrl}/historia-clinica/consentimientos/${id}/otorgar`, { ci }).pipe(
      map(({ data }) => data)
    );
  }

  // ── Alergias y antecedentes (requieren autorización vigente del paciente) ──

  listarAlergias(personaId: number): Observable<AlergiaPaciente[]> {
    return this.http.get<{ data: AlergiaPaciente[] }>(`${environment.apiUrl}/historia-clinica/pacientes/${personaId}/alergias`).pipe(
      map(({ data }) => data)
    );
  }

  crearAlergia(personaId: number, alergia: NuevaAlergia): Observable<AlergiaPaciente> {
    return this.http.post<{ data: AlergiaPaciente }>(`${environment.apiUrl}/historia-clinica/pacientes/${personaId}/alergias`, alergia).pipe(
      map(({ data }) => data)
    );
  }

  /** Las alergias no se borran: se dan de baja (`inactiva`) o se reactivan. */
  cambiarEstadoAlergia(id: number, estado: 'activa' | 'inactiva'): Observable<AlergiaPaciente> {
    return this.http.patch<{ data: AlergiaPaciente }>(`${environment.apiUrl}/historia-clinica/alergias/${id}`, { estado }).pipe(
      map(({ data }) => data)
    );
  }

  listarAntecedentes(personaId: number): Observable<AntecedentePaciente[]> {
    return this.http.get<{ data: AntecedentePaciente[] }>(`${environment.apiUrl}/historia-clinica/pacientes/${personaId}/antecedentes`).pipe(
      map(({ data }) => data)
    );
  }

  crearAntecedente(personaId: number, antecedente: NuevoAntecedente): Observable<AntecedentePaciente> {
    return this.http.post<{ data: AntecedentePaciente }>(`${environment.apiUrl}/historia-clinica/pacientes/${personaId}/antecedentes`, antecedente).pipe(
      map(({ data }) => data)
    );
  }

  cambiarEstadoAntecedente(id: number, estado: 'activo' | 'resuelto'): Observable<AntecedentePaciente> {
    return this.http.patch<{ data: AntecedentePaciente }>(`${environment.apiUrl}/historia-clinica/antecedentes/${id}`, { estado }).pipe(
      map(({ data }) => data)
    );
  }

  // ── Expediente completo y línea de tiempo (requieren autorización vigente) ──

  obtenerExpediente(personaId: number): Observable<ExpedientePaciente> {
    return this.http.get<{ data: ExpedientePaciente }>(`${environment.apiUrl}/historia-clinica/pacientes/${personaId}/expediente`).pipe(
      map(({ data }) => data)
    );
  }

  obtenerLineaTiempo(personaId: number, filtros: FiltrosLineaTiempo = {}): Observable<LineaTiempo> {
    const params: Record<string, string> = {};
    if (filtros.tipos?.length) params['tipos'] = filtros.tipos.join(',');
    if (filtros.desde) params['desde'] = filtros.desde;
    if (filtros.hasta) params['hasta'] = filtros.hasta;
    return this.http.get<{ data: LineaTiempo }>(`${environment.apiUrl}/historia-clinica/pacientes/${personaId}/linea-tiempo`, { params }).pipe(
      map(({ data }) => data)
    );
  }

  obtenerDashboard(): Observable<DashboardHistoria> {
    return this.http.get<{ data: DashboardHistoria }>(`${environment.apiUrl}/historia-clinica/dashboard`).pipe(
      map(({ data }) => data)
    );
  }
}
