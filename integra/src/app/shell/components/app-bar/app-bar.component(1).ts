import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { BreakpointService } from '../../../core/services/breakpoint.service';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';

/**
 * Barra superior global (banner). Marca, búsqueda de paciente, alternador de
 * tema y chip de usuario con cierre de sesión.
 */
@Component({
  standalone: false,
  selector: 'app-app-bar',
  templateUrl: './app-bar.component.html',
  styleUrls: ['./app-bar.component.scss']
})
export class AppBarComponent {
  constructor(
    public bp: BreakpointService,
    public theme: ThemeService,
    private auth: AuthService,
    private router: Router
  ) {}

  get nombreUsuario(): string {
    const u = this.auth.obtenerUsuarioActual();
    return u ? `${u.srs_nombre} ${u.srs_apellido}` : 'Invitado';
  }

  get iniciales(): string {
    const u = this.auth.obtenerUsuarioActual();
    if (!u) return '?';
    return `${u.srs_nombre.charAt(0)}${u.srs_apellido.charAt(0)}`.toUpperCase();
  }

  get nombreRol(): string {
    return this.auth.obtenerRolActual()?.rls_nombre ?? '';
  }

  alternarTema(): void {
    this.theme.alternar();
  }

  cerrarSesion(): void {
    this.auth.cerrarSesion();
    this.router.navigateByUrl('/login');
  }
}
