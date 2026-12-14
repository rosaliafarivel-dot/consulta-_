import { Component, OnInit, ViewChild, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { API_URL } from '../core/auth.service';
import { DigitalizadorPdfComponent } from '../shared/digitalizador-pdf.component';

@Component({
  selector: 'app-mi-file',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, DigitalizadorPdfComponent],
  template: `
    @if (error()) {
      <div class="alert alert-warning">{{ error() }}</div>
    }
    @if (data(); as d) {
      <!-- Cabecera FILE DEL PERSONAL -->
      <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div>
          <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
            <i class="bi bi-folder2-open me-2 text-primary"></i> FILE DEL PERSONAL
          </h4>
          <small class="text-muted">
            Expediente de personal:
            <strong>{{ expPrincipal()?.modalidad?.nombre || d.empleado.tipoContrato?.nombre || 'Personal por ÍTEM' }}</strong>
          </small>
        </div>
        <a routerLink="/home" class="btn btn-sm btn-outline-secondary px-3">
          ← Volver al inicio
        </a>
      </div>

      <!-- Tarjeta de Datos (3x2) -->
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body p-3">
          <div class="row g-3 small">
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Nombres</div>
              <div class="fw-bold text-uppercase">{{ d.empleado.nombre }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Apellidos</div>
              <div class="fw-bold text-uppercase">{{ d.empleado.apellido }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Cédula de Identidad</div>
              <div class="fw-bold">{{ d.empleado.ci }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Cargo</div>
              <div class="fw-bold text-uppercase">{{ d.empleado.cargo || '—' }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Fecha de ingreso</div>
              <div class="fw-semibold">{{ d.empleado.fechaIngreso ? (d.empleado.fechaIngreso | date:'yyyy-MM-dd':'UTC') : '—' }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Código de File</div>
              <div class="fw-bold text-primary">{{ expPrincipal()?.codigo || 'Sin código' }}</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 3 KPIs: Total requisitos / Documentos cargados / Documentos pendientes -->
      <div class="row g-3 mb-3">
        <div class="col-md-4">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-blue"><i class="bi bi-list-check"></i></div>
            <div class="kpi-label">Total requisitos</div>
            <div class="kpi-value">{{ totalReqs() }}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-green"><i class="bi bi-check2-all"></i></div>
            <div class="kpi-label">Documentos cargados</div>
            <div class="kpi-value">{{ cargados() }}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-red"><i class="bi bi-clock"></i></div>
            <div class="kpi-label">Documentos pendientes</div>
            <div class="kpi-value">{{ pendientes() }}</div>
          </div>
        </div>
      </div>

      <!-- Tabla Files del Personal -->
      @if (expPrincipal(); as exp) {
        <div class="card border-0 shadow-sm mb-3 overflow-hidden">
          <div class="card-header cat-header-navy fw-bold small py-2 px-3">
            <i class="bi bi-folder-fill me-2"></i> Files del Personal ({{ d.expedientes?.length || 1 }})
          </div>
          <div class="table-responsive">
            <table class="table table-sm align-middle mb-0 small">
              <thead class="table-light">
                <tr>
                  <th>Código de File</th>
                  <th>Fecha y Hora de Creación</th>
                  <th>Último Documento Subido</th>
                  <th>Docs</th>
                  <th>Estado</th>
                  <th class="text-end">Acción</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td class="fw-bold text-primary">{{ exp.codigo }}</td>
                  <td class="text-muted">{{ exp.creadoEn | date:'dd/MM/yyyy HH:mm' }}</td>
                  <td class="text-muted">{{ ultimoDocFecha() ? (ultimoDocFecha() | date:'dd/MM/yyyy HH:mm') : '—' }}</td>
                  <td><span class="badge bg-dark rounded-pill">{{ cargados() }}</span></td>
                  <td>
                    <span class="badge"
                      [class.bg-success]="pendientes() === 0"
                      [class.bg-warning]="pendientes() > 0"
                      [class.text-dark]="pendientes() > 0">
                      {{ pendientes() === 0 ? 'Completo' : 'Incompleto' }}
                    </span>
                  </td>
                  <td class="text-end"><span class="badge bg-primary px-3 py-1">Abierto</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- Pestañas: Requisitos del File X/Y | Contratos del Personal N + Filtros -->
      <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <ul class="nav nav-tabs border-0 gap-2">
          <li class="nav-item">
            <button class="nav-link py-2 px-3 small fw-semibold rounded border"
              [class.active]="tab() === 'requisitos'"
              [class.bg-white]="tab() === 'requisitos'"
              (click)="tab.set('requisitos')">
              <i class="bi bi-folder2-open me-1"></i> Requisitos del File
              <span class="badge bg-primary ms-1">{{ cargados() }}/{{ totalReqs() }}</span>
            </button>
          </li>
          <li class="nav-item">
            <button class="nav-link py-2 px-3 small fw-semibold rounded border"
              [class.active]="tab() === 'contratos'"
              [class.bg-white]="tab() === 'contratos'"
              (click)="tab.set('contratos')">
              <i class="bi bi-file-earmark-text me-1"></i> Contratos del Personal
              <span class="badge bg-warning text-dark ms-1">{{ d.contratos?.length || 0 }}</span>
            </button>
          </li>
        </ul>

        @if (tab() === 'requisitos') {
          <div class="d-flex align-items-center flex-wrap gap-2">
            <div class="btn-group btn-group-sm">
              <button class="btn fw-semibold" [ngClass]="filtroDocs() === 'todos' ? 'btn-dark' : 'btn-outline-secondary'" (click)="filtroDocs.set('todos')">
                Todos ({{ totalReqs() }})
              </button>
              <button class="btn fw-semibold" [ngClass]="filtroDocs() === 'subidos' ? 'btn-success' : 'btn-outline-success'" (click)="filtroDocs.set('subidos')">
                <i class="bi bi-check-circle me-1"></i> Subidos ({{ cargados() }})
              </button>
              <button class="btn fw-semibold" [ngClass]="filtroDocs() === 'faltantes' ? 'btn-warning text-dark' : 'btn-outline-warning text-dark'" (click)="filtroDocs.set('faltantes')">
                <i class="bi bi-clock me-1"></i> Faltan Subir ({{ pendientes() }})
              </button>
            </div>
          </div>
        }
      </div>

      <!-- TAB 1: REQUISITOS POR CATEGORÍA -->
      @if (tab() === 'requisitos') {
        @for (grupo of gruposRequisitosFiltrados(); track grupo.categoria.id) {
          <div class="card border-0 shadow-sm mb-3 overflow-hidden">
            <div class="card-header cat-header-navy fw-bold small py-2 px-3 d-flex justify-content-between align-items-center">
              <span><i class="bi bi-folder-fill me-2"></i> {{ grupo.categoria.nombre }}</span>
              <span class="badge bg-white text-dark rounded-pill px-3">{{ grupo.cargados }} / {{ grupo.total }} cargados</span>
            </div>
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0 small">
                <thead class="table-light">
                  <tr>
                    <th style="width: 45px;">#</th>
                    <th>Documento Requerido</th>
                    <th style="width: 110px;">Carácter</th>
                    <th style="width: 130px;">Estado</th>
                    <th style="width: 170px;">Subido por / Fecha</th>
                    <th class="text-end" style="width: 120px;">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  @for (req of grupo.items; track req.id; let rIdx = $index) {
                    <tr>
                      <td class="text-muted fw-semibold">{{ rIdx + 1 }}</td>
                      <td>
                        <div class="fw-semibold">
                          {{ req.nombre }}
                          @if (esObligatorioReq(req)) { <span class="text-danger">*</span> }
                        </div>
                        @if (req.descripcion) {
                          <div class="text-muted" style="font-size: 0.72rem;">{{ req.descripcion }}</div>
                        }
                      </td>
                      <td>
                        <span class="badge" [class.bg-danger]="esObligatorioReq(req)" [class.bg-secondary]="!esObligatorioReq(req)">
                          {{ esObligatorioReq(req) ? 'Obligatorio' : 'Opcional' }}
                        </span>
                      </td>
                      <td>
                        @if (docDeRequisito(req.id); as doc) {
                          @if (doc.estado === 'Anulado') {
                            <span class="badge bg-danger-subtle text-danger border border-danger-subtle px-2 py-1">
                              <i class="bi bi-x-circle-fill me-1"></i> ANULADO
                            </span>
                          } @else {
                            <span class="badge bg-success-subtle text-success border border-success-subtle px-2 py-1">
                              <i class="bi bi-check-circle-fill me-1"></i> SUBIDO
                            </span>
                          }
                        } @else {
                          <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle px-2 py-1">
                            <i class="bi bi-clock me-1"></i> FALTA SUBIR
                          </span>
                        }
                      </td>
                      <td class="text-muted" style="font-size: 0.72rem;">
                        @if (docDeRequisito(req.id); as doc) {
                          <div class="fw-semibold text-body">{{ doc.subidoPorNombre || 'Recursos Humanos' }}</div>
                          <div>{{ doc.creadoEn | date:'dd/MM/yyyy HH:mm' }}</div>
                        } @else {
                          —
                        }
                      </td>
                      <td class="text-end text-nowrap">
                        @if (docDeRequisito(req.id); as doc) {
                          <button class="btn btn-sm btn-outline-primary py-0 px-2 me-1" (click)="verPdf(doc.rutaArchivo, req.nombre)">
                            <i class="bi bi-eye me-1"></i> Ver PDF
                          </button>
                          @if (doc.estado === 'Anulado' && expPrincipal()) {
                            <button class="btn btn-sm btn-primary py-1 px-2 fw-semibold" style="font-size: 0.74rem;" (click)="abrirModalSubir(req)">
                              <i class="bi bi-upload me-1"></i> Subir otro
                            </button>
                          } @else if (expPrincipal()) {
                            <button class="btn btn-sm btn-warning text-dark py-0 px-2 fw-semibold me-1" style="font-size: 0.72rem;" (click)="abrirModalSubir(req)">
                              <i class="bi bi-arrow-repeat me-1"></i> Actualizar
                            </button>
                            <button class="btn btn-sm btn-outline-danger py-0 px-2 fw-semibold" style="font-size: 0.72rem;" (click)="anularDoc(doc)">
                              <i class="bi bi-slash-circle me-1"></i> Anular
                            </button>
                          }
                        } @else if (expPrincipal()) {
                          <button class="btn btn-sm btn-primary py-1 px-2 fw-semibold" style="font-size: 0.74rem;" (click)="abrirModalSubir(req)">
                            <i class="bi bi-upload me-1"></i> Subir / Digitalizar
                          </button>
                        } @else {
                          <span class="text-muted small">Sin expediente</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        } @empty {
          <div class="card border-0 shadow-sm p-4 text-center text-muted small">
            No hay requisitos para mostrar con el filtro seleccionado.
          </div>
        }
      }

      <!-- TAB 2: CONTRATOS DEL PERSONAL -->
      @if (tab() === 'contratos') {
        <div class="card border-0 shadow-sm overflow-hidden">
          <div class="card-header cat-header-navy fw-bold small py-2 px-3">
            <i class="bi bi-file-earmark-text me-2"></i> Contratos del Personal ({{ d.contratos?.length || 0 }})
          </div>
          <div class="table-responsive">
            <table class="table table-hover align-middle mb-0 small">
              <thead class="table-light">
                <tr><th>N° Contrato</th><th>Cargo</th><th>Inicio</th><th>Fin</th><th>Monto</th><th>{{ esConsultor() ? 'Modificatorios' : 'Adendas' }}</th><th>Estado</th><th class="text-end">PDF</th></tr>
              </thead>
              <tbody>
                @for (c of d.contratos; track c.id) {
                  <tr>
                    <td class="fw-bold text-primary">{{ c.nContrato || ('#' + c.id) }}</td>
                    <td>{{ c.cargo || '—' }}</td>
                    <td>{{ c.fechaInicio | date:'dd/MM/yyyy':'UTC' }}</td>
                    <td>{{ c.fechaFin ? (c.fechaFin | date:'dd/MM/yyyy':'UTC') : 'Indefinido' }}</td>
                    <td class="text-success fw-semibold">Bs. {{ (+c.monto || 0).toLocaleString('en-US', { minimumFractionDigits: 2 }) }}</td>
                    <td>{{ c.adendas?.length || 0 }}</td>
                    <td><span class="badge bg-success">{{ c.estado }}</span></td>
                    <td class="text-end">
                      @if (c.archivoRuta) {
                        <button class="btn btn-sm btn-outline-danger py-0 px-2" (click)="verPdf(c.archivoRuta, 'Contrato ' + (c.nContrato || c.id))">
                          <i class="bi bi-file-earmark-pdf me-1"></i> Ver
                        </button>
                      } @else {
                        <span class="text-muted">—</span>
                      }
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="8" class="text-center text-muted py-4">Sin contratos registrados.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }



      <!-- MODAL SUBIR / DIGITALIZAR DOCUMENTO POR EL FUNCIONARIO -->
      @if (subirTarget(); as st) {
        <div class="modal-backdrop fade show"></div>
        <div class="modal fade show d-block" tabindex="-1" (click)="subirTarget.set(null)">
          <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
            <div class="modal-content border-0 shadow-lg overflow-hidden">
              <div class="modal-header cat-header-navy py-3">
                <h6 class="modal-title fw-bold mb-0">
                  <i class="bi bi-upload me-2"></i> {{ esCenvi(st.nombre) && docDeRequisito(st.id) ? 'Renovar CENVI' : 'Subir / Digitalizar' }}: {{ st.nombre }}
                </h6>
                <button type="button" class="btn-close btn-close-white" (click)="subirTarget.set(null)"></button>
              </div>
              <div class="modal-body">
                @if (errorSubir()) {
                  <div class="alert alert-danger py-2 small">{{ errorSubir() }}</div>
                }
                <div class="mb-3">
                  <label class="form-label small fw-semibold mb-1">Requisito Oficial</label>
                  <input type="text" class="form-control form-control-sm bg-light" [value]="st.nombre" readonly />
                </div>

                <app-digitalizador-pdf #digitalizador [nombreBase]="st.nombre"></app-digitalizador-pdf>

                @if (esCenviORejap(st.nombre)) {
                  <div class="row g-2 mb-3">
                    <div class="col-6">
                      <label class="form-label small fw-semibold mb-1">Fecha de emisión <span class="text-danger">*</span></label>
                      <input type="date" class="form-control form-control-sm" [(ngModel)]="subirForm.fechaEmision" (ngModelChange)="onFechaEmision($event)" />
                    </div>
                    <div class="col-6">
                      <label class="form-label small fw-semibold mb-1">Fecha de vencimiento <span class="text-danger">*</span></label>
                      <input type="date" class="form-control form-control-sm" [(ngModel)]="subirForm.fechaVencimiento" />
                    </div>
                  </div>
                }

                <div class="mb-3">
                  <label class="form-label small fw-semibold mb-1">Observación / Descripción (Opcional)</label>
                  <textarea rows="2" class="form-control form-control-sm" [(ngModel)]="subirForm.observacion" placeholder="Notas sobre el documento adjuntado..."></textarea>
                </div>

                <div class="alert alert-warning border-warning-subtle py-2 px-3 small mb-0">
                  <div class="fw-bold mb-1">
                    <i class="bi bi-shield-exclamation me-1"></i> Declaración de Responsabilidad
                  </div>
                  <div class="form-check mb-0">
                    <input class="form-check-input" type="checkbox" id="chkRespFuncionario" [(ngModel)]="subirForm.aceptoResponsabilidad" />
                    <label class="form-check-label" for="chkRespFuncionario" style="font-size: 0.78rem;">
                      Declaro que la documentación que estoy subiendo es <strong>verídica, auténtica y de mi entera responsabilidad</strong>.
                    </label>
                  </div>
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button class="btn btn-outline-secondary btn-sm px-3" (click)="subirTarget.set(null)">Cancelar</button>
                <button class="btn btn-sm fw-semibold text-white px-4" style="background: #0d2847;"
                        [disabled]="subiendoDoc() || !subirForm.aceptoResponsabilidad" (click)="confirmarSubirDoc()">
                  <i class="bi bi-check-circle me-1"></i> {{ subiendoDoc() ? 'Guardando...' : 'Guardar Documento' }}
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
              <div class="modal-header cat-header-navy">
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
    .cat-header-navy {
      background-color: #0d2847 !important;
      color: #ffffff !important;
      border-bottom: none !important;
    }
  `],
})
export class MiFileComponent implements OnInit {
  data = signal<any>(null);
  error = signal('');
  tab = signal<'requisitos' | 'contratos'>('requisitos');
  filtroDocs = signal<'todos' | 'subidos' | 'faltantes'>('todos');
  pdfUrl = signal<SafeResourceUrl | null>(null);
  pdfTitulo = signal('');
  subirTarget = signal<any>(null);
  subiendoDoc = signal(false);
  errorSubir = signal('');
  subirForm = { fechaEmision: '', fechaVencimiento: '', observacion: '', aceptoResponsabilidad: false };
  @ViewChild('digitalizador') digitalizador?: DigitalizadorPdfComponent;

