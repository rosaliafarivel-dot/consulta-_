import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { MotivoInasistencia } from '../models/reserva.model';

export interface FiltroProductividad {
  medicoId?: number;
  especialidadId?: number;
  establecimientoId?: number;
}

export interface IndicadoresPeriodo {
  desde: string;
  hasta: string;
  diasEnRango: number;
  medicosActivos: number;
  capacidadInstalada: number;
  citasProgramadas: number;
  citasAtendidas: number;
  citasEnEspera: number;
  citasNoAsignadas: number;
  capacidadPerdidaPorAusencias: number;
  diasAusenciaMedica: number;
  inasistencias: number;
  tasaOcupacion: number;
  tasaInasistencia: number;
  impactoEconomico: number;
}

export interface ProductividadMedico {
  diasAusencia: number;
  capacidadPerdidaPorAusencias: number;
  medicoId: number;
  medico: string;
  especialidad: string;
  capacidadInstalada: number;
  atendidas: number;
  inasistencias: number;
  noAsignadas: number;
  tasaOcupacion: number;
}

export interface InasistenciaPorMotivo {
  motivo: MotivoInasistencia | 'sin_especificar';
  cantidad: number;
}

/**
 * Indicadores de gestión sobre capacidad instalada, productividad médica e
 * inasistencias. Calculados en el backend (Prisma) a partir de reservas,
 * médicos, especialidades y ausencias ya persistidas en Postgres.
 */
@Injectable({ providedIn: 'root' })
export class ProductividadService {

  constructor(private http: HttpClient) {}

  private parametros(desde: string, hasta: string, filtro?: FiltroProductividad): HttpParams {
    let params = new HttpParams().set('desde', desde).set('hasta', hasta);
    if (filtro?.medicoId) params = params.set('medicoId', filtro.medicoId);
    if (filtro?.especialidadId) params = params.set('especialidadId', filtro.especialidadId);
    if (filtro?.establecimientoId) params = params.set('establecimientoId', filtro.establecimientoId);
    return params;
  }

  capacidadInstalada(desde: string, hasta: string, filtro?: FiltroProductividad): Observable<number> {
    return this.http.get<{ data: number }>(`${environment.apiUrl}/productividad/capacidad-instalada`, {
      params: this.parametros(desde, hasta, filtro)
    }).pipe(map(({ data }) => data));
  }

  indicadoresPeriodo(desde: string, hasta: string, filtro?: FiltroProductividad): Observable<IndicadoresPeriodo> {
    return this.http.get<{ data: IndicadoresPeriodo }>(`${environment.apiUrl}/productividad/indicadores-periodo`, {
      params: this.parametros(desde, hasta, filtro)
    }).pipe(map(({ data }) => data));
  }

  productividadPorMedico(desde: string, hasta: string, filtro?: FiltroProductividad): Observable<ProductividadMedico[]> {
    return this.http.get<{ data: ProductividadMedico[] }>(`${environment.apiUrl}/productividad/por-medico`, {
      params: this.parametros(desde, hasta, filtro)
    }).pipe(map(({ data }) => data));
  }

  inasistenciasPorMotivo(desde: string, hasta: string, filtro?: FiltroProductividad): Observable<InasistenciaPorMotivo[]> {
    return this.http.get<{ data: InasistenciaPorMotivo[] }>(`${environment.apiUrl}/productividad/inasistencias-por-motivo`, {
      params: this.parametros(desde, hasta, filtro)
    }).pipe(map(({ data }) => data));
  }
}
