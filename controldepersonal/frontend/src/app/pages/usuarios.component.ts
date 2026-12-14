import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { API_URL, AuthService } from '../core/auth.service';
import { PASSWORD_POLICY_HINT, validarPasswordSegura } from '../core/password.util';

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
      <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
        <i class="bi bi-people me-2 text-primary"></i> Usuarios del sistema
      </h4>
      <div class="d-flex gap-2">
        @if (auth.isGestor() && tab() === 'regionales') {
          <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="abrirNuevaRegional()">
            <i class="bi bi-building-add me-1"></i> Nueva Regional
          </button>
        } @else if (auth.canEdit() || auth.isGestor()) {
          <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="abrirNuevo()">
            <i class="bi bi-plus-lg me-1"></i> Nuevo usuario
          </button>
        }
      </div>
    </div>

    @if (auth.isGestor()) {
      <ul class="nav nav-tabs mb-3">
        <li class="nav-item">
          <button class="nav-link fw-semibold" [class.active]="tab() === 'usuarios'" (click)="tab.set('usuarios')">
            <i class="bi bi-people me-1"></i> Usuarios ({{ usuarios().length }})
          </button>
        </li>
        <li class="nav-item">
          <button class="nav-link fw-semibold" [class.active]="tab() === 'regionales'" (click)="tab.set('regionales')">
            <i class="bi bi-building me-1"></i> Regionales ({{ regionalesDetalle().length }})
          </button>
        </li>
      </ul>
    }

    @if (mensaje()) {
      <div class="alert alert-success py-2 small d-flex justify-content-between align-items-center">
        <span><i class="bi bi-check-circle-fill me-1"></i> {{ mensaje() }}</span>
        <button class="btn-close btn-sm" (click)="mensaje.set('')"></button>
      </div>
    }
    @if (errorMsg()) {
      <div class="alert alert-danger py-2 small">{{ errorMsg() }}</div>
    }

    @if (tab() === 'usuarios') {
    <!-- Barra buscador + Mostrando N de N Usuario(s) -->
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
      <div class="input-group input-group-sm" style="max-width: 680px;">
        <span class="input-group-text bg-white"><i class="bi bi-search text-muted"></i></span>
        <input type="text" class="form-control" [(ngModel)]="busqueda" placeholder="Buscar por nombre, usuario o celular..." />
      </div>
      <small class="text-muted">Mostrando <strong>{{ filtrados().length }}</strong> de <strong>{{ usuarios().length }}</strong> Usuario(s)</small>
    </div>

    <!-- Tabla Usuarios del Sistema -->
    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light">
            <tr>
              <th>Nombre completo</th>
              <th>Usuario</th>
              <th>Rol</th>
              <th>Regional</th>
              <th>Nivel de Acceso</th>
              <th>Estado</th>
              <th class="text-end">Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (u of filtrados(); track u.id) {
              <tr>
                <td class="fw-bold">{{ u.nombreCompleto }}</td>
                <td class="text-muted">{{ u.nombreUsuario }}</td>
                <td>
                  <span class="badge bg-secondary px-2 py-1">{{ rolVisible(u.rol) }}</span>
                </td>
                <td>{{ u.regional }}</td>
                <td>
                  <span class="badge px-2 py-1" [ngClass]="nivelAcceso(u).cls">
                    <i class="bi me-1" [ngClass]="nivelAcceso(u).icon"></i> {{ nivelAcceso(u).label }}
                  </span>
                </td>
                <td>
                  <span class="badge" [class.bg-success]="u.activo" [class.bg-danger]="!u.activo">
                    {{ u.activo ? 'Activo' : 'Inactivo' }}
                  </span>
                </td>
                <td class="text-end text-nowrap">
                  @if (auth.canEdit() || auth.isGestor()) {
                    <button class="btn btn-sm btn-outline-primary py-0 px-1 me-1" title="Editar usuario" (click)="abrirEditar(u)">
                      <i class="bi bi-pencil"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-warning py-0 px-1 me-1" title="Restablecer contraseña" (click)="abrirResetPass(u)">
                      <i class="bi bi-key"></i>
                    </button>
                    <a class="btn btn-sm btn-outline-success py-0 px-1 me-1" [href]="whatsappUrl(u)" target="_blank" rel="noopener" title="Enviar acceso por WhatsApp">
                      <i class="bi bi-whatsapp"></i>
                    </a>
                    <button class="btn btn-sm py-0 px-1" [ngClass]="u.activo ? 'btn-outline-danger' : 'btn-outline-success'" [title]="u.activo ? 'Desactivar' : 'Activar'" (click)="toggleEstado(u)">
                      <i class="bi bi-power"></i>
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="text-center text-muted py-4">Sin usuarios encontrados.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
    }

    @if (auth.isGestor() && tab() === 'regionales') {
      <div class="alert alert-info py-2 small mb-3">
        <i class="bi bi-info-circle-fill me-1"></i>
        Solo el <strong>Gestor</strong> puede crear regionales y asignar sus usuarios. Cada regional admite como máximo <strong>1 usuario activo por rol</strong>.
      </div>
      <div class="card border-0 shadow-sm">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>Código</th>
                <th>Nombre de Regional</th>
                <th>Usuarios Regionales Asignados</th>
                <th>Estado</th>
                <th class="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (reg of regionalesDetalle(); track reg.id) {
                <tr>
                  <td><span class="badge bg-light text-dark border font-monospace">{{ reg.codigo }}</span></td>
                  <td class="fw-bold">{{ reg.nombre }}</td>
                  <td>
                    <div class="d-flex flex-wrap gap-1">
                      @for (ur of reg.usuariosRegionales; track ur.id) {
                        <span class="badge bg-primary-subtle text-primary border border-primary-subtle">
                          {{ rolVisible(ur.rol) }}: <strong>{{ ur.nombreUsuario }}</strong>
                        </span>
                      } @empty {
                        <span class="text-muted fst-italic">Sin usuarios regionales</span>
                      }
                    </div>
                  </td>
                  <td>
                    <span class="badge" [class.bg-success]="reg.activo" [class.bg-secondary]="!reg.activo">
                      {{ reg.activo ? 'Activa' : 'Inactiva' }}
                    </span>
                  </td>
                  <td class="text-end text-nowrap">
                    <button class="btn btn-sm btn-outline-success py-0 px-2 me-1" title="Crear usuario para esta regional" (click)="abrirNuevoParaRegional(reg.id)">
                      <i class="bi bi-person-plus me-1"></i> Usuario
                    </button>
                    <button class="btn btn-sm btn-outline-primary py-0 px-1 me-1" title="Editar regional" (click)="abrirEditarRegional(reg)">
                      <i class="bi bi-pencil"></i>
                    </button>
                    <button class="btn btn-sm py-0 px-1" [ngClass]="reg.activo ? 'btn-outline-danger' : 'btn-outline-success'" [title]="reg.activo ? 'Desactivar' : 'Activar'" (click)="toggleEstadoRegional(reg)">
                      <i class="bi bi-power"></i>
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="text-center text-muted py-4">Sin regionales registradas.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    <!-- MODAL NUEVO / EDITAR USUARIO -->
    @if (mostrarCrear()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="mostrarCrear.set(false)">
        <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header border-bottom">
              <h6 class="modal-title fw-bold mb-0">{{ form.id ? 'Editar usuario' : 'Nuevo usuario' }}</h6>
              <button type="button" class="btn-close" (click)="mostrarCrear.set(false)"></button>
            </div>
            <div class="modal-body">
              @if (errorModal()) {
                <div class="alert alert-danger py-2 small">{{ errorModal() }}</div>
              }
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Nombre completo <span class="text-danger">*</span></label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.nombreCompleto" placeholder="Escriba o seleccione de la lista..." />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Usuario <span class="text-danger">*</span></label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.nombreUsuario" placeholder="Ej. jperez" />
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1">
                    <i class="bi bi-whatsapp text-success me-1"></i> Número de Teléfono / Celular (WhatsApp) <span class="text-danger">*</span>
                  </label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text text-success fw-bold bg-light">
                      <i class="bi bi-whatsapp me-1"></i> +591
                    </span>
                    <input class="form-control" [(ngModel)]="form.telefono" placeholder="71234567" />
                  </div>
                  <div class="form-text" style="font-size: 0.7rem;">
                    Obligatorio. Se registrará en la ficha del funcionario y habilitará el envío oficial de credenciales por WhatsApp.
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Rol <span class="text-danger">*</span></label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.idRol">
                    @for (r of rolesDisponibles(); track r.id) {
                      <option [ngValue]="r.id">{{ rolVisible(r.nombre) }}</option>
                    }
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Regional <span class="text-danger">*</span></label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.idRegional" [disabled]="!auth.isGestor()">
                    @for (reg of regionales(); track reg.id) {
                      <option [ngValue]="reg.id">{{ reg.nombre }}</option>
                    }
                  </select>
                </div>
                @if (!form.id) {
                  <div class="col-12">
                    <label class="form-label small fw-semibold mb-1">Contraseña <span class="text-danger">*</span></label>
                    <div class="input-group input-group-sm">
                      <input [type]="verPass ? 'text' : 'password'" class="form-control" [(ngModel)]="form.password" placeholder="Ej. Csc2026*" />
                      <button type="button" class="btn btn-outline-secondary" (click)="verPass = !verPass">
                        <i class="bi" [class.bi-eye]="!verPass" [class.bi-eye-slash]="verPass"></i>
                      </button>
                    </div>
                    <div class="form-text" style="font-size: 0.7rem;">{{ policyHint }}</div>
                  </div>
                }
                <div class="col-12">
                  <div class="p-3 rounded border bg-light-subtle">
                    <div class="form-check form-switch mb-1">
                      <input class="form-check-input" type="checkbox" id="chkAccesoTotal" [(ngModel)]="form.accesoTotal" />
                      <label class="form-check-label small fw-bold text-primary" for="chkAccesoTotal">
                        <i class="bi bi-shield-lock-fill me-1"></i> Otorgar Acceso Total al Sistema
                      </label>
                    </div>
                    <div class="text-muted" style="font-size: 0.7rem;">
                      • <strong>Marcado:</strong> El usuario tiene acceso a todos los módulos del sistema.<br />
                      • <strong>Desmarcado:</strong> Solo puede solicitar sus vacaciones y consultar su propio file.
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div class="modal-footer border-0 pt-0">
              <button class="btn btn-outline-secondary btn-sm px-3" (click)="mostrarCrear.set(false)">Cerrar</button>
              <button class="btn btn-primary btn-sm fw-semibold px-4" (click)="guardar()">Guardar</button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL NUEVA / EDITAR REGIONAL -->
    @if (mostrarModalRegional()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="mostrarModalRegional.set(false)">
        <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header border-bottom">
              <h6 class="modal-title fw-bold mb-0">
                <i class="bi bi-building me-2 text-primary"></i>
                {{ regForm.id ? 'Editar Regional' : 'Nueva Regional' }}
              </h6>
              <button type="button" class="btn-close" (click)="mostrarModalRegional.set(false)"></button>
            </div>
            <div class="modal-body">
              @if (errorRegional()) {
                <div class="alert alert-danger py-2 small">{{ errorRegional() }}</div>
              }
              <div class="mb-3">
                <label class="form-label small fw-semibold mb-1">Nombre de la Regional <span class="text-danger">*</span></label>
                <input class="form-control form-control-sm" [(ngModel)]="regForm.nombre" placeholder="Ej. Hospital Montero" />
              </div>
              <div class="mb-2">
                <label class="form-label small fw-semibold mb-1">Código <span class="text-muted fw-normal">(Opcional — se genera automáticamente)</span></label>
                <input class="form-control form-control-sm font-monospace" [(ngModel)]="regForm.codigo" placeholder="Ej. HOSPITAL_MONTERO" />
              </div>
            </div>
            <div class="modal-footer border-0 pt-0">
              <button class="btn btn-outline-secondary btn-sm px-3" (click)="mostrarModalRegional.set(false)">Cancelar</button>
              <button class="btn btn-primary btn-sm fw-semibold px-4" (click)="guardarRegional()">Guardar</button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL RESTABLECER CONTRASEÑA -->
    @if (resetUser(); as ru) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="resetUser.set(null)">
        <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header" style="background: #0d2847; color: #fff;">
              <h6 class="modal-title fw-bold mb-0"><i class="bi bi-key text-warning me-2"></i> Restablecer contraseña — {{ ru.nombreUsuario }}</h6>
              <button type="button" class="btn-close btn-close-white" (click)="resetUser.set(null)"></button>
            </div>
            <div class="modal-body">
              <label class="form-label small fw-semibold">Nueva contraseña temporal *</label>
              <input type="text" class="form-control form-control-sm" [(ngModel)]="nuevaClave" placeholder="Ej. Csc2026*" />
              <div class="form-text" style="font-size: 0.7rem;">{{ policyHint }}</div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-secondary btn-sm" (click)="resetUser.set(null)">Cancelar</button>
              <button class="btn btn-warning btn-sm fw-semibold text-dark px-4" (click)="guardarResetPass()">Actualizar clave</button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
})
export class UsuariosComponent implements OnInit {
  policyHint = PASSWORD_POLICY_HINT;
  tab = signal<'usuarios' | 'regionales'>('usuarios');
  usuarios = signal<any[]>([]);
  roles = signal<any[]>([]);
  regionales = signal<any[]>([]);
  regionalesDetalle = signal<any[]>([]);
  mostrarCrear = signal(false);
  mostrarModalRegional = signal(false);
  resetUser = signal<any>(null);
  nuevaClave = '';
  mensaje = signal('');
  errorMsg = signal('');
  errorModal = signal('');
  errorRegional = signal('');
  busqueda = '';
  verPass = false;
  form: any = { id: null, nombreCompleto: '', nombreUsuario: '', idRol: 1, idRegional: 1, password: '' };
  regForm: any = { id: null, nombre: '', codigo: '' };

  filtrados = computed(() => {
    const term = this.busqueda.trim().toLowerCase();
    if (!term) return this.usuarios();
    return this.usuarios().filter((u) =>
      `${u.nombreCompleto} ${u.nombreUsuario} ${u.rol} ${u.regional} ${u.telefono || ''}`.toLowerCase().includes(term)
    );
  });

  constructor(private http: HttpClient, public auth: AuthService) {}

  ngOnInit(): void {
    this.cargar();
  }

  rolVisible(rol: string): string {
    if (rol === 'Administrador') return 'Recursos Humanos';
    if (rol === 'Empleado') return 'Personal';
    return rol;
  }

  nivelAcceso(u: any): { label: string; cls: string; icon: string } {
    const r = (u.rol || '').toLowerCase();
    if (r.includes('super')) return { label: 'Super Administrador (14 Regionales)', cls: 'bg-danger', icon: 'bi-shield-lock-fill' };
    if (r.includes('administrador')) return { label: 'Acceso Total', cls: 'bg-success', icon: 'bi-unlock-fill' };
    if (r.includes('consultor')) return { label: 'Informes de Consultoría', cls: 'bg-primary', icon: 'bi-file-earmark-bar-graph' };
    if (r.includes('supervisor')) return { label: 'Solo Lectura (Ver Todo)', cls: 'bg-primary', icon: 'bi-eye-fill' };
    return { label: 'Solo Vacaciones y File', cls: 'bg-warning text-dark', icon: 'bi-lock-fill' };
  }

  rolesDisponibles() {
    const sinSupervisor = this.roles().filter((r) => r.nombre.toLowerCase() !== 'supervisor');
    if (this.form.id) return sinSupervisor;
    return sinSupervisor.filter((r) => {
      const n = r.nombre.toLowerCase();
      return this.auth.isGestor() ? n !== 'empleado' : n === 'empleado';
    });
  }

  cargar(): void {
    this.http.get<any>(`${API_URL}/usuarios`).subscribe((res) => {
      this.usuarios.set(res.usuarios || []);
      this.roles.set(res.roles || []);
      this.regionales.set(res.regionales || []);
    });
    if (this.auth.isGestor()) {
      this.http.get<any[]>(`${API_URL}/regionales`).subscribe((regs) => {
        this.regionalesDetalle.set(regs || []);
      });
    }
  }

  abrirNuevo(): void {
    this.errorMsg.set('');
    this.errorModal.set('');
    const defRol = this.rolesDisponibles()[0]?.id || 1;
    this.form = { id: null, nombreCompleto: '', nombreUsuario: '', telefono: '', idRol: defRol, idRegional: this.auth.activeRegionalId(), password: 'cambiameCsc', accesoTotal: false };
    this.mostrarCrear.set(true);
  }

  abrirNuevoParaRegional(idRegional: number): void {
    this.errorMsg.set('');
    this.errorModal.set('');
    const defRol = this.rolesDisponibles()[0]?.id || 1;
    this.form = { id: null, nombreCompleto: '', nombreUsuario: '', telefono: '', idRol: defRol, idRegional, password: 'cambiameCsc', accesoTotal: false };
    this.mostrarCrear.set(true);
  }

  abrirEditar(u: any): void {
    this.errorMsg.set('');
    this.errorModal.set('');
    this.form = { id: u.id, nombreCompleto: u.nombreCompleto, nombreUsuario: u.nombreUsuario, telefono: u.telefono || '', idRol: u.idRol, idRegional: u.idRegional, accesoTotal: Boolean(u.accesoTotal) };
    this.mostrarCrear.set(true);
  }

  guardar(): void {
    this.errorMsg.set('');
    this.errorModal.set('');
    if (!this.form.id && this.form.password !== 'cambiameCsc') {
      const errPass = validarPasswordSegura(this.form.password);
      if (errPass) {
        this.errorModal.set(errPass);
        return;
      }
    }
    const req = this.form.id
      ? this.http.put(`${API_URL}/usuarios/${this.form.id}`, this.form)
      : this.http.post(`${API_URL}/usuarios`, this.form);
    req.subscribe({
      next: () => {
        this.mostrarCrear.set(false);
        this.mensaje.set('Usuario guardado correctamente.');
        this.cargar();
      },
      error: (err) => this.errorModal.set(err.error?.error || 'Error al guardar usuario'),
    });
  }

  abrirNuevaRegional(): void {
    this.errorRegional.set('');
    this.regForm = { id: null, nombre: '', codigo: '' };
    this.mostrarModalRegional.set(true);
  }

  abrirEditarRegional(reg: any): void {
    this.errorRegional.set('');
    this.regForm = { id: reg.id, nombre: reg.nombre, codigo: reg.codigo };
    this.mostrarModalRegional.set(true);
  }

  guardarRegional(): void {
    this.errorRegional.set('');
    const req = this.regForm.id
      ? this.http.put(`${API_URL}/regionales/${this.regForm.id}`, this.regForm)
      : this.http.post(`${API_URL}/regionales`, this.regForm);
    req.subscribe({
      next: () => {
        this.mostrarModalRegional.set(false);
        this.mensaje.set('Regional guardada correctamente.');
        this.cargar();
        this.auth.loadMe().subscribe();
      },
      error: (err) => this.errorRegional.set(err.error?.error || 'Error al guardar regional'),
    });
  }

  toggleEstadoRegional(reg: any): void {
    this.http.patch(`${API_URL}/regionales/${reg.id}/estado`, { activo: !reg.activo }).subscribe(() => {
      this.cargar();
      this.auth.loadMe().subscribe();
    });
  }

  abrirResetPass(u: any): void {
    this.nuevaClave = '';
    this.resetUser.set(u);
  }

  guardarResetPass(): void {
    const ru = this.resetUser();
    if (!ru) return;
    const errPass = validarPasswordSegura(this.nuevaClave);
    if (errPass) {
      this.errorMsg.set(errPass);
      return;
    }
    this.http.patch(`${API_URL}/usuarios/${ru.id}/password`, { password: this.nuevaClave }).subscribe({
      next: () => {
        this.resetUser.set(null);
        this.mensaje.set(`Contraseña actualizada para ${ru.nombreUsuario}.`);
      },
      error: (err) => this.errorMsg.set(err.error?.error || 'No se pudo restablecer la contraseña.'),
    });
  }

  toggleEstado(u: any): void {
    this.http.patch(`${API_URL}/usuarios/${u.id}/estado`, { activo: !u.activo }).subscribe(() => this.cargar());
  }

  whatsappUrl(u: any): string {
    const tel = String(u.telefono || '').replace(/\D/g, '');
    const phone = tel ? (tel.startsWith('591') ? tel : `591${tel}`) : '';
    const msg = `Hola ${u.nombreCompleto}, tu usuario en el Sistema de Control de Personal (Caja de Salud de Caminos y R.A.) es: ${u.nombreUsuario}`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }
}
