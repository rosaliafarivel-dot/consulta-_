import { catchError, map, of } from 'rxjs';
import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  if (auth.integrado) {
    return auth.loadMe().pipe(
      map(() => true),
      catchError(err => {
        const mensaje = typeof err.error?.error === 'string' ? err.error.error : 'No se pudo validar el acceso. Revise la sesión y la sede de INTEGRA.';
        window.parent.postMessage({ type: 'cp-error', mensaje }, location.origin);
        return of(false);
      })
    );
  }
  if (!auth.isAuthenticated()) {
    router.navigate(['/login']);
    return false;
  }
  if (auth.user()?.debeCambiarPassword && !state.url.startsWith('/cambiar-password')) {
    router.navigate(['/cambiar-password']);
    return false;
  }
  return true;
};
