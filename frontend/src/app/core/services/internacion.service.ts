import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { Cama } from '../models/internacion.model';
import { PacienteObservacion } from './emergencia.service';

export interface HistorialCambio {
  fecha: string;
  hora: string;
  usuario: string;
  detalle: string;
}

export interface PacienteInternado {
  id: number;
  nombre: string;
  ci: string;
  asegurado?: string;
  beneficiario?: string;
  distrito?: string;
  edad: number;
  cama: string;
  servicio: string;
  medico: string;
  diagnostico: string;
  fechaIngreso: string;
  horaIngreso?: string;
  diasInternado: number;
  estado: 'activa' | 'pendiente_alta' | 'alta_medica' | 'alta_voluntaria' | 'traslado' | 'fallecido';
  fechaAlta?: string | null;
  diagnosticoEgreso?: string;
  observacionesCuaderno?: string;
}

export interface EvolucionRegistro {
  id: number;
  pacienteId: number;
  fecha: string;
  hora: string;
  medico: string;
  subjetivo: string;
  objetivo: string;
  plan: string;
}

export interface AsignacionDieta {
  id: number;
  nombre: string;
  cama: string;
  dieta: string;
  restricciones: string;
  desde: string;
  historial: HistorialCambio[];
}

export interface KardexItem {
  medicamento: string;
  dosis: string;
  via: string;
  manana: boolean;
  tarde: boolean;
  noche: boolean;
  observaciones: string;
  historial: HistorialCambio[];
}

export interface KardexPaciente {
  id: number;
  nombre: string;
  cama: string;
  diagnostico: string;
  medicamentos: KardexItem[];
}

export interface SolicitudAlta {
  id: number;
  nombre: string;
  ci: string;
  cama: string;
  medico: string;
  diagnostico: string;
  fechaIngreso: string;
  diasInternado: number;
  estadoAlta: 'pendiente' | 'procesada';
}

@Injectable({ providedIn: 'root' })
export class InternacionService {

  private readonly _camas = new BehaviorSubject<Cama[]>([]);
  private camasCargadas = false;

  private readonly _pacientesInternados = new BehaviorSubject<PacienteInternado[]>([]);
  private pacientesCargados = false;

  private readonly _dietas = new BehaviorSubject<AsignacionDieta[]>([]);
  private dietasCargadas = false;

  private readonly _kardex = new BehaviorSubject<KardexPaciente[]>([]);
  private kardexCargado = false;

  constructor(private http: HttpClient, private authService: AuthService) {}

  private usuarioActual(): string {
    const u = this.authService.obtenerUsuarioActual();
    return u ? `${u.srs_nombre} ${u.srs_apellido}` : 'Usuario del sistema';
  }

  listarCamas(): Observable<Cama[]> {
    if (this.camasCargadas) return this._camas.asObservable();
    this.camasCargadas = true;
    this.http.get<{ data: Cama[] }>(`${environment.apiUrl}/internacion/camas`).subscribe({
      next: ({ data }) => this._camas.next(data),
      error: () => (this.camasCargadas = false)
    });
    return this._camas.asObservable();
  }

  camasDisponibles(): Observable<Cama[]> {
    return this.listarCamas().pipe(map(lista => lista.filter(c => c.cms_estado === 'disponible')));
  }

  camasPorServicio(servicio: string): Observable<Cama[]> {
    return this.listarCamas().pipe(map(lista => lista.filter(c => c.cms_servicio === servicio)));
  }

  resumenOcupacion(): Observable<{ total: number; disponibles: number; ocupadas: number; mantenimiento: number }> {
    return this.listarCamas().pipe(
      map(camas => ({
        total: camas.length,
        disponibles: camas.filter(c => c.cms_estado === 'disponible').length,
        ocupadas: camas.filter(c => c.cms_estado === 'ocupada').length,
        mantenimiento: camas.filter(c => c.cms_estado === 'mantenimiento').length
      }))
    );
  }

  listarPacientesInternados(): Observable<PacienteInternado[]> {
    if (!this.pacientesCargados) {
      this.pacientesCargados = true;
      this.refrescarPacientes();
    }
    return this._pacientesInternados.asObservable();
  }

  actualizarDatosCuaderno(id: number, cambios: Partial<Pick<PacienteInternado, 'asegurado' | 'beneficiario' | 'distrito' | 'horaIngreso' | 'diagnosticoEgreso' | 'observacionesCuaderno'>>): Observable<PacienteInternado> {
    return this.http.patch<{ data: PacienteInternado }>(`${environment.apiUrl}/internacion/pacientes/${id}/cuaderno`, cambios).pipe(
      tap(({ data }) => this._pacientesInternados.next(this._pacientesInternados.value.map(p => p.id === id ? data : p))),
      map(({ data }) => data)
    );
  }

  private refrescarPacientes(): void {
    this.http.get<{ data: PacienteInternado[] }>(`${environment.apiUrl}/internacion/pacientes`).subscribe({
      next: ({ data }) => this._pacientesInternados.next(data),
      error: () => (this.pacientesCargados = false)
    });
  }

