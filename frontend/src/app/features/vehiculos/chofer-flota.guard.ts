import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateChild, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';

@Injectable({ providedIn: 'root' })
export class ChoferFlotaGuard implements CanActivateChild {
  constructor(private auth: AuthService, private router: Router) {}

  canActivateChild(_route: ActivatedRouteSnapshot, state: RouterStateSnapshot): boolean | UrlTree {
    if (this.auth.obtenerRolActual()?.rls_codigo !== 'chofer') return true;
    const ruta = state.url.split(/[?#]/)[0].replace(/\/+$/, '');
    return ruta === '/vehiculos/flota' || ruta === '/vehiculos/rastreo'
      ? true
      : this.router.parseUrl('/vehiculos/flota');
  }
}
