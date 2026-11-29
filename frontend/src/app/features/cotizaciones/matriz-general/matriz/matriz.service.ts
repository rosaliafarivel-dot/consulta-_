import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { environment } from '../../../../../environments/environment';
import { ConsultaMatriz, DetalleMatriz, FiltrosMatriz } from './matriz.model';

@Injectable({ providedIn: 'root' })
export class MatrizService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/cotizaciones/matriz-general`;
  private parametros(f: FiltrosMatriz): HttpParams {
    let params = new HttpParams();
    Object.entries(f).forEach(([k, v]) => { if (v !== undefined && v !== '') params = params.set(k, String(v)); });
    return params;
  }
  listar(f: FiltrosMatriz) {
    return this.http.get<{ data: ConsultaMatriz }>(this.base, { params: this.parametros(f) }).pipe(timeout(30000), map(r => r.data));
  }
  detalle(id: number, f: FiltrosMatriz) {
    return this.http.get<{ data: DetalleMatriz }>(`${this.base}/empresas/${id}`, { params: this.parametros(f) }).pipe(timeout(30000), map(r => r.data));
  }
  imprimir(f: FiltrosMatriz) {
    return this.http.get(`${this.base}/imprimir`, { params: this.parametros(f), responseType: 'blob' }).pipe(timeout(180000));
  }
}
