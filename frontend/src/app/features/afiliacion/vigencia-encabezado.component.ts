import { Component, Input } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs/operators';
import { AuthService } from '../../core/services/auth.service';

/** Acceso de retorno al dashboard desde una sección de Vigencia de Derechos. */
@Component({
  standalone: false,
  selector: 'app-vigencia-panel-link',
  styles: [`
    a {
      display: inline-flex; align-items: center; gap: 7px; min-height: 38px;
      color: var(--brand-primary); font-weight: var(--fw-bold, 700); text-decoration: none;
    }
    a:hover { color: var(--text-primary); }
    a:focus-visible { outline: 2px solid var(--brand-primary); outline-offset: 2px; }
    @media print { :host { display: none; } }
  `],
  template: `
    <a routerLink="/vigencia-derechos" aria-label="Volver al panel de Vigencia de Derechos">
      <ion-icon name="chevron-back-outline" aria-hidden="true"></ion-icon>Panel de Vigencia
    </a>`,
})
export class VigenciaPanelLinkComponent {}

/** Regreso a la persona consultada. Solo aparece si se llegó desde Consulta (`origen=vigencia`). */
@Component({
  standalone: false,
  selector: 'app-volver-vigencia',
  template: `
    <ion-button *ngIf="destino$ | async as destino" fill="clear" [disabled]="bloqueado"
      routerLink="/vigencia-derechos/consulta" [queryParams]="destino">
      <ion-icon name="chevron-back" slot="start" aria-hidden="true"></ion-icon>Volver a Vigencia de Derechos
    </ion-button>`,
})
export class VolverVigenciaComponent {
  @Input() bloqueado = false;
  readonly destino$ = this.ruta.queryParamMap.pipe(map(params => params.get('origen') === 'vigencia'
    ? { personaId: params.get('personaId'), detalle: 'documentos' } : null));

  constructor(private ruta: ActivatedRoute) {}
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
