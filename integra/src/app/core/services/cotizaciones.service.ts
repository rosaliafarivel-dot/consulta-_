import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { PrevisualizacionMoraPortal } from '../models/liquidacion-portal.model';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  PlanillaSalarios,
  CalculoAporteResultado,
  MatrizControlAportes,
  LiquidacionMora,
  BloqueoMora,
  ConvenioPago,
  TipoPlanilla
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

  descargarPlantillaOvt(
    empresaId: number,
    gestion?: number,
    mes?: number
  ): Observable<Blob> {
    const params: Record<string, string> = {};
    if (gestion) params['gestion'] = String(gestion);
    if (mes) params['mes'] = String(mes);

    return this.http.get(
      `${this.base}/empresas/${empresaId}/cotizaciones/planillas/plantilla-ovt`,
      {
        params,
        responseType: 'blob'
      }
    );
  }

  importarPlanillaExcel(
    empresaId: number,
    gestion: number,
    mes: number,
    file: File
  ): Observable<PlanillaSalarios> {
    const formData = new FormData();
    formData.append('archivo', file, file.name);
    formData.append('file', file, file.name);
    formData.append('gestion', String(gestion));
    formData.append('periodoGestion', String(gestion));
    formData.append('mes', String(mes));
    formData.append('periodoMes', String(mes));

    return this.http
      .post<{ data: PlanillaSalarios }>(
        `${this.base}/empresas/${empresaId}/cotizaciones/planillas/importar`,
        formData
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

  listarConvenios(empresaId?: number): Observable<ConvenioPago[]> {
    return this.http.get<{ data: ConvenioPago[] }>(`${this.base}/cotizaciones/convenios`, { params: empresaId ? { empresaId } : {} })
      .pipe(map(res => res.data));
  }

  crearConvenio(datos: {
    empresaId: number;
    numeroConvenio?: string;
    montoTotal: number;
    cuotaInicial: number;
    numeroCuotas: number;
    tasaInteresMensual?: number;
    observaciones?: string;
  }): Observable<ConvenioPago> {
    return this.http
      .post<{ data: ConvenioPago }>(`${this.base}/cotizaciones/convenios`, datos)
      .pipe(map(res => res.data));
  }

  pagarCuota(cuotaId: number, montoPagado: number): Observable<unknown> {
    return this.http
      .post<{ data: unknown }>(`${this.base}/cotizaciones/convenios/cuotas/${cuotaId}/pagar`, {
        montoPagado
      })
      .pipe(map(res => res.data));
  }

  // ─── Portal Externo del Empleador ──────────────────────────────────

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

  descargarPlantillaOvtPortal(empresaId: number, gestion?: number, mes?: number): Observable<Blob> {
    const params: any = {};
    if (gestion) params.gestion = gestion.toString();
    if (mes) params.mes = mes.toString();

    return this.http.get(`${this.base}/portal-empleador/empresas/${empresaId}/plantilla-ovt`, {
      params,
      responseType: 'blob'
    });
  }

  preDeclararExcelPortal(empresaId: number, gestion: number, mes: number, archivo: File): Observable<any> {
    const formData = new FormData();
    formData.append('gestion', gestion.toString());
    formData.append('mes', mes.toString());
    formData.append('archivo', archivo, archivo.name);

    return this.http
      .post<{ data: any }>(`${this.base}/portal-empleador/empresas/${empresaId}/pre-declarar-excel`, formData)
      .pipe(map(res => res.data));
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

  presentarPeriodosPortal<T>(empresaId: number, claveOperacion: string, conformidad: boolean, periodos: readonly object[]): Observable<T[]> {
    return this.http.post<{ data: { declaraciones: T[] } }>(
      `${this.base}/portal-empleador/empresas/${empresaId}/declarar-en-linea`,
      { claveOperacion, conformidad, periodos }
    ).pipe(map(res => res.data.declaraciones));
  }

  listarMisDeclaracionesPortal(empresaId: number): Observable<any[]> {
    return this.http
      .get<{ data: any[] }>(`${this.base}/portal-empleador/empresas/${empresaId}/mis-declaraciones`)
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

  cambiarPasswordPortal(empresaId: number, passwordActual: string, passwordNuevo: string): Observable<{ ok: boolean; mensaje: string; debeCambiarPassword: boolean; token: string; empresa: unknown }> {
    return this.http
      .post<{ data: { ok: boolean; mensaje: string; debeCambiarPassword: boolean; token: string; empresa: unknown } }>(
        `${this.base}/portal-empleador/cambiar-password`,
        { empresaId, passwordActual, passwordNuevo }
      )
      .pipe(map(res => res.data));
  }
  documentoPagoPortal(codigo: string, complementaria = false): Observable<Blob> {
    return this.http.get(`${this.base}/portal-empleador/tramites/${encodeURIComponent(codigo)}/${complementaria ? 'complementaria' : 'recibo'}`, { responseType: 'blob' });
  }
}
