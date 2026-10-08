import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class CensoEnfermeriaService {
  private readonly url = `${environment.apiUrl}/enfermeria/censo`;
  constructor(private http: HttpClient) {}
  private data<T>(r: Observable<{data:T}>): Observable<T> { return r.pipe(map(x => x.data)); }
  obtener(fecha: string): Observable<any> { return this.data(this.http.get<{data:any}>(this.url, { params: { fecha } })); }
  actualizarFicha(id: number, datos: any): Observable<any> { return this.data(this.http.patch<{data:any}>(`${this.url}/pacientes/${id}`, datos)); }
  movimiento(datos: any): Observable<any> { return this.data(this.http.post<{data:any}>(`${this.url}/movimientos`, datos)); }
  cerrar(fecha: string): Observable<any> { return this.data(this.http.post<{data:any}>(`${this.url}/cierres`, { fecha })); }
  cierres(fecha: string): Observable<any[]> { return this.data(this.http.get<{data:any[]}>(`${this.url}/cierres`, { params: { fecha } })); }
}
