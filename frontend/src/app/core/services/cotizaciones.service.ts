import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { PrevisualizacionMoraPortal } from '../models/liquidacion-portal.model';
import { EmpresaPortal } from '../models/empresa-portal.model';
import { RepresentantePagador, SeleccionPagador, TrabajadorPagador } from '../models/representante-pagador.model';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  PlanillaSalarios,
  CalculoAporteResultado,
  MatrizControlAportes,
  LiquidacionMora,
  BloqueoMora,
  ConvenioPago,
  TipoPlanilla,
  UfvTablaAmortizacionInfo,
  DesgloseDeudaConvenioEmpresa,
  NotaAvisoCoactiva,
  NotaCargoCoactiva,
  InformeProcesoCoactivo
} from '../models/cotizaciones.model';

export interface PeriodoSugeridoPortal {
  gestion: number;
  mes: number;
  nombreMes: string;
  label: string;
  estadoPeriodo: 'EN_MORA' | 'PENDIENTE' | 'EN_CURSO' | 'BORRADOR' | 'PRESENTADA' | 'OBSERVADA' | 'RECHAZADA' | 'APROBADA' | 'VIGENTE' | 'SALDO_PENDIENTE';
  estadoPlanilla: string | null;
  estadoMatriz: string | null;
  fechaLimite: string;
  diasVencidos: number;
  codigoTramite: string | null;
  motivoRechazo: string | null;
  habilitado: boolean;
  esSugerido: boolean;
  motivoBloqueo: string | null;
}

export interface DiagnosticoPeriodosPortal {
  empresaId: number;
  fechaConsulta: string;
  mesActualCivil: { gestion: number; mes: number; label: string };
  alDia: boolean;
  sinPendientes: boolean;
  tieneRechazos: boolean;
  enMoraCount: number;
  pendientesCount: number;
  rechazadasCount: number;
  rechazadasSoloCount?: number;
  observadasCount?: number;
  periodoSugerido: {
    gestion: number;
    mes: number;
    estadoPeriodo: string;
    label: string;
    fechaLimite?: string;
    diasVencidos?: number;
    motivoRechazo?: string | null;
  } | null;
  motivoSugerencia: string;
  mensajeResumen: string;
  periodos: PeriodoSugeridoPortal[];
}

@Injectable({
  providedIn: 'root'
})
export class CotizacionesService {
  private readonly base = environment.apiUrl;

  private readonly http = inject(HttpClient);

  // ─── Planillas de Salarios ──────────────────────────────────────────

  listarPlanillas(empresaId: number): Observable<PlanillaSalarios[]> {
    return this.http
      .get<{ data: PlanillaSalarios[] }>(`${this.base}/empresas/${empresaId}/cotizaciones/planillas`)
      .pipe(map(res => res.data));
  }

  obtenerPlanilla(empresaId: number, id: number): Observable<PlanillaSalarios> {
    return this.http
      .get<{ data: PlanillaSalarios }>(`${this.base}/empresas/${empresaId}/cotizaciones/planillas/${id}`)
      .pipe(map(res => res.data));
  }

  crearPlanilla(empresaId: number, datos: {
    periodoGestion: number;
    periodoMes: number;
    fechaPresentacion?: string;
    numeroEmpleados?: number;
    tipoPlanilla: TipoPlanilla;
    observaciones?: string;
    lineas: Array<{
      ciTrabajador?: string;
      nombreTrabajador?: string;
      totalGanado: number;
      haberBasico: number;
      cargo?: string;
      observacion?: string;
    }>;
  }): Observable<PlanillaSalarios> {
    return this.http
      .post<{ data: PlanillaSalarios }>(`${this.base}/empresas/${empresaId}/cotizaciones/planillas`, datos)
      .pipe(map(res => res.data));
  }

  preRecepcionarPlanilla(empresaId: number, datos: any): Observable<PlanillaSalarios> {
    return this.http
      .post<{ data: PlanillaSalarios }>(`${this.base}/empresas/${empresaId}/cotizaciones/planillas/pre-recepcion`, datos)
      .pipe(map(res => res.data));
  }

  aprobarPlanillaVentanilla(
    empresaId: number,
    id: number,
    datos: { observaciones?: string } = {}
  ): Observable<PlanillaSalarios> {
    return this.http
      .post<{ data: PlanillaSalarios }>(
        `${this.base}/empresas/${empresaId}/cotizaciones/planillas/${id}/aprobar-ventanilla`,
        datos
      )
      .pipe(map(res => res.data));
  }

