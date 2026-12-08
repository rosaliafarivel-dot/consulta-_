import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../../environments/environment';

export type ValoresPlanilla = Record<string, string | number | null>;
export type VistaResultadosPlanilla = 'observaciones' | 'validadas' | 'historial';

export interface BorradorPlanilla {
  id: string;
  periodo: string;
  nombreArchivo: string;
  estado: string;
  formato?: string;
  version: number;
  actualizadoEn: string;
}

export interface ConvalidacionPortal {
  id?: string; version?: number; periodo?: string; estado: string; mensaje: string;
  formato?: string;
  metadatos?: Record<string, any> | null;
  nombreArchivo?: string; fechaConvalidacion?: string;
  resumen?: FichaPlanilla['resumen'];
  observaciones?: ObservacionPlanilla[];
  totales?: {
    totalTrabajadores: number;
    totalHaberBasico: number;
    totalBonoAntiguedad?: number;
    totalOtrosIngresos?: number;
    totalGanadoGlobal: number;
    totalRcIva?: number;
    totalAfp?: number;
    totalOtrosDescuentos?: number;
    totalDescuentos?: number;
    totalLiquidoPagable?: number;
  } | null;
  trabajadores: import('./portal-empleador.page').TrabajadorGrilla[];
}

export interface FichaPlanilla extends BorradorPlanilla {
  registrosArchivo: number;
  tamanoArchivo: number;
  metadatos?: Record<string, any> | null;
  resumen: {
    declaradas: number; validadas: number; incorrectas: number; omitidas: number;
    duplicadas: number; observaciones: number; subsanadas: number; avance: number;
  };
}

export interface ObservacionPlanilla {
  id: string;
  registroId: string;
  codigo: string;
  etiqueta: string;
  hoja: string | null;
  fila: number | null;
  celda: string | null;
  documento: string | number;
  nombre: string;
  oficial: string | null;
  detalle: string;
  accion: string;
  estado: string;
}

export interface FilaPlanilla {
  id: string;
  datos: ValoresPlanilla;
  hoja: string | null;
  fila: number | null;
  subsanada: boolean;
  validada: boolean;
}

export interface EventoPlanilla {
  id: string;
  actor: string;
  accion: string;
  version: number;
  creadoEn: string;
  cambios: { id: string; retirado: boolean; campos: string[] }[];
  resueltas: number;
  estados: string[];
}

export interface RegistroSubsanable {
  id: string;
  datos: ValoresPlanilla;
  campos: string[];
  omitida: boolean;
}

export interface Resultados<P> {
  items: P[];
  total: number;
  pagina: number;
  tamano: number;
}

@Injectable({ providedIn: 'root' })
export class ValidacionPlanillasService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/portal-empleador/validacion-planillas`;
  periodo(periodo: string): Observable<ConvalidacionPortal> {
    return this.http.get<{ data: ConvalidacionPortal }>(`${this.base}/periodo/${periodo}`).pipe(map(r => r.data));
  }

  listado(pagina: number): Observable<Resultados<BorradorPlanilla>> {
    return this.http.get<{ data: Resultados<BorradorPlanilla> }>(this.base, { params: { pagina } }).pipe(map(r => r.data));
  }

  campos(): Observable<Record<string, string>> {
    return this.http.get<{ data: Record<string, string> }>(`${this.base}/campos`).pipe(map(r => r.data));
  }

  ficha(id: string): Observable<FichaPlanilla> {
    return this.http.get<{ data: FichaPlanilla }>(`${this.base}/${id}`).pipe(map(r => r.data));
  }

  crear(periodo: string, archivo: File): Observable<HttpEvent<{ data: FichaPlanilla }>> {
    const cuerpo = new FormData();
    cuerpo.append('periodo', periodo);
    cuerpo.append('nombre', archivo.name);
    cuerpo.append('archivo', archivo);
    return this.http.post<{ data: FichaPlanilla }>(this.base, cuerpo, { observe: 'events', reportProgress: true });
  }

  resultados<T>(id: string, consulta: {
    vista: VistaResultadosPlanilla; filtro: string; buscar: string; orden: string; pagina: number;
  }): Observable<Resultados<T>> {
    return this.http.get<{ data: Resultados<T> }>(`${this.base}/${id}/resultados`, { params: consulta }).pipe(map(r => r.data));
  }

  registro(id: string, registroId: string): Observable<RegistroSubsanable> {
    return this.http.get<{ data: RegistroSubsanable }>(`${this.base}/${id}/registros/${encodeURIComponent(registroId)}`).pipe(map(r => r.data));
  }

  corregir(id: string, registroId: string, version: number, datos: ValoresPlanilla, retirar = false): Observable<FichaPlanilla> {
    return this.http.patch<{ data: FichaPlanilla }>(`${this.base}/${id}/registros/${encodeURIComponent(registroId)}`,
      { version, datos, retirar }).pipe(map(r => r.data));
  }

  subsanar(id: string, version: number, archivo: File): Observable<HttpEvent<{ data: FichaPlanilla }>> {
    const cuerpo = new FormData();
    cuerpo.append('version', String(version));
    cuerpo.append('archivo', archivo);
    return this.http.post<{ data: FichaPlanilla }>(`${this.base}/${id}/subsanacion`, cuerpo, { observe: 'events', reportProgress: true });
  }

  revalidar(id: string, version: number): Observable<FichaPlanilla> {
    return this.http.post<{ data: FichaPlanilla }>(`${this.base}/${id}/revalidar`, { version }).pipe(map(r => r.data));
  }

  excel(id?: string, periodo?: string): Observable<Blob> {
    if (id) return this.http.get(`${this.base}/${id}/subsanacion`, { responseType: 'blob' });
    return this.http.get(`${this.base}/plantilla`, {
      responseType: 'blob',
      params: periodo ? { periodo } : undefined,
    });
  }

  exportarSigep(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/${id}/excel`, { responseType: 'blob' });
  }
}
