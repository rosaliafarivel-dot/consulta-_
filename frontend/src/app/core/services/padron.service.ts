import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of, switchMap } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  Afiliacion, CategoriaPadron, Empresa, EventoAuditoriaAfiliacion, ItemSaneamiento, Paciente,
  PlanillaCotizacion, Baja, CatalogoBajas, Vencimientos,
  PacienteBeneficiario, Pagina, RelacionFamiliar, ReportePadron, ResultadoDerechos,
  ValidacionIdentidad,
} from '../models/persona.model';

/**
 * Acceso al padrón de afiliados.
 *
 * Reemplaza a `AseguradoService`, que descargaba el padrón completo y filtraba
 * en el navegador. Acá toda búsqueda ocurre en el servidor.
 */
export interface PersonaEnPlanilla {
  campos?: string[] | null;
  nombreCompleto: string;
  complemento: string;
  empresa: { id: number; razonSocial: string; numeroPatronal: string | null };
  personaId: number | null;
}

export interface RegistroGrupoFamiliar {
  persona: Record<string, string | null>;
  afiliacion?: Record<string, unknown>;
  correccion?: { id: number; datos: Record<string, string | null> };
  beneficiarios: ({
    parentesco: string;
    discapacidad?: boolean;
    numeroCertificadoDiscapacidad?: string | null;
    resolucionProcedencia?: string | null;
    fechaInicio: string;
  } & ({ personaId: number } | { persona: Record<string, string | null> }))[];
}

export interface AvisoCotizacion {
  tramites: number;
  adeudos: {
    periodo: string;
    estado: string;
    montoAdeudado: string;
    fechaVencimiento: string;
    observaciones: string | null;
  }[];
}

@Injectable({ providedIn: 'root' })
export class PadronService {

  private readonly base = environment.apiUrl;

  constructor(private http: HttpClient) {}

  // ── Personas ──────────────────────────────────────────────────────

  buscarPacientes(opciones: {
    q?: string; categoriaPadron?: CategoriaPadron | 'TODAS'; rol?: 'TITULAR' | 'BENEFICIARIO'; estadoIdentidad?: string;
    /** Sólo quienes no cuentan como población validada (para saneamiento). */
    conObservaciones?: boolean;
    paraBaja?: boolean;
    paraVinculo?: boolean;
    derechosVigentes?: boolean;
    page?: number; limit?: number;
  } = {}): Observable<Pagina<Paciente>> {
    let params = new HttpParams();
    Object.entries(opciones).forEach(([clave, valor]) => {
      if (valor !== undefined && valor !== null && valor !== '') {
        params = params.set(clave, String(valor));
      }
    });
    return this.http.get<{ data: Pagina<Paciente> }>(`${this.base}/personas`, { params }).pipe(
      map(({ data }) => data)
    );
  }

  sugerenciasReserva(q = ''): Observable<Paciente[]> {
    return this.http.get<{ data: Paciente[] }>(`${this.base}/personas/sugerencias-reserva`, { params: { q } }).pipe(map(({ data }) => data));
  }

  /** Búsqueda libre para los selectores de paciente. Evita pedir al servidor con menos de 3 caracteres. */
  buscar(termino: string, limit = 20): Observable<Paciente[]> {
    const q = (termino || '').trim();
    if (q.length < 3) return of([]);
    return this.buscarPacientes({ q, limit }).pipe(map(p => p.items));
  }

  obtenerPaciente(id: number): Observable<Paciente> {
    return this.http.get<{ data: Paciente }>(`${this.base}/personas/${id}`).pipe(
      map(({ data }) => data)
    );
  }

  /** Busca por documento exacto. Devuelve undefined si no existe, como hacía `buscarPorCi`. */
  /**
   * El complemento es opcional: sin él, el servidor busca por número de
   * documento y devuelve a la persona tenga complemento registrado o no.
   */
  buscarPorDocumento(numeroDocumento: string, complemento?: string): Observable<Paciente | undefined> {
    return this.verificarDerechos(numeroDocumento, 'CI', complemento).pipe(
      map(r => r.paciente ?? undefined)
    );
  }

  /** Busca por el tipo real del documento, por ejemplo CERT_NAC para recién nacidos. */
  buscarPorDocumentoTipo(
    numeroDocumento: string,
    tipoDocumento: string,
    complemento?: string
  ): Observable<Paciente | undefined> {
    return this.verificarDerechos(numeroDocumento, tipoDocumento, complemento).pipe(
      map(r => r.paciente ?? undefined)
    );
  }

