import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { environment } from '../../../../../environments/environment';
import { ConsultaIngresos, FiltrosIngresos } from './estado-ingresos.model';

@Injectable({ providedIn: 'root' })
export class EstadoIngresosService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/cotizaciones/estado-ingresos`;
  private parametros(filtros: FiltrosIngresos): HttpParams {
    let params = new HttpParams();
    Object.entries(filtros).forEach(([k, v]) => { if (v !== '' && v !== undefined) params = params.set(k, String(v)); });
    return params;
  }
  listar(filtros: FiltrosIngresos) {
    return this.http.get<{ data: ConsultaIngresos }>(this.base, { params: this.parametros(filtros) })
      .pipe(timeout(20000), map(r => r.data));
  }
  imprimir(filtros: FiltrosIngresos) {
    return this.http.get(`${this.base}/imprimir`, { params: this.parametros(filtros), responseType: 'blob' })
      .pipe(timeout(120000));
  }
  vistaPrevia(filtros: FiltrosIngresos) {
    return this.http.get(`${this.base}/vista-previa`, { params: this.parametros(filtros), responseType: 'blob' })
      .pipe(timeout(120000));
  }
}
