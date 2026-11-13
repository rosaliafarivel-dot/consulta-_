import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface FormularioFisico {
  serie: string;
  numero: number;
  estado: string;
  medico: string | null;
  establecimiento: string | null;
}

export interface LoteDesvinculacion {
  numero: string;
  estado: string;
  empresa?: { razonSocial: string };
  detalles: { id: number }[];
}

export interface ReconocimientoSubsidio {
  numero: string;
  estado: string;
  empresa?: { razonSocial: string } | null;
  montoSolicitado: number | string;
}

interface DatosLote {
  empresaId: number;
  causalPorDefecto: string;
  fechaPorDefecto: string;
}

@Injectable({ providedIn: 'root' })
export class SubsidiosService {
  private readonly base = environment.apiUrl;
  constructor(private http: HttpClient) {}

  formularios(): Observable<FormularioFisico[]> {
    return this.http.get<{ data: FormularioFisico[] }>(`${this.base}/formularios`).pipe(map(r => r.data));
  }

  cargarFormularios(serie: string, desde: number, hasta: number): Observable<{ creados: number; existentes: number }> {
    return this.http.post<{ data: { creados: number; existentes: number } }>(
      `${this.base}/formularios/cargar`, { serie, desde, hasta }
    ).pipe(map(r => r.data));
  }

  lotes(): Observable<LoteDesvinculacion[]> {
    return this.http.get<{ data: LoteDesvinculacion[] }>(`${this.base}/lotes-desvinculacion`).pipe(map(r => r.data));
  }

  crearLote(datos: DatosLote): Observable<LoteDesvinculacion> {
    return this.http.post<{ data: LoteDesvinculacion }>(`${this.base}/lotes-desvinculacion`, datos).pipe(map(r => r.data));
  }

  reconocimientos(): Observable<ReconocimientoSubsidio[]> {
    return this.http.get<{ data: ReconocimientoSubsidio[] }>(`${this.base}/incapacidades/reconocimientos/lista`).pipe(map(r => r.data));
  }
}