  /** Reemplaza a `validarDerechos`: ahora el cálculo lo hace el servidor. */
  verificarDerechos(numeroDocumento: string, tipoDocumento = 'CI', complemento?: string): Observable<ResultadoDerechos> {
    let params = new HttpParams().set('numeroDocumento', numeroDocumento).set('tipoDocumento', tipoDocumento);
    if (complemento) params = params.set('complemento', complemento);
    return this.http.get<{ data: ResultadoDerechos }>(`${this.base}/personas/verificar-derechos`, { params }).pipe(
      map(({ data }) => data)
    );
  }

  beneficiariosDe(titularPersonaId: number, incluirHistorial = false): Observable<PacienteBeneficiario[]> {
    return this.http.get<{ data: PacienteBeneficiario[] }>(`${this.base}/personas/${titularPersonaId}/beneficiarios`,
      incluirHistorial ? { params: { historial: 'true' } } : {}).pipe(
      map(({ data }) => data)
    );
  }

  correlativoInformeVigencia(): Observable<string> {
    return this.http.post<{data: {correlativo: string}}>(`${this.base}/personas/informe-vigencia/correlativo`, {}).pipe(
      map(({data}) => data.correlativo)
    );
  }

  crearPersona(datos: Partial<Paciente> & Record<string, unknown>): Observable<Paciente> {
    return this.http.post<{ data: Paciente }>(`${this.base}/personas`, datos).pipe(
      map(({ data }) => data)
    );
  }

  buscarEnPlanillas(numeroDocumento: string, complemento: string, tipoDocumento = 'CI'): Observable<PersonaEnPlanilla[]> {
    const params = { numeroDocumento, complemento, tipoDocumento };
    return this.http.get<{ data: PersonaEnPlanilla[] }>(this.base + '/personas/precarga-planilla', { params }).pipe(
      map(({ data }) => data),
    );
  }

  preverMatricula(base: string): Observable<string> {
    return this.http.get<{ data: { matricula: string } }>(this.base + '/personas/matricula-previa', {
      params: { base }
    }).pipe(map(({ data }) => data.matricula));
  }

  guardarGrupoFamiliar(datos: RegistroGrupoFamiliar, id: number | null): Observable<Paciente> {
    const peticion = id === null
      ? this.http.post<{ data: Paciente }>(`${this.base}/personas/grupo-familiar`, datos)
      : this.http.put<{ data: Paciente }>(`${this.base}/personas/${id}/grupo-familiar`, datos);
    return peticion.pipe(map(({ data }) => data));
  }

  actualizarPersona(id: number, datos: Record<string, unknown>): Observable<Paciente> {
    return this.http.put<{ data: Paciente }>(`${this.base}/personas/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  // ── Afiliaciones ──────────────────────────────────────────────────

  historialAfiliaciones(personaId: number): Observable<Afiliacion[]> {
    return this.http.get<{ data: Afiliacion[] }>(`${this.base}/afiliaciones/persona/${personaId}`).pipe(
      map(({ data }) => data)
    );
  }

  crearAfiliacion(datos: Record<string, unknown>): Observable<Afiliacion> {
    return this.http.post<{ data: Afiliacion }>(`${this.base}/afiliaciones`, datos).pipe(
      map(({ data }) => data)
    );
  }

  /**
   * Corrige datos descriptivos de la afiliación vigente (ente gestor, número
   * patronal, cargo, regional). El empleador y la condición NO se corrigen así:
   * definen el período y van por `cambiarEmpleador`.
   */
  actualizarAfiliacion(id: number, datos: Record<string, unknown>): Observable<Afiliacion> {
    return this.http.put<{ data: Afiliacion }>(`${this.base}/afiliaciones/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  /** No sobrescribe: cierra la afiliación vigente y abre una nueva. */
  cambiarEmpleador(personaId: number, datos: Record<string, unknown>): Observable<Afiliacion> {
    return this.http.post<{ data: Afiliacion }>(
      `${this.base}/afiliaciones/persona/${personaId}/cambiar-empleador`, datos
    ).pipe(map(({ data }) => data));
  }

  desafiliar(personaId: number, motivo: string, fechaFin?: string): Observable<Afiliacion> {
    return this.http.post<{ data: Afiliacion }>(
      `${this.base}/afiliaciones/persona/${personaId}/desafiliar`, { motivo, fechaFin }
    ).pipe(map(({ data }) => data));
  }

  auditoriaAfiliacion(id: number): Observable<EventoAuditoriaAfiliacion[]> {
    return this.http.get<{ data: EventoAuditoriaAfiliacion[] }>(`${this.base}/afiliaciones/${id}/auditoria`).pipe(
      map(({ data }) => data)
    );
  }

  // ── Relaciones familiares ─────────────────────────────────────────

  listarRelaciones(filtros: {
    titularPersonaId?: number; beneficiarioPersonaId?: number; estado?: string; soloVigentes?: boolean;
    pagina?: number; porPagina?: number;
  } = {}): Observable<RelacionFamiliar[] | { data: RelacionFamiliar[]; paginacion: { pagina: number; porPagina: number; total: number; totalPaginas: number } }> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([clave, valor]) => {
      if (valor !== undefined && valor !== null && valor !== '') params = params.set(clave, String(valor));
    });
    return this.http.get<{ data: RelacionFamiliar[] } | { data: RelacionFamiliar[]; paginacion: { pagina: number; porPagina: number; total: number; totalPaginas: number } }>(`${this.base}/relaciones-familiares`, { params }).pipe(
      map(respuesta => 'paginacion' in respuesta ? respuesta : respuesta.data)
    );
  }

