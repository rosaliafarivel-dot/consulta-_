import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Vacuna, AplicacionVacuna } from '../models/vacuna.model';

@Injectable({ providedIn: 'root' })
export class VacunacionService {

  constructor(private http: HttpClient) {}

  listarCatalogo(): Observable<Vacuna[]> {
    return this.http.get<{ data: Vacuna[] }>(`${environment.apiUrl}/vacunacion/catalogo`).pipe(
      map(({ data }) => data)
    );
  }

  crearVacuna(datos: Partial<Vacuna>): Observable<Vacuna> {
    return this.http.post<{ data: Vacuna }>(`${environment.apiUrl}/vacunacion/catalogo`, {
      nombre: datos.vac_nombre,
      fabricante: datos.vac_fabricante,
      enfermedadPrevenida: datos.vac_enfermedad_prevenida,
      dosisRequeridas: datos.vac_dosis_requeridas,
    }).pipe(
      map(({ data }) => data)
    );
  }

  actualizarVacuna(id: number, datos: Partial<Vacuna>): Observable<Vacuna> {
    const body: Record<string, unknown> = {};
    if (datos.vac_nombre !== undefined) body['nombre'] = datos.vac_nombre;
    if (datos.vac_fabricante !== undefined) body['fabricante'] = datos.vac_fabricante;
    if (datos.vac_enfermedad_prevenida !== undefined) body['enfermedadPrevenida'] = datos.vac_enfermedad_prevenida;
    if (datos.vac_dosis_requeridas !== undefined) body['dosisRequeridas'] = datos.vac_dosis_requeridas;
    if (datos.vac_estado !== undefined) body['estado'] = datos.vac_estado;
    return this.http.put<{ data: Vacuna }>(`${environment.apiUrl}/vacunacion/catalogo/${id}`, body).pipe(
      map(({ data }) => data)
    );
  }

  listarAplicaciones(ci?: string): Observable<AplicacionVacuna[]> {
    const url = ci
      ? `${environment.apiUrl}/vacunacion/aplicaciones?ci=${encodeURIComponent(ci)}`
      : `${environment.apiUrl}/vacunacion/aplicaciones`;
    return this.http.get<{ data: AplicacionVacuna[] }>(url).pipe(
      map(({ data }) => data)
    );
  }

  registrarAplicacion(datos: {
    aseguradoId?: number | null; ci: string; paciente: string; vacunaId: number;
    dosisNumero: number; fechaAplicacion: string; lote: string;
    sitioAplicacion?: string | null; establecimientoId?: number | null; aplicadoPor: string;
  }): Observable<AplicacionVacuna> {
    return this.http.post<{ data: AplicacionVacuna }>(`${environment.apiUrl}/vacunacion/aplicaciones`, datos).pipe(
      map(({ data }) => data)
    );
  }

  anularAplicacion(id: number): Observable<AplicacionVacuna> {
    return this.http.patch<{ data: AplicacionVacuna }>(`${environment.apiUrl}/vacunacion/aplicaciones/${id}/anular`, {}).pipe(
      map(({ data }) => data)
    );
  }
}