  // ─── Cálculo y Simulación de Aporte SMN ─────────────────────────────

  calcularAporte(datos: {
    totalGanado: number;
    haberBasico: number;
    tipoPlanilla: TipoPlanilla;
  }): Observable<CalculoAporteResultado> {
    return this.http
      .post<{ data: CalculoAporteResultado }>(`${this.base}/cotizaciones/calcular-aporte`, datos)
      .pipe(map(res => res.data));
  }

  // ─── Matriz de Control de Aportes y Mora ────────────────────────────

  obtenerMatriz(empresaId: number): Observable<MatrizControlAportes[]> {
    return this.http
      .get<{ data: MatrizControlAportes[] }>(`${this.base}/empresas/${empresaId}/cotizaciones/matriz`)
      .pipe(map(res => res.data));
  }

  registrarPago(
    empresaId: number,
    periodoGestion: number,
    periodoMes: number,
    fechaPago?: string
  ): Observable<{ ok: boolean }> {
    return this.http
      .post<{ data: { ok: boolean } }>(`${this.base}/empresas/${empresaId}/cotizaciones/pagos`, {
        periodoGestion,
        periodoMes,
        fechaPago
      })
      .pipe(map(res => res.data));
  }

  // ─── Liquidación de Mora (DS 25714) ─────────────────────────────────

  liquidarMora(
    planillaId: number,
    params: {
      fechaLiquidacion?: string;
      ufvVencimiento?: number;
      ufvLiquidacion?: number;
      tasaInteresBcb?: number;
    } = {}
  ): Observable<LiquidacionMora> {
    return this.http
      .post<{ data: LiquidacionMora }>(
        `${this.base}/cotizaciones/planillas/${planillaId}/liquidar-mora`,
        { fechaLiquidacion: params.fechaLiquidacion, tasaInteresBcb: params.tasaInteresBcb }
      )
      .pipe(map(res => res.data));
  }

  // ─── Bloqueo Preventivo de Prestaciones ─────────────────────────────

  consultarBloqueo(empresaId: number): Observable<BloqueoMora | null> {
    return this.http
      .get<{ data: BloqueoMora | null }>(`${this.base}/empresas/${empresaId}/cotizaciones/bloqueo`)
      .pipe(map(res => res.data));
  }

  levantarBloqueo(empresaId: number, motivoLevantamiento: string): Observable<BloqueoMora> {
    return this.http
      .post<{ data: BloqueoMora }>(`${this.base}/empresas/${empresaId}/cotizaciones/bloqueo/levantar`, {
        motivoLevantamiento
      })
      .pipe(map(res => res.data));
  }

  // ─── Convenios y Coactiva ───────────────────────────────────────────

  listarConvenios(filtros?: { empresaId?: number; estado?: string } | number): Observable<ConvenioPago[]> {
    const params: Record<string, string> = {};
    if (typeof filtros === 'number') {
      params['empresaId'] = String(filtros);
    } else if (filtros) {
      if (filtros.empresaId) params['empresaId'] = String(filtros.empresaId);
      if (filtros.estado) params['estado'] = filtros.estado;
    }
    return this.http
      .get<{ data: ConvenioPago[] }>(`${this.base}/cotizaciones/convenios`, { params })
      .pipe(map(res => res.data));
  }

  obtenerConvenio(id: number): Observable<ConvenioPago> {
    return this.http
      .get<{ data: ConvenioPago }>(`${this.base}/cotizaciones/convenios/${id}`)
      .pipe(map(res => res.data));
  }

  actualizarInformeTecnicoConvenio(id: number, datos: {
    citeInformeTecnico?: string;
    hojaRuta?: string;
    fechaHojaRuta?: string;
    numeroReciboOficial?: string;
    fechaReciboOficial?: string;
    numeroDepositoInicial?: string;
    notaCargoNumero?: string;
    matriculaSeprec?: string;
    testimonioPoder?: string;
    testimonioConstitucion?: string;
    requisitosPresentados?: string[];
  }): Observable<ConvenioPago> {
    return this.http
      .patch<{ data: ConvenioPago }>(`${this.base}/cotizaciones/convenios/${id}/informe-tecnico`, datos)
      .pipe(map(res => res.data));
  }