  crearRelacion(datos: Record<string, unknown>): Observable<RelacionFamiliar> {
    return this.http.post<{ data: RelacionFamiliar }>(`${this.base}/relaciones-familiares`, datos).pipe(
      map(({ data }) => data)
    );
  }

  cambiarEstadoRelacion(id: number, datos: Record<string, unknown>): Observable<RelacionFamiliar> {
    return this.http.patch<{ data: RelacionFamiliar }>(`${this.base}/relaciones-familiares/${id}/estado`, datos).pipe(
      map(({ data }) => data)
    );
  }

  acreditarRelacion(id: number, datos: Record<string, unknown>): Observable<RelacionFamiliar> {
    return this.http.post<{ data: RelacionFamiliar }>(`${this.base}/relaciones-familiares/${id}/acreditar`, datos).pipe(
      map(({ data }) => data)
    );
  }

  terminarRelacion(id: number, motivo: string, fechaFin?: string): Observable<RelacionFamiliar> {
    return this.http.post<{ data: RelacionFamiliar }>(
      `${this.base}/relaciones-familiares/${id}/terminar`, { motivo, fechaFin }
    ).pipe(map(({ data }) => data));
  }

  // ── Validación de identidad ───────────────────────────────────────

  validarIdentidad(personaId: number, fuente = 'SEGIP'): Observable<ValidacionIdentidad> {
    return this.http.post<{ data: ValidacionIdentidad }>(
      `${this.base}/validacion-identidad/persona/${personaId}`, { fuente }
    ).pipe(map(({ data }) => data));
  }

  historialValidaciones(personaId: number): Observable<ValidacionIdentidad[]> {
    return this.http.get<{ data: ValidacionIdentidad[] }>(`${this.base}/validacion-identidad/persona/${personaId}`).pipe(
      map(({ data }) => data)
    );
  }

  colaSaneamiento(page = 1, limit = 25): Observable<Pagina<ItemSaneamiento>> {
    const params = new HttpParams().set('page', page).set('limit', limit);
    return this.http.get<{ data: Pagina<ItemSaneamiento> }>(
      `${this.base}/validacion-identidad/saneamiento`, { params }
    ).pipe(map(({ data }) => data));
  }

  // ── Padrón / MONITOR ──────────────────────────────────────────────

  totalesPadron(): Observable<ReportePadron> {
    return this.http.get<{ data: ReportePadron }>(`${this.base}/padron/totales`).pipe(
      map(({ data }) => data)
    );
  }

  enviarAMonitor(): Observable<{ totales: ReportePadron; respuesta: unknown }> {
    return this.http.post<{ data: { totales: ReportePadron; respuesta: unknown } }>(
      `${this.base}/padron/monitor/enviar`, {}
    ).pipe(map(({ data }) => data));
  }

  // ── Empresas (entidades empleadoras) ──────────────────────────────

  listarEmpresas(): Observable<Empresa[]> {
    return this.http.get<{ data: Empresa[] }>(`${this.base}/empresas`).pipe(
      map(({ data }) => data)
    );
  }

  tablasCuadroAfiliacion(tipo: string, gestion: number, mes: number) {
    return this.http.get<{data: TablaCuadroAfiliacion[]}>(this.base + '/empresas/reportes/cuadro-nacional/tablas', {
      params: {tipo, gestion, mes}
    }).pipe(map(res => res.data));
  }

  cuadroAfiliacion(tipo: string, gestion: number, mes: number) {
    return this.http.get(this.base + '/empresas/reportes/cuadro-nacional', { params: {tipo, gestion, mes}, responseType: 'blob' });
  }

  reporteCorrelativosBajas(gestion: number, mes: number, tipo = 'todos', dia?: number) {
    return this.http.get(this.base + '/bajas/reportes/correlativos.xlsx', {
      params: { gestion, mes, tipo, ...(dia ? { dia } : {}) }, responseType: 'blob',
    });
  }

  avisoCotizacion(empresaId: number) {
    return this.http.get<{data: AvisoCotizacion}>(
      this.base + '/empresas/' + empresaId + '/cotizacion-tardia').pipe(map(r => r.data));
  }

