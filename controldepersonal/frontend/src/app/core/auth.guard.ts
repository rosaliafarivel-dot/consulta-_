import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from './auth.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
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