  crearConvenio(datos: {
    empresaId: number;
    numeroConvenio?: string;
    numeroPatronal?: string;
    fechaReporte?: string;
    fechaAnteriorReporte?: string;
    ufvReporte?: number;
    tasaInteresAnual?: number;
    aportesDevengados?: number;
    actualizaciones?: number;
    intereses?: number;
    multas?: number;
    gastosJudiciales?: number;
    montoTotal: number;
    fechaDepositoInicial?: string;
    porcentajeDepositoInicial?: number;
    cuotaInicial: number;
    numeroCuotas: number;
    tasaInteresMensual?: number;
    fechasPago?: string[];
    notaPeriodoDeuda?: string;
    notaCargoNumero?: string;
    citeInformeTecnico?: string;
    hojaRuta?: string;
    lugarFechaPie?: string;
    observaciones?: string;
  }): Observable<ConvenioPago> {
    return this.http
      .post<{ data: ConvenioPago }>(`${this.base}/cotizaciones/convenios`, datos)
      .pipe(map(res => res.data));
  }

  consultarUfvTablaAmortizacion(fecha: string): Observable<UfvTablaAmortizacionInfo> {
    return this.http
      .get<{ data: UfvTablaAmortizacionInfo }>(
        `${this.base}/cotizaciones/convenios/ufv/${encodeURIComponent(fecha)}`
      )
      .pipe(map(res => res.data));
  }

  sincronizarUfvBcb(): Observable<{ exito: boolean; mensaje: string }> {
    return this.http.post<{ exito: boolean; mensaje: string }>(`${this.base}/cotizaciones/ufv/sync`, {});
  }

  exportarExcelTablaAmortizacion(payload: Record<string, any>): Observable<Blob> {
    return this.http.post(`${this.base}/cotizaciones/convenios/exportar-excel`, payload, {
      responseType: 'blob'
    });
  }

  exportarExcelConvenioPorId(convenioId: number): Observable<Blob> {
    return this.http.get(`${this.base}/cotizaciones/convenios/${convenioId}/exportar-excel`, {
      responseType: 'blob'
    });
  }

  obtenerDesgloseDeudaConvenioEmpresa(
    empresaId: number,
    fechaReporte?: string
  ): Observable<DesgloseDeudaConvenioEmpresa> {
    const params: Record<string, string> = {};
    if (fechaReporte) params['fechaReporte'] = fechaReporte;
    return this.http
      .get<{ data: DesgloseDeudaConvenioEmpresa }>(
        `${this.base}/cotizaciones/convenios/deuda-empresa/${empresaId}`,
        { params }
      )
      .pipe(map(res => res.data));
  }

  listarResumenMoraEmpresas(): Observable<
    Array<{
      empresaId: number;
      razonSocial: string;
      nit: string;
      numeroPatronal: string;
      estado: string;
      periodosEnMora: number;
      montoReferencial: number;
      tieneMora: boolean;
    }>
  > {
    return this.http
      .get<{
        data: Array<{
          empresaId: number;
          razonSocial: string;
          nit: string;
          numeroPatronal: string;
          estado: string;
          periodosEnMora: number;
          montoReferencial: number;
          tieneMora: boolean;
        }>;
      }>(`${this.base}/cotizaciones/convenios/empresas-resumen-mora`)
      .pipe(map(res => res.data || []));
  }

  listarNotasAviso(filtros?: { empresaId?: number; estado?: string }): Observable<NotaAvisoCoactiva[]> {
    const params: Record<string, string> = {};
    if (filtros?.empresaId) params['empresaId'] = String(filtros.empresaId);
    if (filtros?.estado) params['estado'] = filtros.estado;
    return this.http
      .get<{ data: NotaAvisoCoactiva[] }>(`${this.base}/cotizaciones/notas-aviso`, { params })
      .pipe(map(res => res.data));
  }

  crearNotaAviso(datos: {
    empresaId: number;
    montoNotificado: number;
    fechaEmision?: string;
    numeroNota?: string;
    periodosDeudores?: string;
    observaciones?: string;
  }): Observable<NotaAvisoCoactiva> {
    return this.http
      .post<{ data: NotaAvisoCoactiva }>(`${this.base}/cotizaciones/notas-aviso`, datos)
      .pipe(map(res => res.data));
  }

