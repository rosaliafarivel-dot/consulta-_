import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

@Injectable({ providedIn: 'root' })
export class DataService {

  private readonly basePath = 'assets/data';

  constructor(private http: HttpClient) {}

  cargarJson<T>(archivo: string): Observable<T> {
    return this.http.get<T>(`${this.basePath}/${archivo}.json`);
  }

  cargarLista<T>(archivo: string, propiedad: string): Observable<T[]> {
    return this.cargarJson<Record<string, T[]>>(archivo).pipe(
      map(datos => datos[propiedad] ?? [])
    );
  }
}