  expPrincipal = computed(() => this.data()?.expedientes?.[0] || null);
  esConsultor = computed(() => {
    const tc = (this.data()?.empleado?.tipoContrato?.nombre || '').toUpperCase();
    const mod = (this.expPrincipal()?.modalidad?.nombre || '').toUpperCase();
    return tc.includes('CONSULTOR') || mod.includes('CONSULTOR');
  });
  requisitos = computed(() => this.expPrincipal()?.modalidad?.requisitos || []);
  totalReqs = computed(() => this.requisitos().length);

  cargados = computed(() => {
    const exp = this.expPrincipal();
    if (!exp) return 0;
    const reqIds = new Set(this.requisitos().map((r: any) => r.id));
    return new Set((exp.documentos || []).filter((d: any) => reqIds.has(d.idRequisito)).map((d: any) => d.idRequisito)).size;
  });

  pendientes = computed(() => Math.max(0, this.totalReqs() - this.cargados()));

  gruposRequisitosFiltrados = computed(() => {
    const cats = this.data()?.categorias || [];
    const reqs = this.requisitos();
    const f = this.filtroDocs();
    return cats
      .map((cat: any) => {
        const allCat = reqs.filter((r: any) => r.idCategoria === cat.id);
        const cargados = allCat.filter((r: any) => Boolean(this.docDeRequisito(r.id))).length;
        const items = allCat.filter((r: any) => {
          const tiene = Boolean(this.docDeRequisito(r.id));
          if (f === 'subidos') return tiene;
          if (f === 'faltantes') return !tiene;
          return true;
        });
        return { categoria: cat, items, total: allCat.length, cargados };
      })
      .filter((g: any) => g.items.length > 0);
  });