  subirPdfFirmadoNotaAviso(notaAvisoId: number, archivo: File): Observable<NotaAvisoCoactiva> {
    const formData = new FormData();
    formData.append('archivo', archivo, archivo.name);
    return this.http
      .post<{ data: NotaAvisoCoactiva }>(
        `${this.base}/cotizaciones/notas-aviso/${notaAvisoId}/archivo-firmado`,
        formData
      )
      .pipe(map(res => res.data));
  }

  descargarPdfFirmadoNotaAviso(notaAvisoId: number): Observable<Blob> {
    return this.http.get(`${this.base}/cotizaciones/notas-aviso/${notaAvisoId}/archivo-firmado`, {
      responseType: 'blob'
    });
  }

  listarNotasCargo(filtros?: { empresaId?: number; estado?: string }): Observable<NotaCargoCoactiva[]> {
    const params: Record<string, string> = {};
    if (filtros?.empresaId) params['empresaId'] = String(filtros.empresaId);
    if (filtros?.estado) params['estado'] = filtros.estado;
    return this.http
      .get<{ data: NotaCargoCoactiva[] }>(`${this.base}/cotizaciones/notas-cargo`, { params })
      .pipe(map(res => res.data));
  }

  crearNotaCargo(datos: {
    empresaId: number;
    montoBase: number;
    notaAvisoId?: number;
    fechaEmision?: string;
    numeroNota?: string;
    observaciones?: string;
  }): Observable<NotaCargoCoactiva> {
    return this.http
      .post<{ data: NotaCargoCoactiva }>(`${this.base}/cotizaciones/notas-cargo`, datos)
      .pipe(map(res => res.data));
  }

  subirPdfFirmadoNotaCargo(notaCargoId: number, archivo: File): Observable<NotaCargoCoactiva> {
    const formData = new FormData();
    formData.append('archivo', archivo, archivo.name);
    return this.http
      .post<{ data: NotaCargoCoactiva }>(
        `${this.base}/cotizaciones/notas-cargo/${notaCargoId}/archivo-firmado`,
        formData
      )
      .pipe(map(res => res.data));
  }

  descargarPdfFirmadoNotaCargo(notaCargoId: number): Observable<Blob> {
    return this.http.get(`${this.base}/cotizaciones/notas-cargo/${notaCargoId}/archivo-firmado`, {
      responseType: 'blob'
    });
  }

  subirPdfFirmadoConvenio(convenioId: number, archivo: File): Observable<ConvenioPago> {
    const formData = new FormData();
    formData.append('archivo', archivo, archivo.name);
    return this.http
      .post<{ data: ConvenioPago }>(
        `${this.base}/cotizaciones/convenios/${convenioId}/archivo-firmado`,
        formData
      )
      .pipe(map(res => res.data));
  }

  descargarPdfFirmadoConvenio(convenioId: number): Observable<Blob> {
    return this.http.get(`${this.base}/cotizaciones/convenios/${convenioId}/archivo-firmado`, {
      responseType: 'blob'
    });
  }

  listarInformesCoactivos(filtros?: { empresaId?: number; estadoProceso?: string }): Observable<InformeProcesoCoactivo[]> {
    const params: Record<string, string> = {};
    if (filtros?.empresaId) params['empresaId'] = String(filtros.empresaId);
    if (filtros?.estadoProceso) params['estadoProceso'] = filtros.estadoProceso;
    return this.http
      .get<{ data: InformeProcesoCoactivo[] }>(`${this.base}/cotizaciones/informes-coactivos`, { params })
      .pipe(map(res => res.data));
  }

  crearInformeCoactivo(datos: {
    empresaId: number;
    montoCoactivo: number;
    notaCargoId?: number;
    fechaEmision?: string;
    numeroInforme?: string;
    detallePeriodos?: string;
    observaciones?: string;
  }): Observable<InformeProcesoCoactivo> {
    return this.http
      .post<{ data: InformeProcesoCoactivo }>(`${this.base}/cotizaciones/informes-coactivos`, datos)
      .pipe(map(res => res.data));
  }

