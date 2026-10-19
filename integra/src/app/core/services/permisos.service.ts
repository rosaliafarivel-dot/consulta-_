import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { Modulo } from '../models/modulo.model';

/** Código de rol y módulo protegidos contra auto-bloqueo (ver alternarPermiso). */
const ROL_ADMIN = 1;
const MODULO_SEGURIDAD = 1;

/**
 * Matriz de permisos (mdl_roles por módulo), respaldada por el backend
 * (tabla modulo_rol). ModuloService delega en este servicio para que el menú
 * refleje los cambios sin necesidad de recargar la página.
 */
@Injectable({ providedIn: 'root' })
export class PermisosService {
  private readonly _modulos = new BehaviorSubject<Modulo[]>([]);
  readonly modulos$: Observable<Modulo[]> = this._modulos.asObservable();
  private cargado = false;

  constructor(private http: HttpClient) {}

  private asegurarCargado(): Observable<Modulo[]> {
    if (this.cargado) return this.modulos$;
    this.cargado = true;
    this.http.get<{ data: Modulo[] }>(`${environment.apiUrl}/modulos`).pipe(
      tap(({ data }) => this._modulos.next(data)),
      // Si falla, no dejamos el menú atascado en vacío: permitimos reintentar.
      catchError(err => {
        this.cargado = false;
        throw err;
      })
    ).subscribe({ error: () => {} });
    return this.modulos$;
  }

  obtenerModulos(): Observable<Modulo[]> {
    return this.asegurarCargado();
  }

  /** Activa/desactiva el acceso de un rol a un módulo. No permite que el rol admin se bloquee a sí mismo el módulo Seguridad. */
  alternarPermiso(moduloId: number, rolId: number): boolean {
    if (moduloId === MODULO_SEGURIDAD && rolId === ROL_ADMIN) {
      const modulo = this._modulos.value.find(m => m.mdl_id === moduloId);
      if (modulo?.mdl_roles.includes(rolId)) {
        return false;
      }
    }
    const actualizados = this._modulos.value.map(m => m.mdl_id !== moduloId ? m : {
      ...m,
      mdl_roles: m.mdl_roles.includes(rolId)
        ? m.mdl_roles.filter(r => r !== rolId)
        : [...m.mdl_roles, rolId]
    });
    this._modulos.next(actualizados);

    this.http.put(`${environment.apiUrl}/permisos`, { moduloId, rolId }).subscribe();
    return true;
  }
}
