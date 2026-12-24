import { Component } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';

/** Pestañas comunes a las pantallas de Vigencia de Derechos. */
@Component({
  standalone: false,
  selector: 'app-vigencia-pestanas',
  styles: [`
    nav { display: flex; flex-wrap: wrap; border-bottom: 1px solid var(--border-subtle); }
    a {
      display: flex; align-items: center; min-height: 44px; padding: 0 16px;
      border-bottom: 3px solid transparent; color: var(--text-secondary);
      font-weight: var(--fw-bold, 700); text-decoration: none;
    }
    a:hover { color: var(--text-primary); }
    a:focus-visible { outline: 2px solid var(--brand-primary); outline-offset: -2px; }
    a.activa { border-bottom-color: var(--brand-primary); color: var(--text-primary); }
    @media print { :host { display: none; } }
  `],
  template: `
    <nav aria-label="Secciones de vigencia de derechos">
      <a routerLink="/vigencia-derechos" routerLinkActive="activa" ariaCurrentWhenActive="page"
        [routerLinkActiveOptions]="{ paths: 'exact', queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' }">Consulta</a>
      <a routerLink="/vigencia-derechos/incapacidades" routerLinkActive="activa" ariaCurrentWhenActive="page">Bajas médicas (CIT)</a>
      <a routerLink="/vigencia-derechos/reportes" routerLinkActive="activa" ariaCurrentWhenActive="page">Reportes</a>
      <a *ngIf="esAdmin" routerLink="/vigencia-derechos/historial-de-actividad" routerLinkActive="activa" ariaCurrentWhenActive="page">Historial de actividad</a>
    </nav>`,
})
export class VigenciaPestanasComponent {
  /** El historial muestra lo que hace cada persona; el servidor también lo limita a administradores. */
  readonly esAdmin: boolean;

  constructor(auth: AuthService) {
    this.esAdmin = auth.obtenerRolActual()?.rls_codigo === 'admin';
  }
}

/** Usuario, regional y fecha de trabajo. */
@Component({
  standalone: false,
  selector: 'app-vigencia-contexto',
  styles: [`
    dl { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; }
    div { padding: 5px 12px; border: 1px solid var(--border-subtle); border-radius: 8px; background: var(--surface-raised); }
    dt { color: var(--text-secondary); font-size: 11px; }
    dd { margin: 0; color: var(--text-primary); font-size: 14px; font-weight: var(--fw-bold, 700); }
  `],
  template: `
    <dl>
      <div><dt>Usuario</dt><dd>{{ usuario }}</dd></div>
      <div><dt>Regional</dt><dd>{{ sede }}</dd></div>
      <div><dt>Fecha</dt><dd>{{ hoy | date:'dd/MM/yyyy' }}</dd></div>
    </dl>`,
})
export class VigenciaContextoComponent {
  readonly usuario: string;
  readonly sede: string;
  readonly hoy = new Date();

  constructor(auth: AuthService) {
    const usuario = auth.obtenerSesion()?.usuario;
    this.usuario = [usuario?.srs_nombre, usuario?.srs_apellido].filter(Boolean).join(' ') || '—';
    this.sede = auth.obtenerEstablecimientoOperacion()?.stb_nombre || '—';
  }
}