  verificarComprobanteConvenio(
    numero: string,
    empresaId?: number | null
  ): Observable<{ disponible: boolean; motivo: string | null; mensaje: string }> {
    const params: Record<string, string> = { numero: String(numero || '').trim() };
    if (empresaId) params['empresaId'] = String(empresaId);
    return this.http
      .get<{ data: { disponible: boolean; motivo: string | null; mensaje: string } }>(
        `${this.base}/cotizaciones/convenios/comprobantes/verificar`,
        { params }
      )
      .pipe(map(res => res.data));
  }

  pagarCuota(
    cuotaId: number,
    montoPagado: number,
    datosAdicionales?: { fechaPago?: string; ufvDiaDeposito?: number; nroComprobante?: string; observaciones?: string }
  ): Observable<{ ok: boolean; cuota: any }> {
    return this.http
      .post<{ data: { ok: boolean; cuota: any } }>(`${this.base}/cotizaciones/convenios/cuotas/${cuotaId}/pagar`, {
        montoPagado,
        ...datosAdicionales
      })
      .pipe(map(res => res.data));
  }

  registrarIncumplimientoCuota(
    cuotaId: number,
    motivo?: string
  ): Observable<{ ok: boolean; resueltoAutomaticamente: boolean; convenio: ConvenioPago; informeCoactivo?: InformeProcesoCoactivo | null }> {
    return this.http
      .post<{ data: { ok: boolean; resueltoAutomaticamente: boolean; convenio: ConvenioPago; informeCoactivo?: InformeProcesoCoactivo | null } }>(
        `${this.base}/cotizaciones/convenios/cuotas/${cuotaId}/incumplir`,
        { motivo }
      )
      .pipe(map(res => res.data));
  }

  ampliarCuotaConvenio(
    cuotaId: number,
    diasAmpliacion: number,
    motivo?: string
  ): Observable<{ convenio: ConvenioPago; diasAmpliados: number; nuevaFechaVencimiento: string }> {
    return this.http
      .post<{ data: { convenio: ConvenioPago; diasAmpliados: number; nuevaFechaVencimiento: string } }>(
        `${this.base}/cotizaciones/convenios/cuotas/${cuotaId}/ampliar`,
        { diasAmpliacion, motivo }
      )
      .pipe(map(res => res.data));
  }

  obtenerHabilitacionPlanillasEmpresa(empresaId: number): Observable<{
    empresaId: number;
    habilitado: boolean;
    avisoAfiliacionesConfirmado: boolean;
    mesesHabilitados: string[];
    fechaHabilitacion: string | null;
    habilitadoPor: string;
    observaciones: string;
    cotBloqueado: boolean;
    todasCuotasPagadas: boolean;
  }> {
    return this.http
      .get<{ data: any }>(`${this.base}/cotizaciones/convenios/habilitaciones-planillas/${empresaId}`)
      .pipe(map(res => res.data));
  }

  configurarHabilitacionPlanillasEmpresa(payload: {
    empresaId: number;
    habilitado: boolean;
    avisoAfiliacionesConfirmado: boolean;
    mesesHabilitados: string[];
    observaciones?: string;
  }): Observable<any> {
    return this.http
      .post<{ data: any }>(`${this.base}/cotizaciones/convenios/habilitaciones-planillas`, payload)
      .pipe(map(res => res.data));
  }

  resolverConvenioPorIncumplimiento(
    convenioId: number,
    motivo?: string
  ): Observable<{ ok: boolean; convenio: ConvenioPago; informeCoactivo: InformeProcesoCoactivo }> {
    return this.http
      .post<{ data: { ok: boolean; convenio: ConvenioPago; informeCoactivo: InformeProcesoCoactivo } }>(
        `${this.base}/cotizaciones/convenios/${convenioId}/resolver`,
        { motivo }
      )
      .pipe(map(res => res.data));
  }

  // ─── Portal Externo del Empleador ──────────────────────────────────

  obtenerSesionPortal(): Observable<EmpresaPortal> {
    return this.http.get<{ data: EmpresaPortal }>(`${this.base}/portal-empleador/sesion`)
      .pipe(map(res => res.data));
  }

  autenticarPortal(credenciales: {
    nit?: string;
    numeroPatronal?: string;
    empresaId?: number;
    razonSocial?: string;
    contrasena?: string;
  }): Observable<any> {
    return this.http
      .post<{ data: any }>(`${this.base}/portal-empleador/auth`, credenciales)
      .pipe(map(res => res.data));
  }