  listarActividadesEconomicas(): Observable<{ codigo: string; nombre: string }[]> {
    return this.http.get<{ data: { codigo: string; nombre: string }[] }>(
      `${this.base}/empresas/actividades-economicas`
    ).pipe(map(({ data }) => data));
  }

  listarActividadesCaeb(): Observable<{ codigo: string; nombre: string }[]> {
    return this.http.get<{ data: { codigo: string; nombre: string }[] }>(`${this.base}/empresas/actividades-caeb`)
      .pipe(map(({ data }) => data));
  }

  previsualizarPatronal(sector: string, regional: string): Observable<string> {
    return this.http.get<{ data: { numero: string } }>(
      `${this.base}/empresas/numero-patronal-previsto`, { params: { sector, regional } }
    ).pipe(map(({ data }) => data.numero));
  }

  crearEmpresa(datos: Partial<Empresa>): Observable<Empresa> {
    return this.http.post<{ data: Empresa }>(`${this.base}/empresas`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarEmpresa(id: number, datos: Partial<Empresa>): Observable<Empresa> {
    return this.http.put<{ data: Empresa }>(`${this.base}/empresas/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  desafiliarEmpresa(id: number, causal: string, resolucionAsuss: string): Observable<Empresa> {
    return this.http.post<{ data: Empresa }>(`${this.base}/empresas/${id}/desafiliacion`, { causal, resolucionAsuss }).pipe(
      map(({ data }) => data)
    );
  }

  // ── Planillas de cotización (dependen de la empresa) ───────────────

  listarPlanillas(empresaId: number): Observable<PlanillaCotizacion[]> {
    return this.http.get<{ data: PlanillaCotizacion[] }>(
      `${this.base}/empresas/${empresaId}/planillas`
    ).pipe(map(({ data }) => data));
  }

  crearPlanilla(empresaId: number, datos: unknown): Observable<PlanillaCotizacion> {
    return this.http.post<{ data: PlanillaCotizacion }>(
      `${this.base}/empresas/${empresaId}/planillas`, datos
    ).pipe(map(({ data }) => data));
  }

  actualizarPlanilla(id: number, datos: unknown): Observable<PlanillaCotizacion> {
    return this.http.put<{ data: PlanillaCotizacion }>(
      `${this.base}/planillas/${id}`, datos
    ).pipe(map(({ data }) => data));
  }

  eliminarPlanilla(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/planillas/${id}`);
  }

  // ── Bajas (desvinculaciones y exclusiones) ─────────────────────────

  listarBajas(filtros: { estado?: string; tipo?: string; q?: string } = {}): Observable<Baja[]> {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([k, v]) => { if (v) params = params.set(k, v); });
    return this.http.get<{ data: Baja[] }>(`${this.base}/bajas`, { params })
      .pipe(map(({ data }) => data));
  }

  catalogoBajas(): Observable<CatalogoBajas> {
    return this.http.get<{ data: CatalogoBajas }>(`${this.base}/bajas/catalogo`)
      .pipe(map(({ data }) => data));
  }

  solicitarValidacionBaja(datos: unknown): Observable<Baja> {
    return this.http.post<{ data: Baja }>(`${this.base}/bajas/solicitudes`, datos).pipe(map(({ data }) => data));
  }

  validarSolicitudBaja(id: number): Observable<Baja> {
    return this.http.post<{ data: Baja }>(`${this.base}/bajas/${id}/validar`, {}).pipe(map(({ data }) => data));
  }

  anularBaja(id: number, motivo: string): Observable<Baja> {
    return this.http.post<{ data: Baja }>(`${this.base}/bajas/${id}/anular`, { motivo })
      .pipe(map(({ data }) => data));
  }

  vencimientosPorEdad(): Observable<Vencimientos> {
    return this.http.get<{ data: Vencimientos }>(`${this.base}/bajas/vencimientos`)
      .pipe(map(({ data }) => data));
  }

  ampliarPrestaciones(relacionId: number, institucion: string, tipoRespaldo: string, observacion: string, respaldo: File) {
    const form = new FormData();
    form.append('entidadTipo', 'relacion_familiar');
    form.append('entidadId', String(relacionId));
    form.append('file', respaldo);
    return this.http.post<{ data: { id: number } }>(this.base + '/archivos', form).pipe(
      switchMap(({ data }) => this.http.post(this.base + '/bajas/prorrogas/' + relacionId,
        { institucion, tipoRespaldo, observacion, archivoId: data.id })));
  }
}

export interface TablaCuadroAfiliacion {
  nombre: string;
  titulo: string;
  columnas: string[];
  filas: (string | number | null)[][];
}
