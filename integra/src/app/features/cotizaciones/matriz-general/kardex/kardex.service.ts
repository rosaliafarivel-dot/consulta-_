import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, timeout } from 'rxjs/operators';
import { environment } from '../../../../../environments/environment';
import { ConsultaKardex, FiltrosKardex, OpcionEmpresaKardex } from './kardex.model';

@Injectable({ providedIn: 'root' })
export class KardexService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/cotizaciones/kardex`;
  private parametros(f: FiltrosKardex): HttpParams {
    let params = new HttpParams();
    Object.entries(f).forEach(([k, v]) => { if (v !== undefined) params = params.set(k, String(v)); });
    return params;
  }
  empresas(q: string) {
    return this.http.get<{ data: OpcionEmpresaKardex[] }>(`${this.base}/empresas`, { params: { q } }).pipe(timeout(15000), map(r => r.data));
  }
  listar(f: FiltrosKardex) {
    return this.http.get<{ data: ConsultaKardex }>(this.base, { params: this.parametros(f) }).pipe(timeout(20000), map(r => r.data));
  }
  imprimir(f: FiltrosKardex) {
    return this.http.get(`${this.base}/imprimir`, { params: this.parametros(f), responseType: 'blob' }).pipe(timeout(120000));
  }
}