  /** Ocupa una cama disponible con un paciente proveniente de Observación (Emergencias). */
  crearInternacionDesdeEmergencia(paciente: PacienteObservacion, camaId: number): Observable<PacienteInternado> {
    return this.http.post<{ data: PacienteInternado }>(`${environment.apiUrl}/internacion/pacientes/desde-emergencia`, {
      nombre: paciente.nombre,
      ci: paciente.ci,
      medico: paciente.medico,
      diagnostico: paciente.diagnostico,
      camaId,
      // Vincula la internación con el registro de observación que la originó,
      // para que el backend cierre ese caso (dadoDeAlta) en vez de dejarlo huérfano.
      observacionId: paciente.id
    }).pipe(
      tap(() => {
        this.refrescarPacientes();
        if (this.camasCargadas) {
          this.http.get<{ data: Cama[] }>(`${environment.apiUrl}/internacion/camas`).subscribe(({ data }) => this._camas.next(data));
        }
      }),
      map(({ data }) => data)
    );
  }

  /** Crea una internación directa (no proveniente de Emergencias): ocupa la cama seleccionada. */
  crearIngresoDirecto(datos: { nombre: string; ci: string; asegurado?: string; beneficiario?: string; distrito?: string; fechaIngreso?: string; horaIngreso?: string; observacionesCuaderno?: string; edad: number; camaId: number; medico: string; diagnostico: string }): Observable<PacienteInternado> {
    return this.http.post<{ data: PacienteInternado }>(`${environment.apiUrl}/internacion/pacientes/ingreso-directo`, datos).pipe(
      tap(() => {
        this.refrescarPacientes();
        if (this.camasCargadas) {
          this.http.get<{ data: Cama[] }>(`${environment.apiUrl}/internacion/camas`).subscribe(({ data }) => this._camas.next(data));
        }
      }),
      map(({ data }) => data)
    );
  }

  listarEvoluciones(pacienteId: number): Observable<EvolucionRegistro[]> {
    return this.http.get<{ data: EvolucionRegistro[] }>(`${environment.apiUrl}/internacion/evoluciones?pacienteId=${pacienteId}`).pipe(
      map(({ data }) => data)
    );
  }

  /** Registra una evolución médica (nota SOAP) para un paciente internado. */
  crearEvolucion(datos: { pacienteId: number; medico: string; subjetivo: string; objetivo: string; plan: string }): Observable<EvolucionRegistro> {
    return this.http.post<{ data: EvolucionRegistro }>(`${environment.apiUrl}/internacion/evoluciones`, datos).pipe(
      map(({ data }) => data)
    );
  }

  listarDietas(): Observable<AsignacionDieta[]> {
    if (!this.dietasCargadas) {
      this.dietasCargadas = true;
      this.refrescarDietas();
    }
    return this._dietas.asObservable();
  }

  private refrescarDietas(): void {
    this.http.get<{ data: AsignacionDieta[] }>(`${environment.apiUrl}/internacion/dietas`).subscribe({
      next: ({ data }) => this._dietas.next(data),
      error: () => (this.dietasCargadas = false)
    });
  }

  actualizarDieta(id: number, cambios: { dieta?: string; restricciones?: string }): Observable<AsignacionDieta> {
    return this.http.patch<{ data: AsignacionDieta }>(`${environment.apiUrl}/internacion/dietas/${id}`, {
      ...cambios,
      usuario: this.usuarioActual()
    }).pipe(
      tap(() => this.refrescarDietas()),
      map(({ data }) => data)
    );
  }

  listarKardex(): Observable<KardexPaciente[]> {
    if (!this.kardexCargado) {
      this.kardexCargado = true;
      this.refrescarKardex();
    }
    return this._kardex.asObservable();
  }

  private refrescarKardex(): void {
    this.http.get<{ data: KardexPaciente[] }>(`${environment.apiUrl}/internacion/kardex`).subscribe({
      next: ({ data }) => this._kardex.next(data),
      error: () => (this.kardexCargado = false)
    });
  }

  actualizarKardexItem(pacienteId: number, medicamentoIndex: number, cambios: Partial<KardexItem>): Observable<KardexPaciente> {
    return this.http.patch<{ data: KardexPaciente }>(`${environment.apiUrl}/internacion/kardex/${pacienteId}/${medicamentoIndex}`, {
      cambios,
      usuario: this.usuarioActual()
    }).pipe(
      tap(() => this.refrescarKardex()),
      map(({ data }) => data)
    );
  }

  listarSolicitudesAlta(): Observable<SolicitudAlta[]> {
    return this.http.get<{ data: SolicitudAlta[] }>(`${environment.apiUrl}/internacion/solicitudes-alta`).pipe(
      map(({ data }) => data)
    );
  }

  /** Procesa una solicitud de alta: libera la cama y cierra la internación asociada. */
  procesarAlta(id: number, datos: { epicrisis: string; tipoAlta: string; condicionEgreso: string; indicaciones: string; diagnosticoEgreso?: string }): Observable<SolicitudAlta> {
    return this.http.patch<{ data: SolicitudAlta }>(`${environment.apiUrl}/internacion/solicitudes-alta/${id}/procesar`, datos).pipe(
      tap(() => {
        this.pacientesCargados = false;
        this.refrescarPacientes();
        this.pacientesCargados = true;
        this.camasCargadas = false;
        this.listarCamas();
      }),
      map(({ data }) => data)
    );
  }
}