  listarEmpresasDemoPortal(): Observable<any[]> {
    return this.http
      .get<{ data: any[] }>(`${this.base}/portal-empleador/empresas-demo`)
      .pipe(map(res => res.data));
  }

  listarAccesosDemo() {
    return this.http.get<{ data: { patronal: string; empresa: string; nit: string }[] }>(
      `${this.base}/portal-empleador/accesos-demo`
    ).pipe(map(res => res.data));
  }

  iniciarAccesoDemo(numeroPatronal: string) {
    return this.http.post<{ data: { token: string; empresa: EmpresaPortal } }>(
      `${this.base}/portal-empleador/accesos-demo/auth`, { numeroPatronal }
    ).pipe(map(res => res.data));
  }

  autogenerarPlanillaPortal(empresaId: number, gestion?: number, mes?: number): Observable<any> {
    const params: any = {};
    if (gestion) params.gestion = gestion.toString();
    if (mes) params.mes = mes.toString();

    return this.http
      .get<{ data: any }>(`${this.base}/portal-empleador/empresas/${empresaId}/autogenerar-planilla`, { params })
      .pipe(map(res => res.data));
  }

  previsualizarLiquidacionPortal(payload: object): Observable<PrevisualizacionMoraPortal> {
    return this.http.post<{ data: PrevisualizacionMoraPortal }>(`${this.base}/portal-empleador/liquidacion/previsualizar`, payload)
      .pipe(map(res => res.data));
  }

  declararEnLineaPortal(empresaId: number, payload: any): Observable<any> {
    return this.http
      .post<{ data: any }>(`${this.base}/portal-empleador/empresas/${empresaId}/declarar-en-linea`, payload)
      .pipe(map(res => res.data));
  }

  verificarPeriodoPortal<T>(empresaId: number, periodo: object, seleccion: readonly object[], anteriores: string[]): Observable<{ verificacion: string; portal: T }> {
    return this.http.post<{ data: { verificacion: string; portal: T } }>(
      `${this.base}/portal-empleador/empresas/${empresaId}/declarar-en-linea`,
      { accion: 'verificar', periodo, seleccion, anteriores }
    ).pipe(map(res => res.data));
  }

  presentarPeriodosPortal<T>(empresaId: number, claveOperacion: string, conformidad: boolean, periodos: readonly object[], representantePagador: SeleccionPagador): Observable<T[]> {
    return this.http.post<{ data: { declaraciones: T[] } }>(
      `${this.base}/portal-empleador/empresas/${empresaId}/declarar-en-linea`,
      { claveOperacion, conformidad, periodos, representantePagador }
    ).pipe(map(res => res.data.declaraciones));
  }

  candidatosPagador(empresaId: number, periodos: readonly object[]): Observable<TrabajadorPagador[]> {
    return this.http.post<{ data: TrabajadorPagador[] }>(`${this.base}/portal-empleador/empresas/${empresaId}/declarar-en-linea`,
      { accion: 'candidatos-pagador', periodos }).pipe(map(res => res.data));
  }

  consultarPagador(codigo: string): Observable<{ representante: RepresentantePagador | null; trabajadores: TrabajadorPagador[] }> {
    return this.http.get<{ data: { representante: RepresentantePagador | null; trabajadores: TrabajadorPagador[] } }>(
      `${this.base}/portal-empleador/tramites/${encodeURIComponent(codigo)}/representante-pagador`).pipe(map(res => res.data));
  }

  cambiarPagador(codigo: string, version: number, representante: SeleccionPagador): Observable<RepresentantePagador> {
    return this.http.patch<{ data: RepresentantePagador }>(
      `${this.base}/portal-empleador/tramites/${encodeURIComponent(codigo)}/representante-pagador`, { version, representante }).pipe(map(res => res.data));
  }

  listarMisDeclaracionesPortal(empresaId: number): Observable<any[]> {
    return this.http
      .get<{ data: any[] }>(`${this.base}/portal-empleador/empresas/${empresaId}/mis-declaraciones`)
      .pipe(map(res => res.data));
  }

