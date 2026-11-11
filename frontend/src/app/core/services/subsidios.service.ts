import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
@Injectable({ providedIn: 'root' })
export class SubsidiosService {
  private base = environment.apiUrl;
  constructor(private http: HttpClient) {}
  formularios(): Observable<any[]> { return this.http.get<{data:any[]}>(`${this.base}/formularios`).pipe(map(r=>r.data)); }
  cargarFormularios(serie: string, desde: number, hasta: number): Observable<any> { return this.http.post<{data:any}>(`${this.base}/formularios/cargar`, {serie, desde, hasta}).pipe(map(r=>r.data)); }
  lotes(): Observable<any[]> { return this.http.get<{data:any[]}>(`${this.base}/lotes-desvinculacion`).pipe(map(r=>r.data)); }
  crearLote(datos: any): Observable<any> { return this.http.post<{data:any}>(`${this.base}/lotes-desvinculacion`, datos).pipe(map(r=>r.data)); }
  reconocimientos(): Observable<any[]> { return this.http.get<{data:any[]}>(`${this.base}/incapacidades/reconocimientos/lista`).pipe(map(r=>r.data)); }
}
