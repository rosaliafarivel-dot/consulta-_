import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import {
  AsignacionDisponible, AsignacionVehiculo, Conductor, CuentaChoferVehiculo, Mantenimiento, MantenimientoDetalle,
  Repuesto, ResumenVehiculos, SalidaVehiculo, Taller, Vehiculo, VehiculoDetalle, VehiculoParaMantenimiento
} from '../models/vehiculo.model';

type Envoltorio<T> = { data: T };

@Injectable({ providedIn: 'root' })
export class VehiculoService {
  private readonly api = environment.apiUrl;

  constructor(private http: HttpClient) {}

  private get<T>(ruta: string, params?: Record<string, string | undefined>): Observable<T> {
    let p = new HttpParams();
    Object.entries(params ?? {}).forEach(([k, v]) => { if (v) { p = p.set(k, v); } });
    return this.http.get<Envoltorio<T>>(`${this.api}${ruta}`, { params: p }).pipe(map(r => r.data));
  }
  private post<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.post<Envoltorio<T>>(`${this.api}${ruta}`, cuerpo).pipe(map(r => r.data));
  }
  private put<T>(ruta: string, cuerpo: unknown): Observable<T> {
    return this.http.put<Envoltorio<T>>(`${this.api}${ruta}`, cuerpo).pipe(map(r => r.data));
  }

  // ── Vehículos ────────────────────────────────────────────────────
  resumen(): Observable<ResumenVehiculos> { return this.get('/vehiculos/resumen'); }
  listarVehiculos(filtros: { estado?: string; tipo?: string; q?: string } = {}): Observable<Vehiculo[]> {
    return this.get('/vehiculos', filtros);
  }
  obtenerVehiculo(id: number): Observable<VehiculoDetalle> { return this.get(`/vehiculos/${id}`); }
  crearVehiculo(datos: Partial<Vehiculo>): Observable<Vehiculo> { return this.post('/vehiculos', datos); }
  actualizarVehiculo(id: number, datos: Partial<Vehiculo>): Observable<Vehiculo> { return this.put(`/vehiculos/${id}`, datos); }
  actualizarUbicacionVehiculo(id: number, lat: number, lng: number): Observable<Vehiculo> {
    return this.put(`/vehiculos/${id}/ubicacion`, { veh_lat: lat, veh_lng: lng });
  }

  // ── Conductores ──────────────────────────────────────────────────
  listarConductores(filtros: { estado?: string; q?: string } = {}): Observable<Conductor[]> {
    return this.get('/conductores', filtros);
  }
  listarCuentasChofer(conductorId?: number): Observable<CuentaChoferVehiculo[]> {
    return this.get('/conductores/cuentas-chofer', conductorId ? { conductorId: String(conductorId) } : undefined);
  }
  listarConductoresDisponibles(): Observable<Conductor[]> { return this.get('/conductores', { disponibles: '1' }); }
  crearConductor(datos: Partial<Conductor>): Observable<Conductor> { return this.post('/conductores', datos); }
  actualizarConductor(id: number, datos: Partial<Conductor>): Observable<Conductor> { return this.put(`/conductores/${id}`, datos); }
  cambiarEstadoConductor(id: number, estado: 'activo' | 'inactivo'): Observable<Conductor> {
    return this.put(`/conductores/${id}/estado`, { cnd_estado: estado });
  }

  // ── Asignaciones ─────────────────────────────────────────────────
  listarAsignaciones(estado?: string): Observable<AsignacionVehiculo[]> { return this.get('/asignaciones-vehiculo', { estado }); }
  crearAsignacion(datos: { asv_vehiculo_id: number; asv_conductor_id: number; asv_observaciones_inicio?: string | null }): Observable<AsignacionVehiculo> {
    return this.post('/asignaciones-vehiculo', datos);
  }
  cerrarAsignacion(id: number, datos: { asv_estado_vehiculo: string; asv_observaciones_cierre?: string | null }): Observable<AsignacionVehiculo> {
    return this.put(`/asignaciones-vehiculo/${id}/cerrar`, datos);
  }

  // ── Salidas y entradas ───────────────────────────────────────────
  listarSalidas(estado?: string): Observable<SalidaVehiculo[]> { return this.get('/salidas-vehiculo', { estado }); }
  listarAsignacionesDisponibles(): Observable<AsignacionDisponible[]> { return this.get('/salidas-vehiculo/disponibles'); }
  crearSalida(datos: Record<string, unknown>): Observable<SalidaVehiculo> { return this.post('/salidas-vehiculo', datos); }
  registrarEntrada(id: number, datos: { etv_kilometraje_entrada: number; etv_observaciones?: string | null }): Observable<SalidaVehiculo> {
    return this.post(`/salidas-vehiculo/${id}/entrada`, datos);
  }

  // ── Programación semanal compartida por toda la flota ─────────────
  listarProgramacionVehiculos(vehiculoId?: number): Observable<import('../models/ambulancia.model').AmbulanciaProgramacion[]> {
    return this.get('/ambulancias/programacion-vehiculos', vehiculoId ? { vehiculoId: String(vehiculoId) } : undefined);
  }
  crearProgramacionVehiculo(vehiculoId: number, datos: Record<string, unknown>): Observable<import('../models/ambulancia.model').AmbulanciaProgramacion> {
    return this.post(`/ambulancias/programacion-vehiculos/${vehiculoId}`, datos);
  }
  eliminarProgramacionVehiculo(id: number): Observable<void> {
    return this.http.delete<void>(`${this.api}/ambulancias/programacion/${id}`);
  }

  // ── Talleres ─────────────────────────────────────────────────────
  listarTalleres(filtros: { estado?: string; activos?: string } = {}): Observable<Taller[]> {
    return this.get('/talleres-vehiculo', filtros);
  }
  crearTaller(datos: Partial<Taller>): Observable<Taller> { return this.post('/talleres-vehiculo', datos); }
  actualizarTaller(id: number, datos: Partial<Taller>): Observable<Taller> { return this.put(`/talleres-vehiculo/${id}`, datos); }

  // ── Repuestos ────────────────────────────────────────────────────
  listarRepuestos(filtros: { q?: string; estado?: string; tipo?: string; criticos?: string; disponibles?: string } = {}): Observable<Repuesto[]> {
    return this.get('/repuestos-vehiculo', filtros);
  }
  crearRepuesto(datos: Record<string, unknown>): Observable<Repuesto> { return this.post('/repuestos-vehiculo', datos); }
  actualizarRepuesto(id: number, datos: Record<string, unknown>): Observable<Repuesto> { return this.put(`/repuestos-vehiculo/${id}`, datos); }

  // ── Mantenimientos ───────────────────────────────────────────────
  listarMantenimientos(filtros: { estado?: string; vehiculoId?: string } = {}): Observable<Mantenimiento[]> {
    return this.get('/mantenimientos-vehiculo', filtros);
  }
  obtenerMantenimiento(id: number): Observable<MantenimientoDetalle> { return this.get(`/mantenimientos-vehiculo/${id}`); }
  listarVehiculosParaMantenimiento(): Observable<VehiculoParaMantenimiento[]> {
    return this.get('/mantenimientos-vehiculo/vehiculos-disponibles');
  }
  crearMantenimiento(datos: Record<string, unknown>): Observable<MantenimientoDetalle> {
    return this.post('/mantenimientos-vehiculo', datos);
  }
  registrarRepuestoMantenimiento(id: number, datos: { rpv_id: number; mrv_cantidad: number }): Observable<MantenimientoDetalle> {
    return this.post(`/mantenimientos-vehiculo/${id}/repuestos`, datos);
  }
  cerrarMantenimiento(id: number, datos: { mtv_estado_vehiculo: string; mtv_costo_mano_obra?: string | number | null }): Observable<MantenimientoDetalle> {
    return this.put(`/mantenimientos-vehiculo/${id}/cerrar`, datos);
  }
}
