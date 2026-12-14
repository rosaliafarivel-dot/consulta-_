import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { API_URL, AuthService } from '../core/auth.service';

type SeccionAdenda = 'portada' | 'laboral' | 'consultor';

@Component({
  selector: 'app-adendas',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <!-- ==================== VISTA 1: PORTADA ADENDAS Y MODIFICATORIOS ==================== -->
    @if (seccion() === 'portada') {
      <div class="mb-4">
        <h4 class="fw-bold mb-1" style="color: var(--csc-blue);">
          <i class="bi bi-file-earmark-diff me-2 text-primary"></i> Adendas y Modificatorios
        </h4>
        <small class="text-muted">Administración de adendas laborales y contratos modificatorios de consultoría</small>
      </div>

      <div class="row g-4 mb-3">
        <!-- Tarjeta 1: ADENDAS LABORALES -->
        <div class="col-md-6">
          <div class="card h-100 border-0 shadow-sm hub-card position-relative" (click)="abrirSeccion('laboral')">
            @if (vigentesLaboral() > 0) {
              <span class="badge bg-primary position-absolute top-0 end-0 m-3 px-2 py-1">{{ vigentesLaboral() }} vigentes</span>
            }
            <div class="card-body p-4 text-center">
              <div class="hub-icon-wrap mb-3" style="background: rgba(37, 99, 235, 0.12);">
                <i class="bi bi-briefcase text-primary" style="font-size: 36px;"></i>
              </div>
              <h5 class="fw-bold mb-2" style="color: var(--csc-blue);">ADENDAS LABORALES</h5>
              <p class="text-muted small mb-4">Ampliaciones de plazo y adendas para personal contratado bajo modalidad laboral.</p>
              <span class="btn btn-primary btn-sm px-4 fw-semibold">
                <i class="bi bi-folder2-open me-1"></i> Ver adendas
              </span>
            </div>
          </div>
        </div>

        <!-- Tarjeta 2: CONTRATOS MODIFICATORIOS -->
        <div class="col-md-6">
          <div class="card h-100 border-0 shadow-sm hub-card position-relative" (click)="abrirSeccion('consultor')">
            @if (vigentesConsultor() > 0) {
              <span class="badge bg-primary position-absolute top-0 end-0 m-3 px-2 py-1">{{ vigentesConsultor() }} vigentes</span>
            }
            <div class="card-body p-4 text-center">
              <div class="hub-icon-wrap mb-3" style="background: rgba(2, 132, 199, 0.12);">
                <i class="bi bi-file-earmark-person text-info" style="font-size: 36px;"></i>
              </div>
              <h5 class="fw-bold mb-2" style="color: var(--csc-blue);">CONTRATOS MODIFICATORIOS</h5>
              <p class="text-muted small mb-4">Contratos modificatorios para consultores (máximo 2 contratos modificatorios por contrato).</p>
              <span class="btn btn-primary btn-sm px-4 fw-semibold">
                <i class="bi bi-folder2-open me-1"></i> Ver modificatorios
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="alert alert-info border-info-subtle d-flex align-items-center gap-2 py-2 px-3 small shadow-sm">
        <i class="bi bi-info-circle-fill text-info"></i>
        <span>
          <strong>Administración de Adendas y Modificatorios:</strong> seleccione una modalidad para consultar y administrar las adendas laborales o los contratos modificatorios de consultoría.
        </span>
      </div>
    }

    <!-- ==================== VISTA 2: MÓDULO ADENDAS LABORALES / MODIFICATORIOS ==================== -->
    @if (seccion() !== 'portada') {
      <div class="d-flex justify-content-between align-items-start mb-3 flex-wrap gap-2">
        <div>
          <span class="badge bg-dark mb-1" style="font-size: 0.68rem;">
            <i class="bi bi-briefcase me-1"></i>
            {{ seccion() === 'laboral' ? 'MODALIDAD LABORAL' : 'MODALIDAD CONSULTORÍA' }}
          </span>
          <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
            <i class="bi bi-file-earmark-diff me-2 text-primary"></i>
            {{ seccion() === 'laboral' ? 'Módulo de Adendas Laborales' : 'Módulo de Contratos Modificatorios' }}
          </h4>
          <small class="text-muted">
            {{ seccion() === 'laboral'
              ? 'Registro, control de ampliaciones de plazo, montos ajustados y archivo digital exclusivo para contratos de personal laboral.'
              : 'Registro y control de contratos modificatorios para consultores en línea / por producto (máximo 2 por contrato).' }}
          </small>
        </div>

        <div class="d-flex align-items-center gap-2 flex-wrap">
          <button class="btn btn-outline-primary btn-sm fw-semibold" (click)="seccion.set('portada')">
            <i class="bi bi-grid me-1"></i> Volver a Adendas y Modificatorios
          </button>
          <a routerLink="/contratos" class="btn btn-outline-secondary btn-sm">
            ← Ir a Contratos
          </a>
          @if (auth.canEdit()) {
            <button class="btn btn-sm fw-semibold text-white px-3" style="background: #0d2847;" (click)="abrirCrear()">
              <i class="bi bi-plus-circle me-1"></i>
              {{ seccion() === 'laboral' ? '+ Nueva Adenda Laboral' : '+ Nuevo Contrato Modificatorio' }}
            </button>
          }
        </div>
      </div>

      <!-- 4 KPIs -->
      <div class="row g-3 mb-3">
        <div class="col-6 col-md-3">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-blue"><i class="bi bi-file-earmark-text"></i></div>
            <div class="kpi-label">Total {{ seccion() === 'laboral' ? 'Adendas' : 'Modificatorios' }}</div>
            <div class="kpi-value">{{ adendasSeccion().length }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-green"><i class="bi bi-check2-all"></i></div>
            <div class="kpi-label">Vigentes</div>
            <div class="kpi-value">{{ vigentesSeccion() }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-slate"><i class="bi bi-archive"></i></div>
            <div class="kpi-label">Concluidas / Cerradas</div>
            <div class="kpi-value">{{ adendasSeccion().length - vigentesSeccion() }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-orange"><i class="bi bi-people"></i></div>
            <div class="kpi-label">Personal con {{ seccion() === 'laboral' ? 'Adenda' : 'Modificatorio' }}</div>
            <div class="kpi-value">{{ personalUnicoSeccion() }}</div>
          </div>
        </div>
      </div>

      @if (mensaje()) { <div class="alert alert-success py-2 small">{{ mensaje() }}</div> }
      @if (error()) { <div class="alert alert-danger py-2 small">{{ error() }}</div> }

      <!-- Buscador + Estado + Filtrar -->
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body py-2 px-3">
          <div class="row g-2 align-items-center">
            <div class="col-md-7">
              <div class="input-group input-group-sm">
                <span class="input-group-text bg-transparent"><i class="bi bi-search"></i></span>
                <input class="form-control" [(ngModel)]="busqueda" (keyup.enter)="cargar()" placeholder="Buscar por N° Adenda, Funcionario, N° Contrato, C.I. o objeto..." />
              </div>
            </div>
            <div class="col-md-3">
              <select class="form-select form-select-sm" [ngModel]="filtroEstado()" (ngModelChange)="filtroEstado.set($event)">
                <option value="">— Todos los estados —</option>
                <option value="Vigente">Vigente</option>
                <option value="Anulada">Anulada / Concluida</option>
              </select>
            </div>
            <div class="col-md-2">
              <button class="btn btn-primary btn-sm w-100 fw-semibold" (click)="cargar()">
                <i class="bi bi-funnel me-1"></i> Filtrar
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Tabla Listado -->
      <div class="card border-0 shadow-sm">
        <div class="card-header bg-transparent d-flex justify-content-between align-items-center py-2 px-3 small">
          <span class="fw-bold">
            <i class="bi bi-table me-1"></i>
            {{ seccion() === 'laboral' ? 'Listado de Adendas Laborales' : 'Listado de Contratos Modificatorios' }}
            <span class="badge bg-secondary ms-1">{{ filtradas().length }} registros</span>
          </span>
          <span class="text-muted">Ordenado cronológicamente por vencimiento ampliado</span>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>N° Adenda</th>
                <th>Personal</th>
                <th>Contrato Origen</th>
                <th>Vencimiento Original</th>
                <th>Nueva Fecha Fin Ampliada</th>
                <th>Monto</th>
                <th>Estado</th>
                <th class="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (a of filtradas(); track a.id) {
                <tr>
                  <td class="fw-bold text-primary">{{ a.nroAdenda }}</td>
                  <td>
                    <div class="fw-bold text-uppercase">{{ a.empleado?.apellido }} {{ a.empleado?.nombre }}</div>
                    <div class="text-muted" style="font-size: 0.72rem;">CI: {{ a.empleado?.ci }}</div>
                  </td>
                  <td><span class="badge bg-light text-dark border">{{ a.contrato?.nContrato || ('#' + a.idContrato) }}</span></td>
                  <td class="text-nowrap">{{ a.fechaInicioAmpliada | date:'dd/MM/yyyy':'UTC' }}</td>
                  <td class="text-nowrap fw-semibold text-primary">{{ a.fechaFinAmpliada | date:'dd/MM/yyyy':'UTC' }}</td>
                  <td class="fw-bold text-success">{{ a.montoAjustado ? ('Bs. ' + (a.montoAjustado | number:'1.2-2')) : '—' }}</td>
                  <td><span class="badge" [ngClass]="a.estado === 'Vigente' ? 'bg-success' : 'bg-secondary'">{{ a.estado }}</span></td>
                  <td class="text-end text-nowrap">
                    @if (a.rutaArchivo) {
                      <button class="btn btn-sm btn-outline-danger me-1" title="Ver PDF" (click)="verPdf(a.rutaArchivo, 'Adenda ' + a.nroAdenda)">
                        <i class="bi bi-file-earmark-pdf"></i>
                      </button>
                    }
                    @if (auth.canEdit() && a.estado === 'Vigente') {
                      <button class="btn btn-sm btn-outline-danger" (click)="anular(a)" title="Anular"><i class="bi bi-x-circle"></i></button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="8" class="text-center py-5">
                    <div class="text-muted fs-2 mb-2"><i class="bi bi-file-earmark-plus"></i></div>
                    <div class="fw-semibold text-muted mb-1">
                      No se encontraron {{ seccion() === 'laboral' ? 'adendas laborales' : 'contratos modificatorios' }} registrados
                    </div>
                    <div class="small text-muted mb-3">Aún no se han registrado registros en esta modalidad.</div>
                    @if (auth.canEdit()) {
                      <button class="btn btn-sm text-white fw-semibold px-3" style="background: #0d2847;" (click)="abrirCrear()">
                        <i class="bi bi-plus-circle me-1"></i>
                        {{ seccion() === 'laboral' ? 'Registrar Primera Adenda' : 'Registrar Primer Modificatorio' }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    <!-- ==================== MODAL NUEVA ADENDA / MODIFICATORIO ==================== -->
    @if (mostrarCrear()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="mostrarCrear.set(false)">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header" style="background: #0d2847; color: #fff;">
              <h6 class="modal-title fw-bold mb-0">
                <i class="bi bi-file-earmark-diff text-warning me-2"></i>
                {{ seccion() === 'consultor' ? 'Nuevo Contrato Modificatorio' : 'Nueva Adenda Laboral' }}
              </h6>
              <button type="button" class="btn-close btn-close-white" (click)="mostrarCrear.set(false)"></button>
            </div>
            <div class="modal-body">
              @if (error()) {
                <div class="alert alert-danger py-2 small mb-3">
                  <i class="bi bi-exclamation-triangle-fill me-1"></i> {{ error() }}
                </div>
              }
              <div class="alert alert-warning py-2 small mb-3">
                <i class="bi bi-info-circle-fill me-1"></i>
                Este registro amplía la vigencia del contrato sin alterar su tipo ni causar inconsistencias de base de datos.
              </div>
              <div class="row g-3">
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1">Seleccionar Contrato Activo *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.idContrato" (ngModelChange)="onContrato($event)">
                    <option [ngValue]="null">— Seleccione un funcionario / contrato origen —</option>
                    @for (c of contratosSeccion(); track c.id) {
                      <option [ngValue]="c.id" [disabled]="seccion() === 'consultor' && (c.adendas?.length || 0) >= 2">
                        {{ c.nContrato || ('#' + c.id) }} · {{ c.empleado?.apellido }} {{ c.empleado?.nombre }}
                        (vence {{ c.fechaFin ? (c.fechaFin | date:'dd/MM/yyyy':'UTC') : 'S/N' }})@if (seccion() === 'consultor') { · {{ c.adendas?.length || 0 }}/2 mod.}
                      </option>
                    }
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">{{ seccion() === 'consultor' ? 'N° de Contrato Modificatorio *' : 'N° de Adenda *' }}</label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text">#</span>
                    <input class="form-control" [(ngModel)]="form.nroAdenda" [placeholder]="seccion() === 'consultor' ? 'Ej. CM-01/2026' : 'Ej. ADENDA 01/2026 o AD-01'" />
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">{{ seccion() === 'consultor' ? 'Estado del Modificatorio (Automático por fecha)' : 'Estado de la Adenda (Automático por fecha)' }}</label>
                  <div class="form-control form-control-sm bg-light d-flex align-items-center">
                    <span class="badge" [ngClass]="estadoAutomatico().cls">{{ estadoAutomatico().texto }}</span>
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Fecha Inicio de Ampliación *</label>
                  <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaInicioAmpliada" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">Nueva Fecha Fin Ampliada *</label>
                  <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaFinAmpliada" />
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1">Monto Ajustado / Total (Bs.) <span class="text-muted fw-normal">(Opcional si no varía el monto)</span></label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text fw-bold">Bs.</span>
                    <input type="number" step="0.01" class="form-control" [(ngModel)]="form.montoAjustado" placeholder="Dejar en blanco si mantiene el monto contractual original" />
                  </div>
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1">{{ seccion() === 'consultor' ? 'Objeto / Justificación del Modificatorio *' : 'Objeto / Justificación de la Adenda *' }}</label>
                  <textarea rows="3" class="form-control form-control-sm" [(ngModel)]="form.objetoAdenda" placeholder="Describa el objeto de la ampliación de plazo, modificaciones contractuales o justificación institucional..."></textarea>
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1">{{ seccion() === 'consultor' ? 'Documento Digitalizado del Modificatorio (PDF)' : 'Documento Digitalizado de la Adenda (PDF)' }}</label>
                  <input type="file" accept=".pdf" class="form-control form-control-sm" (change)="onFile($event)" />
                  <div class="form-text text-danger" style="font-size: 0.7rem;">
                    <i class="bi bi-file-earmark-pdf me-1"></i> {{ seccion() === 'consultor' ? 'Adjunte el documento escaneado del contrato modificatorio firmado (formato PDF, máx. 15MB).' : 'Adjunte el documento escaneado de la adenda firmada (formato PDF, máx. 15MB).' }}
                  </div>
                </div>
              </div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-outline-secondary btn-sm" (click)="mostrarCrear.set(false)">Cancelar</button>
              <button class="btn btn-sm fw-semibold text-white px-4" style="background: #0d2847;" [disabled]="guardando()" (click)="crear()">
                <i class="bi bi-save me-1"></i> {{ seccion() === 'consultor' ? 'Guardar Modificatorio' : 'Guardar Adenda' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL VISOR PDF -->
    @if (pdfUrl()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="pdfUrl.set(null)">
        <div class="modal-dialog modal-xl modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header" style="background: #0d2847; color: #fff;">
              <h6 class="modal-title fw-bold mb-0"><i class="bi bi-file-earmark-pdf-fill text-danger me-2"></i> {{ pdfTitulo() }}</h6>
              <button type="button" class="btn-close btn-close-white" (click)="pdfUrl.set(null)"></button>
            </div>
            <div class="modal-body p-0" style="height: 75vh;">
              <iframe [src]="pdfUrl()!" width="100%" height="100%" style="border: 0;"></iframe>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .hub-card {
      border-radius: 16px;
      cursor: pointer;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .hub-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 12px 24px rgba(15, 23, 42, 0.1) !important;
    }
    .hub-icon-wrap {
      width: 76px;
      height: 76px;
      margin: 0 auto;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .kpi-circle {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
  `],
})
export class AdendasComponent implements OnInit {
  seccion = signal<SeccionAdenda>('portada');
  adendas = signal<any[]>([]);
  contratos = signal<any[]>([]);
  mostrarCrear = signal(false);
  guardando = signal(false);
  mensaje = signal('');
  error = signal('');
  busqueda = '';
  filtroEstado = signal('');
  archivo: File | null = null;
  pdfUrl = signal<SafeResourceUrl | null>(null);
  pdfTitulo = signal('');
  form: any = this.formVacio();

  esConsultorContrato(c: any): boolean {
    const tc = String(c?.empleado?.tipoContrato?.nombre || '').toUpperCase();
    return tc.includes('CONSULTOR') || c?.empleado?.idTipoContrato === 3;
  }

  esConsultorAdenda(a: any): boolean {
    const n = String(a?.nroAdenda || '').toUpperCase();
    const o = String(a?.objetoAdenda || '').toUpperCase();
    const tc = String(a?.empleado?.tipoContrato?.nombre || '').toUpperCase();
    return n.includes('MOD') || n.includes('CM') || o.includes('CONSULTOR') || tc.includes('CONSULTOR') || a?.empleado?.idTipoContrato === 3;
  }

  contratosSeccion = computed(() => {
    const s = this.seccion();
    if (s === 'consultor') return this.contratos().filter((c) => this.esConsultorContrato(c));
    if (s === 'laboral') {
      return this.contratos().filter((c) => {
        if (this.esConsultorContrato(c)) return false;
        const tc = String(c?.empleado?.tipoContrato?.nombre || '').toUpperCase();
        if (tc.includes('ITEM') || tc.includes('ÍTEM')) return false;
        // Laboral indefinido (sin fechaFin) no tiene renovación/adenda
        return Boolean(c?.fechaFin);
      });
    }
    return this.contratos();
  });

  vigentesLaboral = computed(() => this.adendas().filter((a) => !this.esConsultorAdenda(a) && a.estado === 'Vigente').length);
  vigentesConsultor = computed(() => this.adendas().filter((a) => this.esConsultorAdenda(a) && a.estado === 'Vigente').length);

  adendasSeccion = computed(() => {
    const s = this.seccion();
    if (s === 'laboral') return this.adendas().filter((a) => !this.esConsultorAdenda(a));
    if (s === 'consultor') return this.adendas().filter((a) => this.esConsultorAdenda(a));
    return this.adendas();
  });

  vigentesSeccion = computed(() => this.adendasSeccion().filter((a) => a.estado === 'Vigente').length);
  personalUnicoSeccion = computed(() => new Set(this.adendasSeccion().map((a) => a.idEmpleado)).size);

  filtradas = computed(() => {
    const est = this.filtroEstado();
    const term = this.busqueda.trim().toLowerCase();
    return this.adendasSeccion().filter((a) => {
      if (est && a.estado !== est) return false;
      if (!term) return true;
      return `${a.nroAdenda} ${a.objetoAdenda} ${a.empleado?.nombre} ${a.empleado?.apellido} ${a.empleado?.ci} ${a.contrato?.nContrato}`
        .toLowerCase()
        .includes(term);
    });
  });

  constructor(private http: HttpClient, public auth: AuthService, private route: ActivatedRoute, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    const idContrato = Number(this.route.snapshot.queryParamMap.get('contrato') || 0);
    this.cargar(() => {
      if (idContrato) {
        const c = this.contratos().find((x) => x.id === idContrato);
        this.seccion.set(c && this.esConsultorContrato(c) ? 'consultor' : 'laboral');
        this.mostrarCrear.set(true);
        this.form.idContrato = idContrato;
        this.onContrato(idContrato);
      }
    });
  }

  abrirSeccion(s: SeccionAdenda): void {
    this.filtroEstado.set('');
    this.busqueda = '';
    this.seccion.set(s);
  }

  abrirCrear(): void {
    this.error.set('');
    this.archivo = null;
    this.form = this.formVacio();
    this.mostrarCrear.set(true);
  }

  formVacio(): any {
    const hoy = new Date().toISOString().slice(0, 10);
    return { idContrato: null, nroAdenda: '', fechaInicioAmpliada: hoy, fechaFinAmpliada: '', montoAjustado: null, objetoAdenda: '' };
  }

  estadoAutomatico(): { texto: string; cls: string } {
    if (!this.form.fechaFinAmpliada) return { texto: 'Vigente (No venció)', cls: 'bg-success-subtle text-success' };
    const fin = new Date(this.form.fechaFinAmpliada);
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    return fin >= hoy
      ? { texto: 'Vigente (No venció)', cls: 'bg-success-subtle text-success' }
      : { texto: 'Concluida (Fecha vencida)', cls: 'bg-secondary-subtle text-secondary' };
  }

  cargar(after?: () => void): void {
    this.http.get<any>(`${API_URL}/adendas`, { params: { q: this.busqueda } }).subscribe((res) => {
      this.adendas.set(Array.isArray(res) ? res : (res?.adendas || []));
      if (res?.contratos) {
        this.contratos.set(res.contratos);
        if (after) after();
      } else {
        this.http.get<any[]>(`${API_URL}/contratos`).subscribe((cs) => {
          this.contratos.set(cs.filter((c) => c.estado === 'Vigente'));
          if (after) after();
        });
      }
    });
  }

  onContrato(id: number | null): void {
    const c = this.contratos().find((x) => x.id === Number(id));
    if (c?.monto) this.form.montoAjustado = Number(c.monto);
  }

  onFile(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.archivo = input.files?.[0] || null;
  }

  crear(): void {
    this.error.set('');
    this.mensaje.set('');
    if (!this.form.idContrato || !this.form.nroAdenda || !this.form.fechaInicioAmpliada || !this.form.fechaFinAmpliada || !this.form.objetoAdenda) {
      this.error.set('Completa los campos obligatorios.');
      return;
    }
    if (this.seccion() === 'laboral') {
      const anioIni = String(this.form.fechaInicioAmpliada).slice(0, 4);
      const anioFin = String(this.form.fechaFinAmpliada).slice(0, 4);
      if (anioFin !== anioIni) {
        this.error.set(`En modalidad Laboral, la nueva fecha fin ampliada solo puede llegar hasta el 31/12/${anioIni}.`);
        return;
      }
    }

    const fd = new FormData();
    Object.entries(this.form).forEach(([k, v]) => {
      if (v !== null && v !== undefined && v !== '') fd.append(k, String(v));
    });
    if (this.archivo) fd.append('archivo', this.archivo);

    this.guardando.set(true);
    this.http.post(`${API_URL}/contratos/${this.form.idContrato}/adendas`, fd).subscribe({
      next: () => {
        this.guardando.set(false);
        this.mostrarCrear.set(false);
        this.archivo = null;
        this.form = this.formVacio();
        this.mensaje.set('Registro guardado correctamente.');
        this.cargar();
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(err?.error?.error || 'No se pudo registrar la adenda.');
      },
    });
  }

  anular(a: any): void {
    if (!confirm(`¿Anular el registro ${a.nroAdenda}?`)) return;
    this.http.patch(`${API_URL}/adendas/${a.id}/estado`, { estado: 'Anulada' }).subscribe(() => this.cargar());
  }

  verPdf(ruta: string, titulo: string): void {
    const clean = ruta.replace(/^\/+/, '');
    this.pdfTitulo.set(titulo);
    this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(`/personal-api/documentos/${clean}`));
  }
}
