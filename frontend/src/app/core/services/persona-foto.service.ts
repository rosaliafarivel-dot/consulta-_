import { Injectable } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';

/** Foto de carnet de una persona. Vive en el servidor, una por persona. */
@Injectable({ providedIn: 'root' })
export class PersonaFotoService {

  constructor(private http: HttpClient) {}

  private url(personaId: number): string {
    return `${environment.apiUrl}/personas/${personaId}/foto`;
  }

  /** La imagen, o null si la persona no tiene (404). Cualquier otro error se propaga. */
  obtener(personaId: number): Observable<Blob | null> {
    return this.http.get(this.url(personaId), { responseType: 'blob' }).pipe(
      catchError((err: HttpErrorResponse) => (err.status === 404 ? of(null) : this.propagar(err)))
    );
  }

  subir(personaId: number, foto: Blob): Observable<void> {
    const formulario = new FormData();
    formulario.append('file', foto, 'foto.jpg');
    return this.http.put(this.url(personaId), formulario).pipe(map(() => undefined));
  }

  eliminar(personaId: number): Observable<void> {
    return this.http.delete(this.url(personaId)).pipe(map(() => undefined));
  }

  private propagar(err: HttpErrorResponse): Observable<never> {
    throw err;
  }
}
