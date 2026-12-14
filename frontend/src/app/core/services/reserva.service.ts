import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, ReplaySubject } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Reserva, MotivoInasistencia, MotivoNoAsignada, ModalidadCita } from '../models/reserva.model';

/**
 * Datos para crear una reserva contra un bloque de `PlanificacionMedica` real (ver
 * `PlanificacionService`) — reemplaza el esquema anterior de fecha/hora/turno libres,
 * ya que ahora la hora debe caer dentro de un bloque de agenda planificado.
 */
export interface DatosNuevaReserva {
  personaId?: number;
  ci: string;
  planificacionId: number;
  hora: string;
  modalidad: ModalidadCita;
  observaciones?: string;
}

@Injectable({ providedIn: 'root' })
export class ReservaService {

  /** Caché en memoria de las reservas, cargada desde el backend y refrescada tras cada mutación. */
  private _reservas$: ReplaySubject<Reserva[]> | null = null;

  constructor(private http: HttpClient) {}

  listarReservas(): Observable<Reserva[]> {
    if (!this._reservas$) {
      this._reservas$ = new ReplaySubject<Reserva[]>(1);
      this.refrescar();
    }
    return this._reservas$.asObservable();
  }

  private refrescar(): void {
    this.http.get<{ data: Reserva[] }>(`${environment.apiUrl}/reservas`).subscribe({
      next: ({ data }) => this._reservas$!.next(data),
      // Si falla, no dejamos la caché atascada: la próxima llamada a listarReservas() reintenta.
      error: () => (this._reservas$ = null)
    });
  }

  /** Crea una reserva real en el backend y refresca la caché local. */
  crear(datos: DatosNuevaReserva): Observable<Reserva> {
    return this.http.post<{ data: Reserva }>(`${environment.apiUrl}/reservas`, datos).pipe(
      map(({ data }) => data),
      tap(() => this._reservas$ && this.refrescar())
    );
  }

  /**
   * Cambia el estado de una reserva (p.ej. al completar la consulta del paciente,
   * o al registrar una inasistencia con su motivo). El motivo de inasistencia solo se conserva
   * si el nuevo estado es 'no_asistio'; el motivo de no-asignación solo si es 'cancelada'.
   */
  actualizarEstado(
    reservaId: number,
    estado: Reserva['rsr_estado'],
    detalle?: { motivoInasistencia?: MotivoInasistencia; motivoNoAsignada?: MotivoNoAsignada }
  ): Observable<void> {
    return this.http.patch<void>(`${environment.apiUrl}/reservas/${reservaId}/estado`, {
      estado,
      motivoInasistencia: detalle?.motivoInasistencia,
      motivoNoAsignada: detalle?.motivoNoAsignada
    }).pipe(
      map(() => undefined),
      // Sin caché creada (p.ej. el cambio se hizo desde el calendario, que no la usa) no hay nada que
      // refrescar: `refrescar()` escribe en `_reservas$` y fallaría con TypeError si fuera null.
      tap(() => this._reservas$ && this.refrescar())
    );
  }

  /**
   * Reservas de un rango de fechas (ambos extremos incluidos), directo del backend y
   * sin pasar por la caché: el calendario pide solo el mes o la semana que muestra.
   */
  reservasEnRango(
    desde: string,
    hasta: string,
    filtros?: { especialidadId?: number | 'TODAS' | null; estado?: Reserva['rsr_estado'] | string }
  ): Observable<Reserva[]> {
    let params = new HttpParams().set('desde', desde).set('hasta', hasta);
    if (filtros?.especialidadId && filtros.especialidadId !== 'TODAS') {
      params = params.set('especialidadId', String(filtros.especialidadId));
    }
    if (filtros?.estado) {
      params = params.set('estado', filtros.estado);
    }
    return this.http.get<{ data: Reserva[] }>(`${environment.apiUrl}/reservas`, { params }).pipe(
      map(({ data }) => data)
    );
  }

  /**
   * Mueve una reserva pendiente o confirmada a otro bloque planificado y/u otra hora.
   * El backend toma el cupo del bloque nuevo y libera el del anterior de forma atómica.
   */
  reprogramar(reservaId: number, planificacionId: number, hora: string): Observable<Reserva> {
    return this.http.patch<{ data: Reserva }>(`${environment.apiUrl}/reservas/${reservaId}/reprogramar`, {
      planificacionId, hora
    }).pipe(
      map(({ data }) => data),
      tap(() => this._reservas$ && this.refrescar())
    );
  }

  reservasPorFecha(fecha: string): Observable<Reserva[]> {
    return this.listarReservas().pipe(
      map(lista => lista.filter(r => r.rsr_fecha === fecha))
    );
  }

  reservasPorMedico(medicoId: number): Observable<Reserva[]> {
    return this.listarReservas().pipe(
      map(lista => lista.filter(r => r.rsr_medico_id === medicoId))
    );
  }

  reservasPorPaciente(personaId: number): Observable<Reserva[]> {
    return this.listarReservas().pipe(
      map(lista => lista.filter(r => r.rsr_persona_id === personaId))
    );
  }

  private fechaLocalHoy(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Reservas de hoy que aún no fueron atendidas (creadas ya en 'confirmada', ver reservas.service.js). */
  reservasPendientesHoy(): Observable<Reserva[]> {
    const hoy = this.fechaLocalHoy();
    return this.reservasEnRango(hoy, hoy).pipe(
      map(lista => lista.filter(r => r.rsr_estado === 'confirmada' || r.rsr_estado === 'pendiente'))
    );
  }

  invalidarCache(): void {
    if (this._reservas$) this.refrescar();
  }

  /** Busca la reserva de hoy (confirmada, aún no atendida) para un asegurado, si existe. */
  reservaDeHoyPorPaciente(personaId: number): Observable<Reserva | undefined> {
    const hoy = this.fechaLocalHoy();
    return this.listarReservas().pipe(
      map(lista => lista.find(r => r.rsr_persona_id === personaId && r.rsr_fecha === hoy && r.rsr_estado === 'confirmada'))
    );
  }
}
