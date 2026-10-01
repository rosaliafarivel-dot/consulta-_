import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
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
      tap(() => this.refrescar())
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

  reservasPorAsegurado(aseguradoId: number): Observable<Reserva[]> {
    return this.listarReservas().pipe(
      map(lista => lista.filter(r => r.rsr_asegurado_id === aseguradoId))
    );
  }

  /** Reservas de hoy que aún no fueron atendidas (creadas ya en 'confirmada', ver reservas.service.js). */
  reservasPendientesHoy(): Observable<Reserva[]> {
    const hoy = new Date().toISOString().split('T')[0];
    return this.listarReservas().pipe(
      map(lista => lista.filter(r => r.rsr_fecha === hoy && r.rsr_estado === 'confirmada'))
    );
  }

  /** Busca la reserva de hoy (confirmada, aún no atendida) para un asegurado, si existe. */
  reservaDeHoyPorAsegurado(aseguradoId: number): Observable<Reserva | undefined> {
    const hoy = new Date().toISOString().split('T')[0];
    return this.listarReservas().pipe(
      map(lista => lista.find(r => r.rsr_asegurado_id === aseguradoId && r.rsr_fecha === hoy && r.rsr_estado === 'confirmada'))
    );
  }
}
