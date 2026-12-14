import { Component, signal } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { API_URL, AuthService } from '../core/auth.service';
import { PASSWORD_POLICY_HINT, validarPasswordSegura } from '../core/password.util';

@Component({
  selector: 'app-cambiar-password',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="d-flex justify-content-center pt-4 pb-5">
      <div class="card border-0 shadow-sm w-100" style="max-width: 440px; border-radius: 12px; overflow: hidden;">
        <div class="card-header fw-bold py-3 px-4" style="background-color: #0d2847 !important; color: #ffffff !important;">
          <i class="bi bi-shield-lock-fill text-warning me-2"></i> Cambiar Contraseña
        </div>
        <div class="card-body p-4">
          @if (auth.user()?.debeCambiarPassword) {
            <div class="alert alert-warning py-2 small">
              <i class="bi bi-shield-exclamation me-1"></i>
              <strong>Cambio obligatorio:</strong> Por seguridad, debe cambiar su contraseña temporal antes de continuar usando el sistema.
            </div>
          }
          @if (mensaje()) {
            <div class="alert alert-success py-2 small"><i class="bi bi-check-circle-fill me-1"></i> {{ mensaje() }}</div>
          }
          @if (error()) {
            <div class="alert alert-danger py-2 small"><i class="bi bi-exclamation-triangle-fill me-1"></i> {{ error() }}</div>
          }

          <div class="mb-3">
            <label class="form-label small fw-semibold mb-1">Usuario</label>
            <input type="text" class="form-control form-control-sm bg-light fw-semibold" [value]="usuarioTexto()" readonly />
          </div>

          <div class="mb-3">
            <label class="form-label small fw-semibold mb-1">Contraseña actual <span class="text-danger">*</span></label>
            <input type="password" class="form-control form-control-sm" [(ngModel)]="actual" placeholder="Ingrese su contraseña actual" autocomplete="current-password" />
          </div>

          <div class="mb-3">
            <label class="form-label small fw-semibold mb-1">Nueva contraseña <span class="text-danger">*</span></label>
            <input type="password" class="form-control form-control-sm" [(ngModel)]="nueva" placeholder="Mínimo 8 caracteres (Mayús, número y símbolo)" autocomplete="new-password" />
            <div class="form-text" style="font-size: 0.7rem;">{{ policyHint }}</div>
          </div>

          <div class="mb-4">
            <label class="form-label small fw-semibold mb-1">Confirmar nueva contraseña <span class="text-danger">*</span></label>
            <input type="password" class="form-control form-control-sm" [(ngModel)]="confirmar" placeholder="Repita la nueva contraseña" autocomplete="new-password" />
          </div>

          <div class="d-flex justify-content-between align-items-center gap-2">
            <button type="button" class="btn btn-outline-secondary btn-sm px-3" (click)="volver()">
              ← Volver
            </button>
            <button type="button" class="btn btn-sm fw-semibold text-white px-4" style="background: #0d2847;" [disabled]="guardando()" (click)="guardar()">
              <i class="bi bi-check-circle text-warning me-1"></i>
              {{ guardando() ? 'Guardando...' : 'Guardar Nueva Contraseña' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class CambiarPasswordComponent {
  policyHint = PASSWORD_POLICY_HINT;
  actual = '';
  nueva = '';
  confirmar = '';
  mensaje = signal('');
  error = signal('');
  guardando = signal(false);

  constructor(private http: HttpClient, public auth: AuthService, private location: Location) {}

  usuarioTexto(): string {
    const u = this.auth.user();
    if (!u) return '';
    const nombre = u.nombreCompleto === 'Administrador Principal' && u.regional?.nombre
      ? `Administrador ${u.regional.nombre}`
      : u.nombreCompleto;
    return `${u.nombreUsuario} (${nombre})`;
  }

  volver(): void {
    this.location.back();
  }

  guardar(): void {
    this.mensaje.set('');
    this.error.set('');
    if (!this.actual) return this.error.set('Ingrese su contraseña actual.');
    const errPass = validarPasswordSegura(this.nueva);
    if (errPass) return this.error.set(errPass);
    if (this.nueva === this.actual) return this.error.set('La nueva contraseña debe ser distinta a la actual.');
    if (this.nueva !== this.confirmar) return this.error.set('La confirmación no coincide con la nueva contraseña.');
    this.guardando.set(true);
    this.http.post<{ message: string }>(`${API_URL}/auth/cambiar-password`, { actual: this.actual, nueva: this.nueva }).subscribe({
      next: (r) => {
        this.guardando.set(false);
        this.mensaje.set(r.message);
        const u = this.auth.user();
        if (u) this.auth.user.set({ ...u, debeCambiarPassword: false });
        this.actual = this.nueva = this.confirmar = '';
      },
      error: (e) => {
        this.guardando.set(false);
        this.error.set(e.error?.error || 'No se pudo actualizar la contraseña');
      },
    });
  }
}
