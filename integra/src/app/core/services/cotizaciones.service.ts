import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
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
        params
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
}
