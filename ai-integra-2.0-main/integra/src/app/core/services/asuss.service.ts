import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

export interface IndicadorAsuss {
  id: number; nombre: string; valor: number; meta: number;
  unidad: string; tendencia: 'up' | 'down' | 'stable';
  categoria: string; descripcion: string;
  cumple: boolean;
}

export interface EventoAuditoria {
  id: number; fecha: string; hora: string; usuario: string;
  tipo: 'acceso' | 'modificacion' | 'eliminacion' | 'exportacion' | 'error';
  modulo: string; descripcion: string; resultado: 'exitoso' | 'fallido';
}

export interface Reporte {
  id: number; nombre: string; descripcion: string; categoria: string;
  formato: string; periodicidad: string; ultimaGeneracion: string;
}

@Injectable({ providedIn: 'root' })
export class AsussService {

  constructor(private http: HttpClient) {}

  listarIndicadores(): Observable<IndicadorAsuss[]> {
    return this.http.get<{ data: IndicadorAsuss[] }>(`${environment.apiUrl}/asuss/indicadores`).pipe(
      map(({ data }) => data)
    );
  }

  listarAuditoria(): Observable<EventoAuditoria[]> {
    return this.http.get<{ data: EventoAuditoria[] }>(`${environment.apiUrl}/asuss/auditoria`).pipe(
      map(({ data }) => data)
    );
  }

  listarReportes(): Observable<Reporte[]> {
    return this.http.get<{ data: Reporte[] }>(`${environment.apiUrl}/asuss/reportes`).pipe(
      map(({ data }) => data)
    );
  }
}
