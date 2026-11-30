import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** La autorización real también se valida en el servidor. */
@Injectable({ providedIn: 'root' })
export class AdminGuard implements CanActivate {
  constructor(private authService: AuthService, private router: Router) {}

  canActivate(): boolean {
    if (this.authService.obtenerRolActual()?.rls_codigo === 'admin') return true;
    void this.router.navigate(['/landing']);
    return false;
  }
}
