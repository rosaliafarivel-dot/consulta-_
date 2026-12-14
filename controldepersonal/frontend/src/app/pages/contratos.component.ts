import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { API_URL, AuthService } from '../core/auth.service';

@Component({
  selector: 'app-contratos',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <!-- Cabecera Gestión y Control de Contratos -->
    <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
      <div>
        <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
          <i class="bi bi-file-earmark-text me-2 text-primary"></i> Gestión y Control de Contratos
        </h4>
        <small class="text-muted">Administración, carga de PDFs e historial de contratos del personal en las 3 modalidades.</small>
      </div>
      <div class="d-flex align-items-center gap-2 flex-wrap">
        @if (auth.canEdit()) {
          <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="abrirNuevo()">
            <i class="bi bi-plus-circle me-1"></i> Nuevo Contrato / Subir PDF
          </button>
        }
        <span class="btn btn-primary btn-sm fw-semibold px-3 pe-none" style="background: #1d4ed8; border-color: #1d4ed8;">
          <i class="bi bi-file-earmark-check me-1"></i> {{ todos().length }} Contratos Registrados
        </span>
      </div>
    </div>

    <!-- 3 Tarjetas de Modalidad -->
    <div class="row g-3 mb-3">
      <div class="col-md-4">
        <div class="kpi-card kpi-clickable" (click)="filtrarMod('ITEM')">
          <div class="kpi-icon kpi-icon-green"><i class="bi bi-person-badge"></i></div>
          <div class="kpi-label">Personal por Ítem · Planta permanente</div>
          <div class="kpi-value">{{ countMod('ITEM') }}</div>
        </div>
      </div>

      <div class="col-md-4">
        <div class="kpi-card kpi-clickable" (click)="filtrarMod('LABORAL')">
          <div class="kpi-icon kpi-icon-blue"><i class="bi bi-briefcase"></i></div>
          <div class="kpi-label">Laboral · Contrato a plazo</div>
          <div class="kpi-value">{{ countMod('LABORAL') }}</div>
        </div>
      </div>

      <div class="col-md-4">
        <div class="kpi-card kpi-clickable" (click)="filtrarMod('CONSULTOR')">
          <div class="kpi-icon kpi-icon-orange"><i class="bi bi-file-earmark-person"></i></div>
          <div class="kpi-label">Consultores · En línea / Producto</div>
          <div class="kpi-value">{{ countMod('CONSULTOR') }}</div>
        </div>
      </div>
    </div>

    <!-- Barra de Filtros -->
    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body py-2 px-3">
        <!-- Fila 1: Pills Modalidad + Select Vence -->
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2 pb-2 border-bottom">
          <div class="d-flex align-items-center flex-wrap gap-2 small">
            <span class="text-muted fw-semibold"><i class="bi bi-funnel me-1"></i> Modalidad:</span>
            <button class="btn btn-sm fw-semibold" [ngClass]="filtroMod() === '' ? 'btn-dark' : 'btn-outline-secondary'" (click)="filtrarMod('')">
              <i class="bi bi-people me-1"></i> Todos <span class="badge bg-white text-dark ms-1">{{ todos().length }}</span>
            </button>
            <button class="btn btn-sm fw-semibold" [ngClass]="filtroMod() === 'ITEM' ? 'btn-success' : 'btn-outline-success'" (click)="filtrarMod('ITEM')">
              <i class="bi bi-person-badge me-1"></i> ÍTEM <span class="badge bg-success text-white ms-1">{{ countMod('ITEM') }}</span>
            </button>
            <button class="btn btn-sm fw-semibold" [ngClass]="filtroMod() === 'LABORAL' ? 'btn-primary' : 'btn-outline-primary'" (click)="filtrarMod('LABORAL')">
              <i class="bi bi-briefcase me-1"></i> LABORAL <span class="badge bg-primary text-white ms-1">{{ countMod('LABORAL') }}</span>
            </button>
            <button class="btn btn-sm fw-semibold" [ngClass]="filtroMod() === 'CONSULTOR' ? 'btn-warning text-dark' : 'btn-outline-warning text-dark'" (click)="filtrarMod('CONSULTOR')">
              <i class="bi bi-file-earmark-person me-1"></i> CONSULTORES <span class="badge bg-warning text-dark ms-1">{{ countMod('CONSULTOR') }}</span>
            </button>
          </div>

          <div class="d-flex align-items-center gap-2 small">
            <span class="text-muted">Vence:</span>
            <select class="form-select form-select-sm" style="width: 155px;" [ngModel]="filtroPlazo()" (ngModelChange)="filtroPlazo.set($event)">
              <option value="">— Todos los plazos —</option>
              <option value="porVencer">Por vencer (≤ 30d)</option>
              <option value="vencidos">Vencidos</option>
              <option value="indefinido">Indefinidos (S/N)</option>
            </select>
          </div>
        </div>

        <!-- Fila 2: Buscador + Limpiar + Mostrando X de Y -->
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div class="d-flex align-items-center gap-2 flex-grow-1" style="max-width: 680px;">
            <div class="input-group input-group-sm">
              <span class="input-group-text bg-transparent"><i class="bi bi-search"></i></span>
              <input type="text" class="form-control" [(ngModel)]="busqueda" placeholder="Buscar por funcionario, CI o cargo..." />
            </div>
            <button class="btn btn-sm btn-outline-secondary text-nowrap" (click)="limpiar()">
              <i class="bi bi-x-circle me-1"></i> Limpiar
            </button>
          </div>
          <span class="badge bg-success-subtle text-success border border-success-subtle px-3 py-2">
            <i class="bi bi-check-circle-fill me-1"></i> Mostrando {{ lista().length }} de {{ todos().length }} contratos
          </span>
        </div>
      </div>
    </div>

    <!-- Tabla de Contratos -->
    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light">
            <tr>
              <th>Funcionario</th>
              <th>C.I.</th>
              <th>Cargo</th>
              <th>Modalidad</th>
              <th>Nro. Contrato</th>
              <th>Monto (Bs.)</th>
              <th>Inicio</th>
              <th>Fin / Vencimiento</th>
              <th>Estado / Alerta</th>
              <th class="text-end">Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (c of lista(); track c.id) {
              <tr>
                <td class="fw-bold text-uppercase">
                  <i class="bi bi-person text-muted me-1"></i> {{ c.empleado?.apellido }} {{ c.empleado?.nombre }}
                </td>
                <td>{{ c.empleado?.ci || '—' }}</td>
                <td><span class="badge bg-light text-dark border">{{ c.cargo || c.empleado?.cargo || '—' }}</span></td>
                <td>
                  <span class="badge" [ngClass]="modBadgeClass(c.empleado?.tipoContrato?.nombre)">
                    {{ modCorta(c.empleado?.tipoContrato?.nombre) }}
                  </span>
                </td>
                <td class="fw-bold text-danger">{{ c.nContrato || ('#' + c.id) }}</td>
                <td class="fw-bold text-success">Bs. {{ formatMonto(c.monto) }}</td>
                <td class="text-nowrap">{{ c.fechaInicio | date:'dd/MM/yyyy':'UTC' }}</td>
                <td class="text-nowrap fw-semibold">{{ c.fechaFin ? (c.fechaFin | date:'dd/MM/yyyy':'UTC') : 'S/N' }}</td>
                <td>
                  @if (c.estado !== 'Vigente') {
                    <span class="badge bg-secondary">{{ c.estado }}</span>
                  } @else if (!c.fechaFin) {
                    <span class="badge bg-success">Vigente (S/N)</span>
                  } @else {
                    @let d = diasRestantes(c.fechaFin);
                    <span class="badge" [ngClass]="d < 0 ? 'bg-danger' : d <= 30 ? 'bg-warning text-dark' : 'bg-success'">
                      {{ d < 0 ? ('Vencido (' + (-d) + 'd)') : d <= 30 ? ('Por vencer (' + d + 'd)') : ('Vigente (' + d + 'd)') }}
                    </span>
                  }
                </td>
                <td class="text-end text-nowrap">
                  <a class="btn btn-sm btn-outline-secondary me-1" [routerLink]="['/contratos/empleado', c.idEmpleado]" title="Ver detalle e historial de contratos">
                    <i class="bi bi-eye"></i>
                  </a>
                  @if (auth.canEdit()) {
                    @if (modKey(c.empleado?.tipoContrato?.nombre) === 'LABORAL' && c.estado === 'Vigente') {
                      <button class="btn btn-sm btn-outline-success me-1" title="Renovar contrato LABORAL" (click)="abrirRenovar(c)">
                        <i class="bi bi-arrow-clockwise"></i>
                      </button>
                    }
                    <button class="btn btn-sm btn-outline-primary" title="Editar contrato" (click)="abrirEditar(c)">
                      <i class="bi bi-pencil"></i>
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="10" class="text-center text-muted py-4">Sin contratos encontrados con los filtros aplicados.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- MODAL NUEVO / EDITAR CONTRATO + SUBIR PDF -->
    @if (mostrarModal()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="mostrarModal.set(false)">
        <div class="modal-dialog modal-lg modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header" style="background: #0d2847; color: #fff;">
              <h6 class="modal-title fw-bold mb-0">
                <i class="bi bi-file-earmark-plus me-2"></i>
                {{ form.id ? 'Editar contrato' : 'Nuevo contrato' }}
              </h6>
              <button type="button" class="btn-close btn-close-white" (click)="mostrarModal.set(false)"></button>
            </div>
            <div class="modal-body">
              @if (error()) {
                <div class="alert alert-danger py-2 small">{{ error() }}</div>
              }
              <div class="row g-3">
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1">Funcionario *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.idEmpleado" (ngModelChange)="onEmpleadoSeleccionado($event)" [disabled]="!!form.id">
                    <option [ngValue]="null">— Seleccione un funcionario —</option>
                    @for (e of empleados(); track e.id) {
                      <option [ngValue]="e.id">{{ e.apellido }} {{ e.nombre }} (CI: {{ e.ci }})</option>
                    }
                  </select>
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1">Tipo de contrato *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.tipoContratoNombre" (ngModelChange)="onTipoContratoChange($event)">
                    <option value="">— Seleccionar —</option>
                    <option value="PERSONAL POR ÍTEM">PERSONAL POR ÍTEM</option>
                    <option value="LABORAL">LABORAL</option>
                    <option value="CONSULTOR">CONSULTORÍA EN LÍNEA / PRODUCTO</option>
                  </select>
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1"><i class="bi bi-briefcase me-1 text-primary"></i> Cargo del Funcionario</label>
                  <input class="form-control form-control-sm bg-light" [(ngModel)]="form.cargo" placeholder="Cargo asignado en Empleados" />
                  <div class="form-text" style="font-size: 0.7rem;">Fuente única de verdad: Ficha del Empleado.</div>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Número de contrato</label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.nContrato" placeholder="Ej: 2026-0001" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1"><i class="bi bi-cash-stack me-1 text-success"></i> Monto (Bs.)</label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text text-success fw-bold">Bs.</span>
                    <input type="number" step="0.01" class="form-control" [(ngModel)]="form.monto" placeholder="Ej: 4500.00" />
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Fecha de inicio *</label>
                  <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaInicio" (ngModelChange)="onFechaInicioChange($event)" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">{{ esFormItem() ? 'Vigencia del contrato' : 'Fecha de fin' }}</label>
                  @if (esFormItem()) {
                    <div class="form-control form-control-sm text-center fw-bold text-success" style="background: #ecfdf5; border-color: #6ee7b7;">
                      ∞ Indefinido (Sin fecha de fin)
                    </div>
                  } @else {
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaFin" />
                  }
                </div>
                @if (esFormItem()) {
                  <div class="col-12">
                    <div class="alert alert-info py-2 px-3 small mb-0">
                      <i class="bi bi-info-circle-fill me-1"></i>
                      <strong>Personal por ÍTEM (Reglamento Interno — Art. 20):</strong> Sin fecha de fin. Tiene <strong>1 año de prueba (0 días de vacación)</strong>; al cumplir 1 año se calculan sus vacaciones según antigüedad: <strong>1–5 años = 18 días</strong> · <strong>5–10 años = 24 días</strong> · <strong>&gt;10 años = 36 días hábiles</strong> (acumulación máx. 2 años).
                    </div>
                  </div>
                } @else if (esFormLaboral()) {
                  <div class="col-12">
                    <div class="alert alert-primary py-2 px-3 small mb-0">
                      <i class="bi bi-calendar-check me-1"></i>
                      <strong>Personal LABORAL:</strong> El contrato concluye el <strong>31 de diciembre</strong> de la gestión en curso y se renueva cada año según decisión de Recursos Humanos.
                    </div>
                  </div>
                }
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1"><i class="bi bi-file-earmark-pdf-fill text-danger me-1"></i> Subir Contrato (PDF)</label>
                  <input type="file" accept=".pdf" class="form-control form-control-sm" (change)="onFile($event)" />
                  <div class="form-text" style="font-size: 0.7rem;">Solo formato PDF (máx. 10 MB). Opcional si ya se encuentra cargado.</div>
                </div>
              </div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-outline-secondary btn-sm px-3" (click)="mostrarModal.set(false)">Cerrar</button>
              <button class="btn btn-sm fw-semibold text-white px-4" style="background: #0d2847;" [disabled]="guardando()" (click)="guardar()">
                <i class="bi bi-save me-1"></i> {{ guardando() ? 'Guardando...' : 'Guardar Contrato' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }
    <!-- MODAL RENOVAR CONTRATO LABORAL -->
    @if (renovarTarget(); as rt) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="renovarTarget.set(null)">
        <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header" style="background: #0d2847; color: #fff;">
              <h6 class="modal-title fw-bold mb-0">
                <i class="bi bi-arrow-clockwise text-warning me-2"></i> Renovar Contrato LABORAL
              </h6>
              <button type="button" class="btn-close btn-close-white" (click)="renovarTarget.set(null)"></button>
            </div>
            <div class="modal-body">
              @if (errorRenovar()) {
                <div class="alert alert-danger py-2 small">{{ errorRenovar() }}</div>
              }
              <div class="alert alert-light border py-2 px-3 small mb-3">
                <div class="fw-bold">{{ rt.empleado?.apellido }} {{ rt.empleado?.nombre }}</div>
                <div class="text-muted">Contrato anterior: <strong>{{ rt.nContrato || ('#' + rt.id) }}</strong> (hasta {{ rt.fechaFin ? (rt.fechaFin | date:'dd/MM/yyyy':'UTC') : '—' }})</div>
              </div>
              <div class="row g-2">
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Nuevo N° de contrato</label>
                  <input class="form-control form-control-sm" [(ngModel)]="renovarForm.nContrato" placeholder="Ej: 2027-001" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Monto (Bs.)</label>
                  <input type="number" step="0.01" class="form-control form-control-sm" [(ngModel)]="renovarForm.monto" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Fecha de inicio *</label>
                  <input type="date" class="form-control form-control-sm" [(ngModel)]="renovarForm.fechaInicio" (ngModelChange)="onRenovarInicioChange($event)" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Fecha de fin (31/12) *</label>
                  <input type="date" class="form-control form-control-sm" [(ngModel)]="renovarForm.fechaFin" />
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1">Cargo</label>
                  <input class="form-control form-control-sm" [(ngModel)]="renovarForm.cargo" />
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1">Contrato renovado (PDF opcional)</label>
                  <input type="file" accept=".pdf" class="form-control form-control-sm" (change)="onFileRenovar($event)" />
                </div>
              </div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-outline-secondary btn-sm px-3" (click)="renovarTarget.set(null)">Cancelar</button>
              <button class="btn btn-success btn-sm fw-semibold px-4" [disabled]="renovando()" (click)="confirmarRenovar()">
                <i class="bi bi-check-circle me-1"></i> {{ renovando() ? 'Renovando...' : 'Confirmar Renovación' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .mod-kpi-card {
      border-radius: 12px;
      cursor: pointer;
      transition: transform 0.15s ease;
    }
    .mod-kpi-card:hover {
      transform: translateY(-2px);
    }
    .mod-circle-icon {
      width: 42px;
      height: 42px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.15rem;
      flex-shrink: 0;
    }
  `],
})
export class ContratosComponent implements OnInit {
  todos = signal<any[]>([]);
  empleados = signal<any[]>([]);
  filtroMod = signal<string>('');
  filtroPlazo = signal<string>('');
  busqueda = '';

  mostrarModal = signal(false);
  guardando = signal(false);
  error = signal('');
  archivo: File | null = null;
  form: any = {};

  renovarTarget = signal<any>(null);
  renovando = signal(false);
  errorRenovar = signal('');
  archivoRenovar: File | null = null;
  renovarForm: any = {};

  lista = computed(() => {
    const mod = this.filtroMod();
    const plazo = this.filtroPlazo();
    const term = this.busqueda.trim().toLowerCase();

    return this.todos().filter((c) => {
      if (mod && this.modKey(c.empleado?.tipoContrato?.nombre) !== mod) return false;
      if (plazo === 'indefinido' && c.fechaFin) return false;
      if (plazo === 'porVencer') {
        if (!c.fechaFin) return false;
        const d = this.diasRestantes(c.fechaFin);
        if (d < 0 || d > 30) return false;
      }
      if (plazo === 'vencidos') {
        if (!c.fechaFin || this.diasRestantes(c.fechaFin) >= 0) return false;
      }
      if (term) {
        const txt = `${c.nContrato} ${c.cargo} ${c.empleado?.nombre} ${c.empleado?.apellido} ${c.empleado?.ci}`.toLowerCase();
        if (!txt.includes(term)) return false;
      }
      return true;
    });
  });

  constructor(private http: HttpClient, public auth: AuthService) {}

  ngOnInit(): void {
    this.cargar();
    this.http.get<any[]>(`${API_URL}/empleados`).subscribe((res) => this.empleados.set(res));
  }

  cargar(): void {
    this.http.get<any[]>(`${API_URL}/contratos`).subscribe((res) => this.todos.set(res));
  }

  modKey(nombre?: string | null): 'ITEM' | 'LABORAL' | 'CONSULTOR' {
    const n = (nombre || '').toUpperCase();
    if (n.includes('CONSULTOR')) return 'CONSULTOR';
    if (n.includes('LABORAL') || n.includes('EVENTUAL')) return 'LABORAL';
    return 'ITEM';
  }

  modCorta(nombre?: string | null): string {
    const k = this.modKey(nombre);
    return k === 'ITEM' ? 'ÍTEM' : k;
  }

  modBadgeClass(nombre?: string | null): string {
    const k = this.modKey(nombre);
    if (k === 'ITEM') return 'bg-success-subtle text-success border border-success-subtle';
    if (k === 'CONSULTOR') return 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
    return 'bg-primary-subtle text-primary border border-primary-subtle';
  }

  countMod(key: string): number {
    return this.todos().filter((c) => this.modKey(c.empleado?.tipoContrato?.nombre) === key).length;
  }

  filtrarMod(m: string): void {
    this.filtroMod.set(m);
  }

  limpiar(): void {
    this.busqueda = '';
    this.filtroMod.set('');
    this.filtroPlazo.set('');
  }

  abrirNuevo(): void {
    this.error.set('');
    this.archivo = null;
    this.form = {
      id: null,
      idEmpleado: null,
      nContrato: '',
      cargo: '',
      monto: 0,
      fechaInicio: new Date().toISOString().slice(0, 10),
      fechaFin: '',
      estado: 'Vigente',
    };
    this.mostrarModal.set(true);
  }

  abrirEditar(c: any): void {
    this.error.set('');
    this.archivo = null;
    const k = this.modKey(c.empleado?.tipoContrato?.nombre);
    this.form = {
      id: c.id,
      idEmpleado: c.idEmpleado,
      tipoContratoNombre: k === 'ITEM' ? 'PERSONAL POR ÍTEM' : k,
      nContrato: c.nContrato || '',
      cargo: c.cargo || '',
      monto: c.monto ?? 0,
      fechaInicio: c.fechaInicio ? String(c.fechaInicio).slice(0, 10) : '',
      fechaFin: k === 'ITEM' ? '' : (c.fechaFin ? String(c.fechaFin).slice(0, 10) : ''),
      estado: c.estado || 'Vigente',
    };
    this.mostrarModal.set(true);
  }

  esFormItem(): boolean {
    const t = String(this.form?.tipoContratoNombre || '').toUpperCase();
    return t.includes('ITEM') || t.includes('ÍTEM');
  }

  esFormLaboral(): boolean {
    const t = String(this.form?.tipoContratoNombre || '').toUpperCase();
    return t.includes('LABORAL') || t.includes('EVENTUAL');
  }

  private sugerirFinLaboral(fechaInicio: string): string {
    const anio = (fechaInicio || new Date().toISOString().slice(0, 10)).slice(0, 4);
    return `${anio}-12-31`;
  }

  onTipoContratoChange(val: string): void {
    const u = String(val || '').toUpperCase();
    if (u.includes('ÍTEM') || u.includes('ITEM')) {
      this.form.fechaFin = '';
    } else if (u.includes('LABORAL') || u.includes('EVENTUAL')) {
      if (!this.form.id || !this.form.fechaFin) {
        this.form.fechaFin = this.sugerirFinLaboral(this.form.fechaInicio);
      }
    }
  }

  onFechaInicioChange(val: string): void {
    if (this.esFormLaboral() && !this.form.id && val) {
      this.form.fechaFin = this.sugerirFinLaboral(val);
    }
  }

  onEmpleadoSeleccionado(id: number | null): void {
    const emp = this.empleados().find((e) => e.id === Number(id));
    if (emp) {
      this.form.cargo = emp.cargo || '';
      this.form.monto = emp.monto ?? 0;
      const k = this.modKey(emp.tipoContrato?.nombre);
      this.form.tipoContratoNombre = k === 'ITEM' ? 'PERSONAL POR ÍTEM' : k;
      if (k === 'ITEM') this.form.fechaFin = '';
      else if (k === 'LABORAL') this.form.fechaFin = this.sugerirFinLaboral(this.form.fechaInicio);
    }
  }

  abrirRenovar(c: any): void {
    this.errorRenovar.set('');
    this.archivoRenovar = null;
    const anioAnt = c.fechaFin ? Number(String(c.fechaFin).slice(0, 4)) : new Date().getFullYear();
    const anioNuevo = anioAnt + 1;
    this.renovarForm = {
      nContrato: '',
      cargo: c.cargo || '',
      monto: c.monto ?? 0,
      fechaInicio: `${anioNuevo}-01-01`,
      fechaFin: `${anioNuevo}-12-31`,
    };
    this.renovarTarget.set(c);
  }

  onRenovarInicioChange(val: string): void {
    if (val) {
      this.renovarForm.fechaFin = `${val.slice(0, 4)}-12-31`;
    }
  }

  onFileRenovar(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.archivoRenovar = input.files?.[0] || null;
  }

  confirmarRenovar(): void {
    const rt = this.renovarTarget();
    if (!rt) return;
    this.errorRenovar.set('');
    if (!this.renovarForm.fechaInicio || !this.renovarForm.fechaFin) {
      this.errorRenovar.set('Fecha de inicio y fecha de fin son obligatorias.');
      return;
    }
    const fd = new FormData();
    Object.entries(this.renovarForm).forEach(([k, v]) => {
      if (v !== null && v !== undefined) fd.append(k, String(v));
    });
    if (this.archivoRenovar) fd.append('archivo', this.archivoRenovar);

    this.renovando.set(true);
    this.http.post(`${API_URL}/contratos/${rt.id}/renovar`, fd).subscribe({
      next: () => {
        this.renovando.set(false);
        this.renovarTarget.set(null);
        this.cargar();
      },
      error: (err) => {
        this.renovando.set(false);
        this.errorRenovar.set(err?.error?.error || 'No se pudo renovar el contrato.');
      },
    });
  }

  onFile(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.archivo = input.files?.[0] || null;
  }

  guardar(): void {
    this.error.set('');
    if (!this.form.idEmpleado || !this.form.fechaInicio) {
      this.error.set('Funcionario y fecha de inicio son obligatorios.');
      return;
    }

    const fd = new FormData();
    Object.entries(this.form).forEach(([k, v]) => {
      if (k !== 'id' && v !== null && v !== undefined) fd.append(k, String(v));
    });
    if (this.archivo) fd.append('archivo', this.archivo);

    this.guardando.set(true);
    const req = this.form.id
      ? this.http.put(`${API_URL}/contratos/${this.form.id}`, fd)
      : this.http.post(`${API_URL}/contratos`, fd);

    req.subscribe({
      next: () => {
        this.guardando.set(false);
        this.mostrarModal.set(false);
        this.cargar();
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(err?.error?.error || 'No se pudo guardar el contrato.');
      },
    });
  }

  diasRestantes(fechaFin: string): number {
    const fin = new Date(fechaFin);
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    return Math.ceil((fin.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24));
  }

  formatMonto(v: any): string {
    return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