  constructor(private http: HttpClient, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    this.cargarFile();
  }

  cargarFile(): void {
    this.http.get<any>(`${API_URL}/mi/file`).subscribe({
      next: (r) => this.data.set(r),
      error: (e) => this.error.set(e.error?.error || 'No se pudo cargar su file personal'),
    });
  }

  esObligatorioReq(req: any): boolean {
    const n = (req?.nombre || '').toUpperCase();
    if (n.includes('LIBRETA') && n.includes('MILITAR')) {
      const sexo = (this.data()?.empleado?.sexo || '').toLowerCase();
      return sexo.startsWith('m'); // Obligatorio solo para varones
    }
    return Boolean(req?.obligatorio);
  }

  anularDoc(doc: any): void {
    if (!confirm('¿Anular este documento? El registro quedará marcado como ANULADO para Recursos Humanos y podrás subir otro.')) return;
    this.http.patch(`${API_URL}/mi/file/documentos/${doc.id}/anular`, {}).subscribe({
      next: () => this.cargarFile(),
      error: (err) => this.error.set(err?.error?.error || 'No se pudo anular el documento.'),
    });
  }

  esCenvi(nombre: string): boolean {
    const n = (nombre || '').toUpperCase();
    return n.includes('CENVI') || n.includes('NO VIOLENCIA');
  }

