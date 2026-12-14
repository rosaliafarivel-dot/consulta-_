import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { API_URL, AuthService } from '../core/auth.service';

@Component({
  selector: 'app-contrato-detalle',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <a routerLink="/contratos" class="btn btn-outline-secondary btn-sm w-100 mb-3 bg-white text-muted fw-semibold py-2 volver-listado-btn">
      ← Volver al listado
    </a>

    @if (cargando()) {
      <div class="text-center py-5 text-muted">Cargando historial de contratos...</div>
    }

    @if (emp(); as e) {
      <div class="row g-3">
        <!-- Tarjeta Izquierda: Resumen del Contrato Vigente -->
        <div class="col-lg-5">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-4">
              <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <h5 class="fw-bold mb-0 text-uppercase" style="color: var(--csc-blue);">
                  {{ e.apellido }} {{ e.nombre }}
                </h5>
                @if (auth.canEdit()) {
                  <button class="btn btn-success btn-sm fw-semibold px-3" (click)="abrirNuevoContrato(true)">
                    <i class="bi bi-arrow-repeat me-1"></i> Renovar Contrato
                  </button>
                }
              </div>

              <table class="table table-sm align-middle mb-0 kv-table">
                <tbody>
                  <tr>
                    <th>Modalidad</th>
                    <td><span class="badge bg-secondary px-2 py-1">{{ e.tipoContrato?.nombre || 'ITEM' }}</span></td>
                  </tr>
                  <tr>
                    <th>N° Contrato / Memo</th>
                    <td class="text-danger fw-bold">{{ contratoActual()?.nContrato || e.nroMemorandum || '—' }}</td>
                  </tr>
                  <tr>
                    <th>Cargo</th>
                    <td>
                      <span class="badge cargo-blue-pill">
                        <i class="bi bi-briefcase me-1"></i> {{ contratoActual()?.cargo || e.cargo || 'SIN CARGO' }}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <th>Monto</th>
                    <td><span class="badge monto-green-pill">Bs. {{ formatMonto(contratoActual()?.monto ?? e.monto) }}</span></td>
                  </tr>
                  <tr>
                    <th>Fecha de Inicio</th>
                    <td>{{ (contratoActual()?.fechaInicio || e.fechaIngreso) | date:'dd/MM/yyyy':'UTC' }}</td>
                  </tr>
                  <tr>
                    <th>Fecha Fin / Vencimiento</th>
                    <td>{{ contratoActual()?.fechaFin ? (contratoActual().fechaFin | date:'dd/MM/yyyy':'UTC') : 'Indefinido / S/N' }}</td>
                  </tr>
                  <tr>
                    <th>Estado</th>
                    <td>
                      <span class="badge" [class.bg-success]="(contratoActual()?.estado || 'Vigente') === 'Vigente'" [class.bg-secondary]="(contratoActual()?.estado || 'Vigente') !== 'Vigente'">
                        {{ contratoActual()?.estado || 'Vigente' }}
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <th>Total Contratos</th>
                    <td><span class="badge bg-primary-subtle text-primary px-2 py-1">{{ contratos().length }} registrado(s)</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- Tarjeta Derecha: Contratos por Fechas + Documentos del File -->
        <div class="col-lg-7">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-4">
              <div class="d-flex justify-content-between align-items-start mb-3 flex-wrap gap-2">
                <div>
                  <h6 class="fw-bold mb-0" style="color: var(--csc-blue);">Contratos por Fechas</h6>
                  <small class="text-muted">Historial completo ordenado del más reciente al anterior (no se eliminan registros).</small>
                </div>
                @if (auth.canEdit()) {
                  <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="abrirNuevoContrato(false)">
                    <i class="bi bi-plus-lg me-1"></i> Nuevo / Subir PDF
                  </button>
                }
              </div>

              <!-- Tabla 1: Historial de Contratos -->
              <div class="table-responsive mb-4">
                <table class="table table-hover align-middle table-sm mb-0 small">
                  <thead class="table-light">
                    <tr>
                      <th>Modalidad</th>
                      <th>N° Contrato</th>
                      <th>Cargo / Monto</th>
                      <th>Fechas (Inicio - Fin)</th>
                      <th>Estado</th>
                      <th class="text-end">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (c of contratos(); track c.id; let idx = $index) {
                      <tr>
                        <td class="text-nowrap">
                          <span class="badge bg-light text-dark border me-1">{{ e.tipoContrato?.nombre || 'ITEM' }}</span>
                          @if (idx === 0) {
                            <span class="badge bg-primary" style="font-size: 0.65rem;">Actual</span>
                          }
                        </td>
                        <td class="text-danger fw-bold">{{ c.nContrato || ('#' + c.id) }}</td>
                        <td>
                          <div class="fw-bold">{{ c.cargo || e.cargo || '—' }}</div>
                          <div class="text-success fw-semibold">Bs. {{ formatMonto(c.monto) }}</div>
                        </td>
                        <td class="text-nowrap">
                          <div>Inicio: <strong>{{ c.fechaInicio | date:'dd/MM/yyyy':'UTC' }}</strong></div>
                          <div class="text-muted" style="font-size: 0.72rem;">
                            Fin: {{ c.fechaFin ? (c.fechaFin | date:'dd/MM/yyyy':'UTC') : 'S/N' }}
                          </div>
                        </td>
                        <td>
                          <span class="badge" [class.bg-success]="c.estado === 'Vigente'" [class.bg-secondary]="c.estado !== 'Vigente'">
                            {{ c.estado }}
                          </span>
                        </td>
                        <td class="text-end text-nowrap">
                          @if (c.archivoRuta) {
                            <button class="btn btn-sm btn-outline-danger me-1 py-0 px-1" title="Ver PDF" (click)="verPdf(c.archivoRuta, 'Contrato ' + (c.nContrato || c.id))">
                              <i class="bi bi-eye"></i>
                            </button>
                            <a class="btn btn-sm btn-outline-secondary me-1 py-0 px-1" [href]="'/personal-api/documentos/' + cleanPath(c.archivoRuta)" target="_blank" title="Abrir / Imprimir PDF">
                              <i class="bi bi-printer"></i>
                            </a>
                          }
                          @if (auth.canEdit()) {
                            <button class="btn btn-sm btn-outline-primary py-0 px-1" title="Editar contrato" (click)="abrirEditarContrato(c)">
                              <i class="bi bi-pencil"></i>
                            </button>
                          }
                        </td>
                      </tr>
                    } @empty {
                      <tr><td colspan="6" class="text-center text-muted py-3">Sin contratos registrados.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- MODAL NUEVO / RENOVAR / EDITAR CONTRATO -->
      @if (mostrarModal()) {
        <div class="modal-backdrop fade show"></div>
        <div class="modal fade show d-block" tabindex="-1" (click)="mostrarModal.set(false)">
          <div class="modal-dialog modal-lg modal-dialog-centered" (click)="$event.stopPropagation()">
            <div class="modal-content border-0 shadow-lg">
              <div class="modal-header" style="background: #0d2847; color: #fff;">
                <h6 class="modal-title fw-bold mb-0">
                  <i class="bi bi-file-earmark-pdf me-2"></i>
                  {{ form.id ? 'Editar Contrato' : (esRenovacion ? 'Renovar Contrato' : 'Nuevo Contrato / Subir PDF') }}
                </h6>
                <button type="button" class="btn-close btn-close-white" (click)="mostrarModal.set(false)"></button>
              </div>
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">N° Contrato / Memorándum</label>
                    <input class="form-control form-control-sm" [(ngModel)]="form.nContrato" placeholder="Ej. 2026-002" />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">Cargo</label>
                    <input class="form-control form-control-sm" [(ngModel)]="form.cargo" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">Monto (Bs.)</label>
                    <input type="number" step="0.01" class="form-control form-control-sm" [(ngModel)]="form.monto" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">Fecha Inicio *</label>
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaInicio" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">Fecha Fin (vacío = S/N)</label>
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaFin" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">Estado</label>
                    <select class="form-select form-select-sm" [(ngModel)]="form.estado">
                      <option value="Vigente">Vigente</option>
                      <option value="Concluido">Concluido</option>
                      <option value="Rescindido">Rescindido</option>
                      <option value="Anulado">Anulado</option>
                    </select>
                  </div>
                  <div class="col-md-8">
                    <label class="form-label small fw-semibold">Subir PDF del Contrato</label>
                    <input type="file" accept=".pdf" class="form-control form-control-sm" (change)="onFile($event)" />
                  </div>
                </div>
              </div>
              <div class="modal-footer border-0">
                <button class="btn btn-secondary btn-sm" (click)="mostrarModal.set(false)">Cancelar</button>
                <button class="btn btn-primary btn-sm fw-semibold px-4" [disabled]="guardando()" (click)="guardarContrato()">
                  <i class="bi bi-save me-1"></i> Guardar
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
    }
  `,
  styles: [`
    .volver-listado-btn {
      border-color: var(--border-subtle, #cbd5e1);
      border-radius: 8px;
      font-size: 0.84rem;
    }
    .kv-table th {
      width: 42%;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text-muted, #475569);
      padding: 8px 6px;
    }
    .kv-table td {
      font-size: 0.84rem;
      padding: 8px 6px;
    }
    .cargo-blue-pill {
      background: #dbeafe;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      font-weight: 700;
      padding: 5px 10px;
    }
    .monto-green-pill {
      background: #d1fae5;
      color: #047857;
      border: 1px solid #a7f3d0;
      font-weight: 700;
      padding: 5px 10px;
    }
  `],
})
export class ContratoDetalleComponent implements OnInit {
  emp = signal<any>(null);
  contratos = signal<any[]>([]);
  documentosFile = signal<any[]>([]);
  cargando = signal(true);

  mostrarModal = signal(false);
  esRenovacion = false;
  guardando = signal(false);
  archivo: File | null = null;
  form: any = {};

  pdfUrl = signal<SafeResourceUrl | null>(null);
  pdfTitulo = signal('');

  contratoActual = computed(() => this.contratos()[0] || null);

  constructor(private http: HttpClient, private route: ActivatedRoute, public auth: AuthService, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      const idEmpleado = Number(params.get('idEmpleado'));
      if (idEmpleado) this.cargar(idEmpleado);
    });
  }

  cargar(idEmpleado: number): void {
    this.cargando.set(true);
    this.http.get<any>(`${API_URL}/contratos/empleado/${idEmpleado}`).subscribe({
      next: (res) => {
        this.emp.set(res.empleado);
        this.contratos.set(res.contratos || []);
        this.documentosFile.set(res.documentosFile || []);
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }

  abrirNuevoContrato(renovacion: boolean): void {
    const e = this.emp();
    const act = this.contratoActual();
    this.esRenovacion = renovacion;
    this.archivo = null;
    this.form = {
      id: null,
      idEmpleado: e?.id,
      nContrato: '',
      cargo: act?.cargo || e?.cargo || '',
      monto: act?.monto ?? e?.monto ?? 0,
      fechaInicio: new Date().toISOString().slice(0, 10),
      fechaFin: '',
      estado: 'Vigente',
    };
    this.mostrarModal.set(true);
  }

  abrirEditarContrato(c: any): void {
    this.esRenovacion = false;
    this.archivo = null;
    this.form = {
      id: c.id,
      idEmpleado: c.idEmpleado,
      nContrato: c.nContrato || '',
      cargo: c.cargo || '',
      monto: c.monto ?? 0,
      fechaInicio: c.fechaInicio ? String(c.fechaInicio).slice(0, 10) : '',
      fechaFin: c.fechaFin ? String(c.fechaFin).slice(0, 10) : '',
      estado: c.estado || 'Vigente',
    };
    this.mostrarModal.set(true);
  }

  onFile(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.archivo = input.files?.[0] || null;
  }

  guardarContrato(): void {
    const e = this.emp();
    if (!e || !this.form.fechaInicio) return;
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
        this.cargar(e.id);
      },
      error: () => this.guardando.set(false),
    });
  }

  cleanPath(ruta: string): string {
    return (ruta || '').replace(/^\/+/, '');
  }

  verPdf(ruta: string, titulo: string): void {
    this.pdfTitulo.set(titulo);
    this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(`/personal-api/documentos/${this.cleanPath(ruta)}`));
  }

  formatMonto(v: any): string {
    return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
