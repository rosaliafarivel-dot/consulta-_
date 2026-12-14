import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { FichajeService } from './fichaje.service';

export const fichajeGuard: CanActivateChildFn = (_ruta, estado) => {
  const router = inject(Router);
  const destino = estado.url.split(/[?#]/)[0].replace(/\/+$/, '');
  const predeterminada = '/fichaje/turnos';

  return inject(FichajeService).accesos().pipe(
    map(menus => {
      if (!menus.length) return router.parseUrl('/landing');
      if (destino === '/fichaje') return router.parseUrl(menus[0]?.mns_ruta ?? predeterminada);
      return true;
    }),
    catchError(() => of(destino === '/fichaje' ? router.parseUrl(predeterminada) : true))
  );
};