  esCenviORejap(nombre: string): boolean {
    const n = (nombre || '').toUpperCase();
    return this.esCenvi(n) || n.includes('REJAP') || n.includes('ANTECEDENTES PENALES');
  }

  abrirModalSubir(req: any): void {
    this.errorSubir.set('');
    this.subirForm = { fechaEmision: '', fechaVencimiento: '', observacion: '', aceptoResponsabilidad: false };
    this.subirTarget.set(req);
  }

  onFechaEmision(val: string): void {
    if (!val) return;
    const d = new Date(val + 'T00:00:00');
    if (isNaN(d.getTime())) return;
    d.setFullYear(d.getFullYear() + 1);
    this.subirForm.fechaVencimiento = d.toISOString().slice(0, 10);
  }

  async confirmarSubirDoc(): Promise<void> {
    const req = this.subirTarget();
    const exp = this.expPrincipal();
    if (!req || !exp) return;
    this.errorSubir.set('');

    if (!this.subirForm.aceptoResponsabilidad) {
      this.errorSubir.set('Debe marcar la declaración indicando que la documentación es su responsabilidad.');
      return;
    }

    const archivoFinal = await this.digitalizador?.obtenerArchivoFinal();
    if (!archivoFinal) {
      this.errorSubir.set('Debe seleccionar un archivo PDF o capturar al menos una imagen para generar el PDF.');
      return;
    }

    if (this.esCenviORejap(req.nombre) && (!this.subirForm.fechaEmision || !this.subirForm.fechaVencimiento)) {
      this.errorSubir.set('Para CENVI y REJAP debe indicar la fecha de emisión y la fecha de vencimiento.');
      return;
    }

    const fd = new FormData();
    fd.append('archivo', archivoFinal);
    fd.append('idExpediente', String(exp.id));
    fd.append('idRequisito', String(req.id));
    fd.append('aceptoResponsabilidad', 'true');
    if (this.subirForm.fechaEmision) fd.append('fechaEmision', this.subirForm.fechaEmision);
    if (this.subirForm.fechaVencimiento) fd.append('fechaVencimiento', this.subirForm.fechaVencimiento);
    if (this.subirForm.observacion) fd.append('observacion', this.subirForm.observacion);

    this.subiendoDoc.set(true);
    this.http.post(`${API_URL}/mi/file/documentos`, fd).subscribe({
      next: () => {
        this.subiendoDoc.set(false);
        this.subirTarget.set(null);
        this.cargarFile();
      },
      error: (err) => {
        this.subiendoDoc.set(false);
        this.errorSubir.set(err?.error?.error || 'No se pudo subir el documento.');
      },
    });
  }

  docDeRequisito(idRequisito: number): any {
    return (this.expPrincipal()?.documentos || []).find((d: any) => d.idRequisito === idRequisito);
  }

  ultimoDocFecha(): string | null {
    const docs = this.expPrincipal()?.documentos || [];
    return docs[0]?.creadoEn || null;
  }

  verPdf(ruta: string, titulo: string): void {
    const clean = (ruta || '').replace(/^\/+/, '');
    this.pdfTitulo.set(titulo);
    this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(`/personal-api/documentos/${clean}`));
  }
}
