import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateChild, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { Observable, combineLatest, of } from 'rxjs';
import { catchError, map, take } from 'rxjs/operators';
import { AuthService } from '../services/auth.service';
import { ModuloService } from '../services/modulo.service';
import { Modulo } from '../models/modulo.model';

const normalizar = (ruta: string): string => '/' + (ruta ?? '').split(/[?#]/)[0].split('/').filter(Boolean).join('/');
const cubre = (rutaModulo: string, url: string): boolean => url === rutaModulo || url.startsWith(rutaModulo + '/');

/**
 * Impide entrar escribiendo la dirección de un módulo que el usuario no tiene (por su rol o por una
 * excepción suya): hasta ahora sólo se ocultaba en el menú. Una ruta que no pertenece a ningún
 * módulo (inicio, mi perfil) queda libre. Si no se pueden consultar los módulos se deja pasar:
 * quien decide de verdad es el servidor.
 */
@Injectable({ providedIn: 'root' })
export class ModuloGuard implements CanActivateChild {
  constructor(
    private auth: AuthService,
    private modulos: ModuloService,
    private router: Router
  ) {}

  canActivateChild(_ruta: ActivatedRouteSnapshot, estado: RouterStateSnapshot): Observable<boolean | UrlTree> {
    const url = normalizar(estado.url);
    const rol = this.auth.obtenerRolActual();
    if (rol?.rls_codigo === 'enfermeria_exclusiva') {
      return of(['/enfermeria', '/landing', '/perfil'].some(ruta => cubre(ruta, url))
        ? true : this.router.parseUrl('/enfermeria'));
    }
    const rolId = rol?.rls_id;
    if (!rolId) return of(true);

    return combineLatest([this.modulos.obtenerModulos(), this.modulos.obtenerModulosPorRol(rolId)]).pipe(
      take(1),
      map(([todos, propios]: [Modulo[], Modulo[]]) => {
        const aliasFichaje = url === '/consulta-externa/fichaje' || url.startsWith('/consulta-externa/fichaje/');
        if (aliasFichaje && propios.some(m => m.mdl_ruta === '/fichaje')) return true;
        const aplicables = todos.filter(m => m.mdl_ruta && cubre(normalizar(m.mdl_ruta), url));
        if (aplicables.length === 0) return true;
        const permitido = propios.some(m => aplicables.some(a => a.mdl_id === m.mdl_id));
        return permitido ? true : this.router.parseUrl('/landing');
      }),
      catchError(() => of(true))
    );
  }
}