  obtenerSenalConvenioPortal(empresaId: number, fechaPago?: string): Observable<{
    tieneConvenioActivo: boolean;
    habilitarImpresionUltimaPlanilla: boolean;
    cuotasTotales: number;
    cuotasPagadas: number;
    todasCuotasPagadas: boolean;
    puedeGenerarCot: boolean;
    convenio: { id: number; numeroConvenio: string; fechaSuscripcion: string; estado: string } | null;
    proximaCuota?: {
      id: number;
      numeroCuota: number;
      fechaVencimiento: string;
      cuotaBaseBs: number;
      cuotaUfv: number;
      ufvBase: number;
      fechaDeposito: string;
      ufvDia: number;
      ufvDisponible: boolean;
      ultimaFechaBcb: string | null;
      mensajeErrorUfv: string;
      montoActualizadoBs: number;
      diferenciaUfvBs: number;
      banco: string;
      cuentaFiscal: string;
      empresaNombre: string;
      nit: string;
      numeroPatronal: string;
      representanteLegal: string;
    } | null;
    ultimaPlanillaPresentada: {
      id: number;
      periodoGestion: number;
      periodoMes: number;
      periodoTexto: string;
      fechaPresentacion?: string;
      estado: string;
      totalAporte: number;
    } | null;
    mesesAdeudados: Array<{
      planillaId: number;
      periodoGestion: number;
      periodoMes: number;
      periodoTexto: string;
      estado: string;
      totalAporte: number;
    }>;
  }> {
    const params: Record<string, string> = {};
    if (fechaPago) params['fechaPago'] = fechaPago;
    return this.http
      .get<{ data: any }>(`${this.base}/portal-empleador/empresas/${empresaId}/convenio-activo`, { params })
      .pipe(map(res => res.data));
  }

  obtenerHabilitacionConvenioPortal(empresaId: number): Observable<{
    empresaId: number;
    habilitado: boolean;
    avisoAfiliacionesConfirmado: boolean;
    mesesHabilitados: string[];
    fechaHabilitacion: string | null;
    habilitadoPor: string;
    observaciones: string;
    cotBloqueado: boolean;
    todasCuotasPagadas: boolean;
  }> {
    return this.http
      .get<{ data: any }>(`${this.base}/portal-empleador/empresas/${empresaId}/habilitacion-convenio`)
      .pipe(map(res => res.data));
  }

  subirPlanillaEndeudamientoPortal(
    empresaId: number,
    payload: {
      periodoGestion: number;
      periodoMes: number;
      trabajadores: Array<{
        ci: string;
        apellidosNombres: string;
        cargo: string;
        haberBasico: number;
        totalGanado: number;
      }>;
    }
  ): Observable<{
    ok: boolean;
    planillaId: number;
    periodoGestion: number;
    periodoMes: number;
    numeroEmpleados: number;
    totalAporte: number;
    cotBloqueado: boolean;
    mensaje: string;
  }> {
    return this.http
      .post<{ data: any }>(`${this.base}/portal-empleador/empresas/${empresaId}/planilla-endeudamiento`, payload)
      .pipe(map(res => res.data));
  }

  obtenerPeriodosSugeridosPortal(empresaId: number): Observable<DiagnosticoPeriodosPortal> {
    return this.http
      .get<{ data: DiagnosticoPeriodosPortal }>(`${this.base}/portal-empleador/empresas/${empresaId}/periodos-sugeridos`)
      .pipe(map(res => res.data));
  }

  buscarPlanillaPorCut(codigoCut: string): Observable<PlanillaSalarios> {
    return this.http
      .get<{ data: PlanillaSalarios }>(`${this.base}/cotizaciones/planillas/buscar-cut/${encodeURIComponent(codigoCut.trim())}`)
      .pipe(map(res => res.data));
  }

  cambiarPasswordPortal(empresaId: number, passwordActual: string, passwordNuevo: string): Observable<{ ok: boolean; mensaje: string; debeCambiarPassword: boolean; token: string; empresa: EmpresaPortal }> {
    return this.http
      .post<{ data: { ok: boolean; mensaje: string; debeCambiarPassword: boolean; token: string; empresa: EmpresaPortal } }>(
        `${this.base}/portal-empleador/cambiar-password`,
        { empresaId, passwordActual, passwordNuevo }
      )
      .pipe(map(res => res.data));
  }
  documentoPagoPortal(codigo: string, complementaria = false): Observable<Blob> {
    return this.http.get(`${this.base}/portal-empleador/tramites/${encodeURIComponent(codigo)}/${complementaria ? 'complementaria' : 'recibo'}`, { responseType: 'blob' });
  }
}
