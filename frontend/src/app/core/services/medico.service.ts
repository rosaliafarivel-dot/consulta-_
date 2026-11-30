import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Medico, Especialidad, Consultorio, Establecimiento, Enfermera } from '../models/medico.model';

/** Orden alfabético en español: los catálogos tienen tildes (Pediatría, Cirugía). */
const porNombre = (a: string, b: string): number =>
  a.localeCompare(b, 'es', { sensitivity: 'base' });

@Injectable({ providedIn: 'root' })
export class MedicoService {

  constructor(private http: HttpClient) {}

  listarMedicos(): Observable<Medico[]> {
    return this.http.get<{ data: Medico[] }>(`${environment.apiUrl}/medicos`).pipe(
      map(({ data }) => data
        .filter(m => m.mdc_estado === 'activo')
        .sort((a, b) => porNombre(a.mdc_apellido_paterno, b.mdc_apellido_paterno)))
    );
  }

  listarTodosMedicos(): Observable<Medico[]> {
    return this.http.get<{ data: Medico[] }>(`${environment.apiUrl}/medicos`).pipe(
      map(({ data }) => [...data].sort((a, b) => porNombre(a.mdc_apellido_paterno, b.mdc_apellido_paterno)))
    );
  }

  listarEnfermeras(): Observable<Enfermera[]> {
    return this.http.get<{ data: Enfermera[] }>(`${environment.apiUrl}/enfermeras`).pipe(
      map(({ data }) => [...data].sort((a, b) => porNombre(a.enf_apellido_paterno, b.enf_apellido_paterno)))
    );
  }

  crearMedico(datos: Partial<Medico>): Observable<Medico> {
    return this.http.post<{ data: Medico }>(`${environment.apiUrl}/medicos`, datos).pipe(map(({ data }) => data));
  }

  actualizarMedico(id: number, datos: Partial<Medico>): Observable<Medico> {
    return this.http.put<{ data: Medico }>(`${environment.apiUrl}/medicos/${id}`, datos).pipe(map(({ data }) => data));
  }

  crearEnfermera(datos: Partial<Enfermera>): Observable<Enfermera> {
    return this.http.post<{ data: Enfermera }>(`${environment.apiUrl}/enfermeras`, datos).pipe(map(({ data }) => data));
  }

  actualizarEnfermera(id: number, datos: Partial<Enfermera>): Observable<Enfermera> {
    return this.http.put<{ data: Enfermera }>(`${environment.apiUrl}/enfermeras/${id}`, datos).pipe(map(({ data }) => data));
  }

  buscarPorCi(ci: string): Observable<Medico | undefined> {
    return this.listarMedicos().pipe(
      map(lista => lista.find(m => m.mdc_ci === ci))
    );
  }

  medicosPorEspecialidad(especialidadId: number): Observable<Medico[]> {
    return this.listarMedicos().pipe(
      map(lista => lista.filter(m => m.mdc_especialidad_id === especialidadId))
    );
  }

  /**
   * Punto único del que salen todos los selectores de especialidad del sistema:
   * ordenar acá evita repetir el sort en cada pantalla.
   */
  listarEspecialidades(): Observable<Especialidad[]> {
    return this.http.get<{ data: Especialidad[] }>(`${environment.apiUrl}/especialidades`).pipe(
      map(({ data }) => data
        .filter(e => e.spc_activa)
        .sort((a, b) => porNombre(a.spc_nombre, b.spc_nombre)))
    );
  }

  crearEspecialidad(datos: Omit<Especialidad, 'spc_id'>): Observable<Especialidad> {
    return this.http.post<{ data: Especialidad }>(`${environment.apiUrl}/especialidades`, datos).pipe(
      map(({ data }) => data)
    );
  }

  actualizarEspecialidad(id: number, datos: Partial<Especialidad>): Observable<Especialidad> {
    return this.http.put<{ data: Especialidad }>(`${environment.apiUrl}/especialidades/${id}`, datos).pipe(
      map(({ data }) => data)
    );
  }

  listarEstablecimientos(): Observable<Establecimiento[]> {
    return this.http.get<{ data: Establecimiento[] }>(`${environment.apiUrl}/establecimientos`).pipe(
      map(({ data }) => data
        .filter(e => e.stb_estado === 'activo')
        .sort((a, b) => porNombre(a.stb_nombre, b.stb_nombre)))
    );
  }

  listarConsultorios(): Observable<Consultorio[]> {
    return this.http.get<{ data: Consultorio[] }>(`${environment.apiUrl}/consultorios`).pipe(
      map(({ data }) => data
        .filter(c => c.cns_activo)
        .sort((a, b) => porNombre(a.cns_nombre, b.cns_nombre)))
    );
  }

  consultoriosPorEspecialidad(especialidadId: number): Observable<Consultorio[]> {
    return this.listarConsultorios().pipe(
      map(lista => lista.filter(c => c.cns_especialidad_id === especialidadId))
    );
  }

  crearConsultorio(datos: Omit<Consultorio, 'cns_id'>): Observable<Consultorio> {
    return this.http.post<{ data: Consultorio }>(`${environment.apiUrl}/consultorios`, datos).pipe(
      map(({ data }) => data)
    );
  }
}
