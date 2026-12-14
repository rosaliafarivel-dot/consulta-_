import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { API_URL, AuthService } from '../core/auth.service';

@Component({
  selector: 'app-bajas-medicas',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- Cabecera -->
    <div class="d-flex justify-content-between align-items-start mb-3 flex-wrap gap-2">
      <div>
        <div class="d-flex align-items-center gap-2 mb-1">
          <span class="badge bg-dark" style="font-size: 0.65rem;">GESTIÓN DE TALENTO HUMANO</span>
          <span class="badge bg-danger-subtle text-danger" style="font-size: 0.65rem;">ÍTEM & LABORAL</span>
        </div>
        <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
          <i class="bi bi-heart-pulse-fill text-danger me-2"></i> Certificado de Incapacidad Temporal (Baja Médica)
        </h4>
        <small class="text-muted">Control de incapacidad temporal, reposos médicos (día completo o medio día), verificación digital y recepción de documentos originales en físico.</small>
      </div>
      @if (auth.canEdit()) {
        <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="abrirNuevo()">
          <i class="bi bi-plus-circle me-1"></i> + Nuevo Certificado (Baja Médica)
        </button>
      }
    </div>

    <!-- 4 KPIs -->
    <div class="row g-3 mb-3">
      <div class="col-6 col-md-3">
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon-red"><i class="bi bi-heart-pulse"></i></div>
          <div class="kpi-label">Total Bajas Médicas · {{ totalDias() }}d</div>
          <div class="kpi-value">{{ bajas().length }}</div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon-blue"><i class="bi bi-person-badge"></i></div>
          <div class="kpi-label">Personal por Ítem</div>
          <div class="kpi-value">{{ countMod('ITEM') }}</div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon-indigo"><i class="bi bi-clock"></i></div>
          <div class="kpi-label">Laboral</div>
          <div class="kpi-value">{{ countMod('LABORAL') }}</div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="kpi-card">
          <div class="kpi-icon kpi-icon-green"><i class="bi bi-file-earmark-check"></i></div>
          <div class="kpi-label">Recepción Física ({{ bajas().length - concluidasCount() }} pend.)</div>
          <div class="kpi-value">{{ concluidasCount() }} / {{ bajas().length }}</div>
        </div>
      </div>
    </div>

    <!-- Barra de filtros -->
    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body py-2 px-3">
        <div class="row g-2 align-items-center">
          <div class="col-md-4">
            <div class="btn-group btn-group-sm w-100">
              <button class="btn fw-semibold" [ngClass]="filtroMod() === '' ? 'btn-dark' : 'btn-outline-secondary'" (click)="filtroMod.set('')">Todos</button>
              <button class="btn fw-semibold" [ngClass]="filtroMod() === 'ITEM' ? 'btn-dark' : 'btn-outline-secondary'" (click)="filtroMod.set('ITEM')">Ítem</button>
              <button class="btn fw-semibold" [ngClass]="filtroMod() === 'LABORAL' ? 'btn-dark' : 'btn-outline-secondary'" (click)="filtroMod.set('LABORAL')">Laboral</button>
            </div>
          </div>
          <div class="col-md-2">
            <select class="form-select form-select-sm" [(ngModel)]="filtroGestion">
              <option value="">Gestión: Todas</option>
              <option value="2026">2026</option>
              <option value="2025">2025</option>
            </select>
          </div>
          <div class="col-md-2">
            <select class="form-select form-select-sm" [ngModel]="filtroEstado()" (ngModelChange)="filtroEstado.set($event)">
              <option value="">Estado: Todos</option>
              <option value="Vigente">Vigente</option>
              <option value="Concluida">Concluida</option>
              <option value="Anulada">Anulada</option>
            </select>
          </div>
          <div class="col-md-4">
            <div class="input-group input-group-sm">
              <input type="text" class="form-control" [(ngModel)]="busqueda" placeholder="Buscar empleado, CI, centro..." />
              <span class="input-group-text bg-transparent"><i class="bi bi-search"></i></span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Tabla Bajas Médicas -->
    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light">
            <tr>
              <th style="width: 45px;">N.°</th>
              <th>PERSONAL / C.I.</th>
              <th>MODALIDAD</th>
              <th>PERÍODO</th>
              <th>DURACIÓN</th>
              <th>DETALLE C.I.T.</th>
              <th>RESPALDO DIGITAL</th>
              <th>RECIBIDO EN FÍSICO</th>
              <th>ESTADO</th>
              <th class="text-end">ACCIONES</th>
            </tr>
          </thead>
          <tbody>
            @for (b of filtradas(); track b.id; let idx = $index) {
              <tr>
                <td class="text-muted fw-semibold">{{ idx + 1 }}</td>
                <td>
                  <div class="fw-bold text-uppercase">{{ b.empleado?.apellido }} {{ b.empleado?.nombre }}</div>
                  <div class="text-muted" style="font-size: 0.7rem;">CI: {{ b.empleado?.ci }} · {{ b.empleado?.cargo || '—' }}</div>
                </td>
                <td>
                  <span class="badge" [ngClass]="modKey(b.empleado?.tipoContrato?.nombre) === 'ITEM' ? 'bg-dark' : 'bg-info text-white'">
                    {{ modKey(b.empleado?.tipoContrato?.nombre) === 'ITEM' ? 'ÍTEM' : 'LABORAL' }}
                  </span>
                </td>
                <td class="text-nowrap">
                  <div>{{ b.fechaInicio | date:'dd/MM/yyyy':'UTC' }}</div>
                  @if (b.fechaFin && b.fechaFin !== b.fechaInicio) {
                    <div class="text-muted" style="font-size: 0.7rem;">al {{ b.fechaFin | date:'dd/MM/yyyy':'UTC' }}</div>
                  }
                </td>
                <td><span class="badge bg-light text-dark border">{{ b.dias }} día(s)</span></td>
                <td>
                  <button class="btn btn-sm btn-outline-primary py-0 px-2" (click)="detalle.set(b)">
                    <i class="bi bi-card-text me-1"></i> Ver Detalle C.I.T.
                  </button>
                </td>
                <td class="text-nowrap">
                  @if (b.rutaArchivo) {
                    <button class="btn btn-sm btn-outline-danger py-0 px-2 me-1" (click)="verPdf(b.rutaArchivo, 'C.I.T. ' + (b.nroCertificado || b.id))">
                      <i class="bi bi-file-earmark-pdf me-1"></i> Ver
                    </button>
                    <a class="btn btn-sm btn-outline-secondary py-0 px-1" [href]="'/personal-api/documentos/' + cleanPath(b.rutaArchivo)" target="_blank" title="Descargar">
                      <i class="bi bi-download"></i>
                    </a>
                  } @else {
                    <span class="text-muted small">Sin archivo</span>
                  }
                </td>
                <td>
                  @if (b.estado === 'Concluida') {
                    <span class="badge bg-success-subtle text-success"><i class="bi bi-check-circle-fill me-1"></i> Físico Recibido</span>
                  } @else {
                    <div class="d-flex flex-column gap-1 align-items-start">
                      @if (b.estado === 'Visto Digital') {
                        <span class="badge bg-info text-dark" style="font-size: 0.68rem;">
                          <i class="bi bi-eye-fill me-1"></i> Visto en Digital (Pendiente Físico)
                        </span>
                      } @else {
                        <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle" style="font-size: 0.68rem;">Pendiente Físico</span>
                      }
                      @if (auth.canEdit()) {
                        <div class="d-flex gap-1 flex-wrap">
                          @if (b.estado === 'Vigente') {
                            <button class="btn btn-sm btn-outline-info py-0 px-2" style="font-size: 0.7rem;" (click)="cambiarEstado(b.id, 'Visto Digital')">
                              <i class="bi bi-eye me-1"></i> Visto Digital
                            </button>
                          }
                          <button class="btn btn-sm btn-outline-success py-0 px-2" style="font-size: 0.7rem;" (click)="cambiarEstado(b.id, 'Concluida')">
                            <i class="bi bi-check2-circle me-1"></i> Confirmar Físico
                          </button>
                        </div>
                      }
                    </div>
                  }
                </td>
                <td>
                  <span class="badge"
                    [class.bg-success-subtle]="b.estado === 'Vigente'"
                    [class.text-success]="b.estado === 'Vigente'"
                    [class.bg-secondary-subtle]="b.estado !== 'Vigente'"
                    [class.text-secondary]="b.estado !== 'Vigente'">
                    ● {{ b.estado }}
                  </span>
                </td>
                <td class="text-end text-nowrap">
                  @if (auth.canEdit()) {
                    <button class="btn btn-sm btn-outline-primary py-0 px-1 me-1" title="Editar" (click)="abrirEditar(b)">
                      <i class="bi bi-pencil"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger py-0 px-1" title="Anular" (click)="cambiarEstado(b.id, 'Anulada')">
                      <i class="bi bi-slash-circle"></i>
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="10" class="text-center text-muted py-4">No hay bajas médicas registradas.</td></tr>
            }
          </tbody>
        </table>
      </div>
      <div class="card-footer bg-transparent d-flex justify-content-between align-items-center small text-muted py-2 px-3 flex-wrap gap-2">
        <span>Mostrando <strong>{{ filtradas().length }}</strong> registros de bajas médicas institucionales.</span>
        <div class="d-flex gap-3">
          <span><span class="text-primary">●</span> Ítem de Planta</span>
          <span><span class="text-info">●</span> Laboral</span>
          <span><span class="text-success">●</span> Físico Recibido</span>
          <span><span class="text-warning">●</span> Pendiente Físico</span>
        </div>
      </div>
    </div>

    <!-- MODAL NUEVA / EDITAR BAJA MÉDICA INSTITUCIONAL -->
    @if (mostrarModal()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="mostrarModal.set(false)">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header" style="background: #0d2847; color: #fff;">
              <div>
                <h6 class="modal-title fw-bold mb-0">
                  <i class="bi bi-plus-circle text-warning me-2"></i>
                  {{ form.id ? 'Editar Baja Médica Institucional' : 'Nueva Baja Médica Institucional' }}
                </h6>
                <small class="opacity-75" style="font-size: 0.72rem;">Exclusivo para Personal por Ítem y Personal Laboral</small>
              </div>
              <button type="button" class="btn-close btn-close-white" (click)="mostrarModal.set(false)"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label class="form-label small fw-bold text-primary mb-1">1. SELECCIONAR FUNCIONARIO (ÍTEM O LABORAL) *</label>
                <input type="text" class="form-control form-control-sm mb-2" [(ngModel)]="filtroEmpModal" placeholder="Buscar por nombre, apellido o CI..." />
                <select class="form-select form-select-sm" [(ngModel)]="form.idEmpleado" [disabled]="!!form.id">
                  <option [ngValue]="null">— Seleccione un funcionario —</option>
                  @for (e of empleadosModal(); track e.id) {
                    <option [ngValue]="e.id">{{ e.apellido }} {{ e.nombre }} (CI: {{ e.ci }})</option>
                  }
                </select>
              </div>

              <div class="row g-3 mb-3">
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">TIPO DE BAJA *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.tipoBaja">
                    <option value="Primera Baja">Primera Baja</option>
                    <option value="Baja Continua">Baja Continua</option>
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1">TIPO DE INCAPACIDAD *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.tipoIncapacidad">
                    <option value="Riesgo Profesional 90%">Riesgo Profesional 90%</option>
                    <option value="Enfermedad 75%">Enfermedad 75%</option>
                    <option value="Maternidad 90%">Maternidad 90%</option>
                  </select>
                </div>
              </div>

              <!-- Período de incapacidad -->
              <div class="p-3 rounded border mb-3 bg-light-subtle">
                <div class="small fw-bold text-primary mb-2"><i class="bi bi-calendar-range me-1"></i> PERÍODO DE INCAPACIDAD</div>
                <div class="row g-2 mb-2">
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold mb-1">DESDE *</label>
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaInicio" (ngModelChange)="calcDias()" />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold mb-1">HASTA *</label>
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaFin" (ngModelChange)="calcDias()" />
                  </div>
                </div>
                <div class="alert alert-info py-1 px-3 mb-0 d-flex justify-content-between align-items-center small">
                  <span><i class="bi bi-calendar2-week me-1"></i> <strong>N° de Días de Incapacidad: {{ form.dias }} día(s) calendario</strong></span>
                  <span class="badge bg-white text-primary border">FORM. AF-04</span>
                </div>
              </div>

              <!-- Documento Digital -->
              <div class="p-3 rounded border mb-3">
                <label class="form-label small fw-bold mb-1">DOCUMENTO DIGITAL ESCANEADO (PDF / IMAGEN)</label>
                <input type="file" accept=".pdf,.jpg,.jpeg,.png" class="form-control form-control-sm" (change)="onFile($event)" />
                <div class="form-text" style="font-size: 0.7rem;">Suba el certificado médico escaneado en formato PDF o Imagen JPG/PNG (Máx. 15 MB).</div>
              </div>

              <!-- Switch Físico -->
              <div class="p-3 rounded border mb-3 d-flex align-items-center gap-3">
                <div class="form-check form-switch mb-0">
                  <input class="form-check-input" type="checkbox" id="chkFisicoBaja" [(ngModel)]="form.recibidoFisico" />
                </div>
                <div class="small">
                  <label class="fw-bold text-success mb-0" for="chkFisicoBaja">
                    <i class="bi bi-file-earmark-check-fill me-1"></i> Documento original recibido en físico en Recursos Humanos
                  </label>
                  <div class="text-muted" style="font-size: 0.72rem;">Marque esta casilla si el funcionario ya presentó el certificado físico original con sellos en oficinas de RRHH.</div>
                </div>
              </div>

              <div class="row g-3">
                <div class="col-md-4">
                  <label class="form-label small fw-semibold mb-1">ESTADO INICIAL</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.estado">
                    <option value="Vigente">Vigente</option>
                    <option value="Concluida">Concluida</option>
                  </select>
                </div>
                <div class="col-md-8">
                  <label class="form-label small fw-semibold mb-1">OBSERVACIONES</label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.diagnostico" placeholder="Notas o aclaraciones opcionales..." />
                </div>
              </div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-secondary btn-sm px-3" (click)="mostrarModal.set(false)">Cancelar</button>
              <button class="btn btn-sm fw-semibold text-white px-4" style="background: #0d2847;" (click)="guardar()">
                <i class="bi bi-save me-1"></i> Guardar Baja Médica
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL VER DETALLE C.I.T. -->
    @if (detalle(); as d) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="detalle.set(null)">
        <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header" style="background: #0d2847; color: #fff;">
              <h6 class="modal-title fw-bold mb-0"><i class="bi bi-card-text me-2"></i> Detalle del Certificado C.I.T.</h6>
              <button type="button" class="btn-close btn-close-white" (click)="detalle.set(null)"></button>
            </div>
            <div class="modal-body small">
              <div class="mb-2"><strong>Funcionario:</strong> {{ d.empleado?.apellido }} {{ d.empleado?.nombre }} (CI: {{ d.empleado?.ci }})</div>
              <div class="mb-2"><strong>Tipo de Incapacidad:</strong> {{ d.tipoIncapacidad }}</div>
              <div class="mb-2"><strong>Período:</strong> {{ d.fechaInicio | date:'dd/MM/yyyy':'UTC' }} al {{ d.fechaFin | date:'dd/MM/yyyy':'UTC' }} ({{ d.dias }} días)</div>
              <div class="mb-2"><strong>N° Certificado:</strong> {{ d.nroCertificado || 'S/N' }}</div>
              <div class="mb-2"><strong>Centro Médico:</strong> {{ d.centroMedico || '—' }}</div>
              <div class="mb-2"><strong>Diagnóstico / Observaciones:</strong> {{ d.diagnostico || 'Sin observaciones' }}</div>
              <div><strong>Estado:</strong> <span class="badge bg-success">{{ d.estado }}</span></div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-secondary btn-sm" (click)="detalle.set(null)">Cerrar</button>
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
            <div class="modal-body p-0 text-center" style="height: 75vh; overflow: auto;">
              @if (esImagen()) {
                <img [src]="archivoRawUrl()" alt="{{ pdfTitulo() }}" class="img-fluid p-3" style="max-height: 72vh;" />
              } @else {
                <iframe [src]="pdfUrl()!" width="100%" height="100%" style="border: 0;"></iframe>
              }
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .kpi-circle { width: 38px; height: 38px; border-radius: 50%; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  `],
})
export class BajasMedicasComponent implements OnInit {
  bajas = signal<any[]>([]);
  empleados = signal<any[]>([]);
  filtroMod = signal('');
  filtroEstado = signal('');
  filtroGestion = '';
  busqueda = '';

  mostrarModal = signal(false);
  filtroEmpModal = '';
  archivo: File | null = null;
  form: any = {};

  detalle = signal<any>(null);
  pdfUrl = signal<SafeResourceUrl | null>(null);
  pdfTitulo = signal('');

  totalDias = computed(() => this.bajas().reduce((acc, b) => acc + Number(b.dias || 0), 0));
  concluidasCount = computed(() => this.bajas().filter((b) => b.estado === 'Concluida').length);

  empleadosModal = computed(() => {
    const term = this.filtroEmpModal.trim().toLowerCase();
    return this.empleados().filter((e) => {
      if (!term) return true;
      return `${e.nombre} ${e.apellido} ${e.ci}`.toLowerCase().includes(term);
    });
  });

  filtradas = computed(() => {
    const m = this.filtroMod();
    const est = this.filtroEstado();
    const term = this.busqueda.trim().toLowerCase();
    return this.bajas().filter((b) => {
      if (m && this.modKey(b.empleado?.tipoContrato?.nombre) !== m) return false;
      if (est && b.estado !== est) return false;
      if (this.filtroGestion && !String(b.fechaInicio || '').startsWith(this.filtroGestion)) return false;
      if (!term) return true;
      return `${b.empleado?.nombre} ${b.empleado?.apellido} ${b.empleado?.ci} ${b.nroCertificado} ${b.centroMedico}`.toLowerCase().includes(term);
    });
  });

  constructor(private http: HttpClient, public auth: AuthService, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    this.cargar();
    this.http.get<any[]>(`${API_URL}/empleados`).subscribe((res) => this.empleados.set(res));
  }

  cargar(): void {
    this.http.get<any[]>(`${API_URL}/bajas-medicas`).subscribe((res) => this.bajas.set(res));
  }

  modKey(nombre?: string | null): 'ITEM' | 'LABORAL' {
    const n = (nombre || '').toUpperCase();
    return n.includes('LABORAL') || n.includes('EVENTUAL') ? 'LABORAL' : 'ITEM';
  }

  countMod(k: string): number {
    return this.bajas().filter((b) => this.modKey(b.empleado?.tipoContrato?.nombre) === k).length;
  }

  abrirNuevo(): void {
    const hoy = new Date().toISOString().slice(0, 10);
    this.filtroEmpModal = '';
    this.archivo = null;
    this.form = {
      id: null,
      idEmpleado: null,
      tipoBaja: 'Primera Baja',
      tipoIncapacidad: 'Enfermedad 75%',
      fechaInicio: hoy,
      fechaFin: hoy,
      dias: 1,
      recibidoFisico: false,
      estado: 'Vigente',
      diagnostico: '',
    };
    this.mostrarModal.set(true);
  }

  abrirEditar(b: any): void {
    this.filtroEmpModal = '';
    this.archivo = null;
    this.form = {
      id: b.id,
      idEmpleado: b.idEmpleado,
      tipoBaja: 'Primera Baja',
      tipoIncapacidad: b.tipoIncapacidad || 'Enfermedad 75%',
      fechaInicio: b.fechaInicio ? String(b.fechaInicio).slice(0, 10) : '',
      fechaFin: b.fechaFin ? String(b.fechaFin).slice(0, 10) : '',
      dias: b.dias || 1,
      recibidoFisico: b.estado === 'Concluida',
      estado: b.estado || 'Vigente',
      diagnostico: b.diagnostico || '',
    };
    this.mostrarModal.set(true);
  }

  calcDias(): void {
    if (!this.form.fechaInicio || !this.form.fechaFin) return;
    const d1 = new Date(this.form.fechaInicio);
    const d2 = new Date(this.form.fechaFin);
    const diff = Math.floor((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    if (diff > 0) this.form.dias = diff;
  }

  onFile(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.archivo = input.files?.[0] || null;
  }

  guardar(): void {
    if (!this.form.idEmpleado || !this.form.fechaInicio || !this.form.fechaFin) return;
    const fd = new FormData();
    const estadoFinal = this.form.recibidoFisico ? 'Concluida' : this.form.estado;
    fd.append('idEmpleado', String(this.form.idEmpleado));
    fd.append('tipoIncapacidad', String(this.form.tipoIncapacidad));
    fd.append('fechaInicio', String(this.form.fechaInicio));
    fd.append('fechaFin', String(this.form.fechaFin));
    fd.append('dias', String(this.form.dias));
    fd.append('diagnostico', String(this.form.diagnostico || ''));
    fd.append('estado', estadoFinal);
    if (this.archivo) fd.append('archivo', this.archivo);

    const req = this.form.id
      ? this.http.put(`${API_URL}/bajas-medicas/${this.form.id}`, fd)
      : this.http.post(`${API_URL}/bajas-medicas`, fd);

    req.subscribe(() => {
      this.mostrarModal.set(false);
      this.cargar();
    });
  }

  cambiarEstado(id: number, estado: string): void {
    this.http.patch(`${API_URL}/bajas-medicas/${id}/estado`, { estado }).subscribe(() => this.cargar());
  }

  cleanPath(ruta: string): string {
    return (ruta || '').replace(/^\/+/, '');
  }

  esImagen = signal(false);
  archivoRawUrl = signal('');

  verPdf(ruta: string, titulo: string): void {
    const clean = this.cleanPath(ruta);
    const full = `/personal-api/documentos/${clean}`;
    this.pdfTitulo.set(titulo);
    this.esImagen.set(/\.(png|jpe?g|webp|gif)$/i.test(clean));
    this.archivoRawUrl.set(full);
    this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(full));
  }
}
