import { Injectable } from '@angular/core';
import { CanActivate, Router, UrlTree } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

const ROL_CUSTODIO = 'custodio_activos';

/** El custodio sólo trabaja en «Mis activos»; el resto entra por el Resumen. */
@Injectable({ providedIn: 'root' })
export class ActivosInicioGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}

  canActivate(): UrlTree {
    const esCustodio = this.auth.obtenerRolActual()?.rls_codigo === ROL_CUSTODIO;
    return this.router.createUrlTree([esCustodio ? '/activos/mis-activos' : '/activos/resumen']);
  }
}

/**
 * Protege las pantallas de gestión: si un custodio escribe la URL a mano lo
 * devuelve a «Mis activos» en vez de mostrarle pantallas que el backend rechazaría (403).
 */
@Injectable({ providedIn: 'root' })
export class ActivosGestionGuard implements CanActivate {
  constructor(private auth: AuthService, private router: Router) {}

  canActivate(): boolean | UrlTree {
    if (this.auth.obtenerRolActual()?.rls_codigo === ROL_CUSTODIO) {
      return this.router.createUrlTree(['/activos/mis-activos']);
    }
    return true;
  }
}
