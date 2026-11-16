import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Paciente } from '../models/persona.model';

export interface PacienteTriaje {
  id: number;
  nombre: string;
  ci: string;
  edad: number;
  genero: 'M' | 'F';
  nivel: 'I' | 'II' | 'III' | 'IV' | 'V';
  color: 'rojo' | 'naranja' | 'amarillo' | 'verde' | 'azul';
  motivo: string;
  fechaIngreso?: string | null;
  horaIngreso: string;
  estado: 'espera' | 'en_atencion' | 'observacion' | 'derivado' | 'alta';
  urgente: boolean;
  procedimientos?: string;
  diagnosticoId?: number;
  observaciones?: string;
  estadoEgreso?: string;
}

export interface EventoEvolucion {
  fecha: string;
  estadoAnterior: PacienteObservacion['estado'] | null;
  estadoNuevo: PacienteObservacion['estado'];
  nota: string;
}

export interface PacienteObservacion {
  id: number;
  triajeId?: number | null;
  nombre: string;
  ci: string;
  cama: string;
  diagnostico: string;
  horaIngreso: string;
  fechaIngreso?: string | null;
  medico: string;
  estado: 'estable' | 'critico' | 'mejorando';
  horasEnObservacion: number;
  historial: EventoEvolucion[];
  dadoDeAlta: boolean;
  fechaAlta?: string;
}

export interface RecursoEmergencia {
  id: number;
  nombre: string;
  categoria: 'camilla' | 'equipo';
  disponible: number;
  total: number;
  unidad: string;
}

/**
 * Estado de emergencias respaldado por el backend (tablas triaje/pacientes_observacion/
 * recursos_emergencia), cacheado en memoria y refrescado tras cada mutación.
 */
@Injectable({ providedIn: 'root' })
export class EmergenciaService {

  private readonly _triaje = new BehaviorSubject<PacienteTriaje[]>([]);
  readonly triaje$: Observable<PacienteTriaje[]> = this._triaje.asObservable();
  private triajeCargado = false;

  private readonly _observacion = new BehaviorSubject<PacienteObservacion[]>([]);
  readonly observacion$: Observable<PacienteObservacion[]> = this._observacion.asObservable();
  private observacionCargada = false;

  private readonly _recursos = new BehaviorSubject<RecursoEmergencia[]>([]);
  readonly recursos$: Observable<RecursoEmergencia[]> = this._recursos.asObservable();

  constructor(private http: HttpClient) {}

  listarTriaje(): Observable<PacienteTriaje[]> {
    if (!this.triajeCargado) {
      this.triajeCargado = true;
      this.refrescarTriaje();
    }
    return this.triaje$;
  }

  private refrescarTriaje(): void {
    this.http.get<{ data: PacienteTriaje[] }>(`${environment.apiUrl}/emergencias/triaje`).subscribe({
      next: ({ data }) => this._triaje.next(data),
      error: () => (this.triajeCargado = false)
    });
  }

  listarObservacion(): Observable<PacienteObservacion[]> {
    if (!this.observacionCargada) {
      this.observacionCargada = true;
      this.refrescarObservacion();
    }
    return this.observacion$;
  }

  private refrescarObservacion(): void {
    this.http.get<{ data: PacienteObservacion[] }>(`${environment.apiUrl}/emergencias/observacion`).subscribe({
      next: ({ data }) => this._observacion.next(data),
      error: () => (this.observacionCargada = false)
    });
  }

  listarRecursos(): Observable<RecursoEmergencia[]> {
    this.consultarRecursos().subscribe();
    return this.recursos$;
  }

  consultarRecursos(): Observable<RecursoEmergencia[]> {
    return this.http.get<{ data: RecursoEmergencia[] }>(`${environment.apiUrl}/emergencias/recursos`).pipe(
      map(({ data }) => data),
      tap(data => this._recursos.next(data))
    );
  }

  /** Registra un triaje completo capturado directamente por el personal (nivel/color/motivo/urgencia ya evaluados). */
  crearTriajeManual(datos: { nombre: string; ci: string; edad: number; genero: 'M' | 'F'; motivo: string; nivel: string; color: string; urgente: boolean }): Observable<PacienteTriaje> {
    return this.http.post<{ data: PacienteTriaje }>(`${environment.apiUrl}/emergencias/triaje/manual`, datos).pipe(
      tap(() => this.refrescarTriaje()),
      map(({ data }) => data)
    );
  }

  /** Registra el ingreso de un paciente del padrón a emergencias como nuevo caso de triaje pendiente. */
  registrarIngreso(paciente: Paciente): Observable<PacienteTriaje> {
    return this.http.post<{ data: PacienteTriaje }>(`${environment.apiUrl}/emergencias/triaje`, {
      numeroDocumento: paciente.numeroDocumento,
      nombres: paciente.nombres,
      primerApellido: paciente.primerApellido,
      segundoApellido: paciente.segundoApellido,
      fechaNacimiento: paciente.fechaNacimiento,
      sexo: paciente.sexo
    }).pipe(
      tap(() => this.refrescarTriaje()),
      map(({ data }) => data)
    );
  }

  /** Transiciona un triaje en espera a 'en_atencion' para que aparezca en la pantalla de Atención. */
  iniciarAtencion(triajeId: number): Observable<PacienteTriaje> {
    return this.http.patch<{ data: PacienteTriaje }>(`${environment.apiUrl}/emergencias/triaje/${triajeId}/iniciar-atencion`, {}).pipe(
      tap(() => this.refrescarTriaje()),
      map(({ data }) => data)
    );
  }

  /** Registra la nota clínica de atención y cierra el ciclo de triaje (alta o derivación). */
  registrarAtencion(triajeId: number, datos: { motivo: string; procedimientos: string; diagnosticoId: number | null; estadoEgreso: string; observaciones: string }): Observable<PacienteTriaje> {
    return this.http.patch<{ data: PacienteTriaje }>(`${environment.apiUrl}/emergencias/triaje/${triajeId}/atencion`, datos).pipe(
      tap(() => this.refrescarTriaje()),
      map(({ data }) => data)
    );
  }

  /** Cambia el estado de un paciente en observación y agrega el evento al historial. */
  actualizarEstadoObservacion(id: number, nuevoEstado: PacienteObservacion['estado'], nota: string): Observable<PacienteObservacion> {
    return this.http.patch<{ data: PacienteObservacion }>(`${environment.apiUrl}/emergencias/observacion/${id}/estado`, { estado: nuevoEstado, nota }).pipe(
      tap(() => this.refrescarObservacion()),
      map(({ data }) => data)
    );
  }

  /** Da de alta definitiva (sin internación) a un paciente en observación. */
  darDeAlta(id: number, nota: string): Observable<PacienteObservacion> {
    return this.http.patch<{ data: PacienteObservacion }>(`${environment.apiUrl}/emergencias/observacion/${id}/alta`, { nota }).pipe(
      tap(() => this.refrescarObservacion()),
      map(({ data }) => data)
    );
  }

  /** Mueve un paciente de Triaje a Observación (crea el registro real, cierra el triaje). */
  moverAObservacion(triajeId: number, cama: string, medico: string): Observable<PacienteObservacion> {
    return this.http.post<{ data: PacienteObservacion }>(`${environment.apiUrl}/emergencias/triaje/${triajeId}/observacion`, { cama, medico }).pipe(
      tap(() => { this.refrescarTriaje(); this.refrescarObservacion(); }),
      map(({ data }) => data)
    );
  }
}
