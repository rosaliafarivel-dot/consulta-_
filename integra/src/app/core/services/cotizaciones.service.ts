import { Injectable } from '@angular/core';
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
  TipoPlanilla,
  ReciboAporte,
  ReciboOficialCaja
} from '../models/cotizaciones.model';

@Injectable({
  providedIn: 'root'
})
export class CotizacionesService {
  private readonly base = environment.apiUrl;

  constructor(private http: HttpClient) {}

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

  listarMisDeclaracionesPortal(empresaId: number): Observable<any[]> {
    return this.http
      .get<{ data: any[] }>(`${this.base}/portal-empleador/empresas/${empresaId}/mis-declaraciones`)
      .pipe(map(res => res.data));
  }

  buscarPlanillaPorCut(codigoCut: string): Observable<PlanillaSalarios> {
    return this.http
      .get<{ data: PlanillaSalarios }>(`${this.base}/cotizaciones/planillas/buscar-cut/${encodeURIComponent(codigoCut.trim())}`)
      .pipe(map(res => res.data));
  }

  cambiarPasswordPortal(empresaId: number, passwordActual: string, passwordNuevo: string): Observable<{ ok: boolean; mensaje: string; debeCambiarPassword: boolean }> {
    return this.http
      .post<{ data: { ok: boolean; mensaje: string; debeCambiarPassword: boolean } }>(
        `${this.base}/portal-empleador/cambiar-password`,
        { empresaId, passwordActual, passwordNuevo }
      )
      .pipe(map(res => res.data));
  }

  // ─── FLUJO POSTERIOR FORM. COT-01: RECIBO DE APORTES & RECIBO OFICIAL ───────

  generarReciboAporte(payload: {
    planillaId: number;
    totalSalarioCotizable?: number;
    diasMora?: number;
    actualizacionUfv?: number;
    interesMora?: number;
    multas?: number;
    observaciones?: string;
  }): Observable<ReciboAporte> {
    return this.http
      .post<{ data: ReciboAporte }>(`${this.base}/cotizaciones/recibo-aportes/generar`, payload)
      .pipe(map(res => res.data));
  }

  reportarPagoEmpleador(payload: {
    reciboAporteId?: number;
    planillaId?: number;
    nroTransaccion: string;
    fechaDeposito: string;
    montoDepositado: number;
    bancoOrigen?: string;
    adjuntoComprobante?: string;
    observaciones?: string;
  }, archivo?: File): Observable<ReciboAporte> {
    if (archivo) {
      const formData = new FormData();
      Object.keys(payload).forEach(key => {
        const val = (payload as any)[key];
        if (val !== undefined && val !== null) {
          formData.append(key, String(val));
        }
      });
      formData.append('archivo', archivo, archivo.name);
      return this.http
        .post<{ data: ReciboAporte }>(`${this.base}/cotizaciones/pago/reportar`, formData)
        .pipe(map(res => res.data));
    }
    return this.http
      .post<{ data: ReciboAporte }>(`${this.base}/cotizaciones/pago/reportar`, payload)
      .pipe(map(res => res.data));
  }

  emitirReciboOficial(payload: {
    reciboAporteId: number;
    nroDepositoTransferencia?: string;
    banco?: string;
    cuentaCorriente?: string;
    fechaDeposito?: string;
    importeDepositadoBs?: number;
    observaciones?: string;
  }): Observable<ReciboAporte> {
    return this.http
      .post<{ data: ReciboAporte }>(`${this.base}/tesoreria/recibo-oficial/emitir`, payload)
      .pipe(map(res => res.data));
  }

  obtenerReciboPorId(reciboId: number): Observable<ReciboAporte> {
    return this.http
      .get<{ data: ReciboAporte }>(`${this.base}/recibos/${reciboId}`)
      .pipe(map(res => res.data));
  }

  obtenerReciboPorPlanilla(planillaId: number): Observable<ReciboAporte> {
    return this.http
      .get<{ data: ReciboAporte }>(`${this.base}/recibos/planilla/${planillaId}`)
      .pipe(map(res => res.data));
  }

  listarRecibosTesoreria(params?: { estado?: string; limit?: number; offset?: number }): Observable<{ total: number; recibos: ReciboAporte[] }> {
    return this.http
      .get<{ data: { total: number; recibos: ReciboAporte[] } }>(`${this.base}/tesoreria/recibos`, { params })
      .pipe(map(res => res.data));
  }

  obtenerUrlExcelRecibos(reciboId: number): string {
    return `${this.base}/recibos/${reciboId}/excel`;
  }

  obtenerUrlPdfRecibos(reciboId: number, tipo?: 'aportes' | 'caja'): string {
    const paramTipo = tipo ? `&tipo=${tipo}` : '';
    return `${this.base}/recibos/${reciboId}/pdf?print=true${paramTipo}`;
  }

  descargarExcelRecibo(reciboId: number): Observable<Blob> {
    return this.http.get(`${this.base}/recibos/${reciboId}/excel`, { responseType: 'blob' });
  }
}
