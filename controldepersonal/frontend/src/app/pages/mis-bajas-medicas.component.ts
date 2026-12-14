import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { API_URL } from '../core/auth.service';

@Component({
  selector: 'app-mis-bajas',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    @if (error()) {
      <div class="alert alert-warning">{{ error() }}</div>
    }
    @if (emp(); as e) {
      <!-- Cabecera -->
      <div class="d-flex justify-content-between align-items-start mb-3 flex-wrap gap-2">
        <div>
          <div class="d-flex align-items-center gap-2 mb-1">
            <span class="badge bg-dark" style="font-size: 0.65rem;">GESTIÓN MÉDICA INSTITUCIONAL</span>
            <span class="badge bg-danger-subtle text-danger" style="font-size: 0.65rem;">{{ e.tipoContrato?.nombre || 'Ítem' }}</span>
          </div>
          <h4 class="fw-bold mb-1" style="color: var(--csc-blue);">
            <i class="bi bi-heart-pulse-fill text-danger me-2"></i> Certificado de Incapacidad Temporal (Baja Médica)
          </h4>
          <div class="small text-muted">
            Registro, digitalización y seguimiento de bajas médicas institucionales ante la Caja de Salud.
            Funcionario: <strong class="text-uppercase text-body">{{ e.apellido }} {{ e.nombre }}</strong>
          </div>
          <span class="badge bg-primary mt-1" style="font-size: 0.68rem;">CI: {{ e.ci }}</span>
        </div>

        <button class="btn btn-primary btn-sm fw-semibold px-3 py-2" (click)="abrirModal()">
          <i class="bi bi-plus-circle me-1"></i> + Registrar Certificado
        </button>
      </div>

      @if (mensaje()) {
        <div class="alert alert-success py-2 small mb-3"><i class="bi bi-check-circle-fill me-1"></i> {{ mensaje() }}</div>
      }

      <!-- Aviso obligatorio de entrega física -->
      <div class="alert alert-warning border-warning-subtle d-flex align-items-center gap-3 py-3 px-3 mb-3 shadow-sm">
        <div class="rounded-circle bg-warning-subtle text-warning-emphasis d-flex align-items-center justify-content-center flex-shrink-0" style="width: 38px; height: 38px;">
          <i class="bi bi-file-earmark-medical fs-5"></i>
        </div>
        <div class="small">
          <div class="fw-bold text-uppercase mb-1"><i class="bi bi-pin-angle-fill text-danger me-1"></i> AVISO OBLIGATORIO DE ENTREGA FÍSICA</div>
          <div>
            Una vez registrado su <strong>Certificado de Incapacidad Temporal</strong> en el sistema con el archivo digital escaneado,
            <strong class="text-danger">debe presentar obligatoriamente el documento original en físico en oficinas de Recursos Humanos</strong>
            para la verificación, sellado y descargo oficial.
          </div>
        </div>
      </div>

      <!-- Historial de Certificados -->
      <div class="card border-0 shadow-sm">
        <div class="card-header bg-transparent d-flex justify-content-between align-items-center py-2 px-3">
          <span class="fw-bold small"><i class="bi bi-clock-history text-primary me-1"></i> Historial de Certificados de Incapacidad Temporal</span>
          <span class="badge bg-light text-dark border px-2 py-1">Total: {{ bajas().length }} registros</span>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th style="width: 40px;">#</th>
                <th>Período de Incapacidad</th>
                <th>Días</th>
                <th>Emisión / Contingencia</th>
                <th>Centro / Matrícula / Patronal</th>
                <th>Diagnóstico</th>
                <th>Documento Digital</th>
                <th>Recepción Física en RRHH</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              @for (b of bajas(); track b.id; let idx = $index) {
                <tr>
                  <td class="text-muted fw-semibold">{{ idx + 1 }}</td>
                  <td class="text-nowrap">
                    <div class="fw-bold">
                      {{ b.fechaInicio | date:'dd/MM/yyyy':'UTC' }}
                      @if (b.fechaFin && b.fechaFin !== b.fechaInicio) {
                        <span> → {{ b.fechaFin | date:'dd/MM/yyyy':'UTC' }}</span>
                      }
                    </div>
                    <div class="text-muted" style="font-size: 0.7rem;">Reg: {{ b.creadoEn | date:'dd/MM/yyyy HH:mm' }}</div>
                  </td>
                  <td><span class="badge bg-primary px-2 py-1"><i class="bi bi-calendar2-week me-1"></i> {{ b.dias }} día(s)</span></td>
                  <td>
                    <div class="fw-semibold text-danger">{{ b.tipoIncapacidad }}</div>
                    @if (b.nroCertificado) {
                      <div class="text-muted" style="font-size: 0.7rem;">C.I.T.: {{ b.nroCertificado }}</div>
                    }
                  </td>
                  <td class="small">{{ b.centroMedico || 'Caja de Salud de Caminos y R.A.' }}</td>
                  <td class="small text-muted">{{ b.diagnostico || '—' }}</td>
                  <td class="text-nowrap">
                    @if (b.rutaArchivo) {
                      <button class="btn btn-sm btn-outline-primary py-0 px-2 me-1" (click)="verPdf(b.rutaArchivo, 'Certificado #' + b.id)">
                        <i class="bi bi-eye me-1"></i> Ver
                      </button>
                      <a class="btn btn-sm btn-outline-secondary py-0 px-1" [href]="'/personal-api/documentos/' + cleanPath(b.rutaArchivo)" target="_blank" title="Descargar">
                        <i class="bi bi-download"></i>
                      </a>
                    } @else {
                      <span class="text-muted">—</span>
                    }
                  </td>
                  <td>
                    @if (b.estado === 'Concluida') {
                      <span class="badge bg-success rounded-pill px-2 py-1"><i class="bi bi-check-circle-fill me-1"></i> Físico Recibido</span>
                    } @else if (b.estado === 'Visto Digital') {
                      <span class="badge bg-info text-dark rounded-pill px-2 py-1">
                        <i class="bi bi-eye-fill me-1"></i> Visto en Digital por RRHH — Debe entregar en físico
                      </span>
                    } @else {
                      <span class="badge bg-warning text-dark rounded-pill px-2 py-1">● Pendiente en Físico</span>
                    }
                  </td>
                  <td>
                    <span class="badge" [class.bg-success]="b.estado === 'Vigente'" [class.bg-secondary]="b.estado !== 'Vigente'">
                      {{ b.estado }}
                    </span>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="9" class="text-center text-muted py-4">No tiene certificados de incapacidad temporal registrados.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- MODAL REGISTRAR CERTIFICADO DE INCAPACIDAD TEMPORAL -->
      @if (mostrarModal()) {
        <div class="modal-backdrop fade show"></div>
        <div class="modal fade show d-block" tabindex="-1" (click)="mostrarModal.set(false)">
          <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
            <div class="modal-content border-0 shadow-lg">
              <div class="modal-header" style="background: #0d2847; color: #fff;">
                <div>
                  <h6 class="modal-title fw-bold mb-0">
                    <i class="bi bi-heart-pulse text-warning me-2"></i> Certificado de Incapacidad Temporal (Baja Médica)
                  </h6>
                  <small class="opacity-75" style="font-size: 0.72rem;">Registro del certificado médico oficial emitido por el seguro social</small>
                </div>
                <button type="button" class="btn-close btn-close-white" (click)="mostrarModal.set(false)"></button>
              </div>
              <div class="modal-body">
                @if (errorModal()) {
                  <div class="alert alert-danger py-2 small">{{ errorModal() }}</div>
                }

                <div class="alert alert-warning py-2 px-3 small mb-3">
                  <i class="bi bi-exclamation-triangle-fill me-2"></i>
                  <strong>IMPORTANTE:</strong> La carga digital permite su registro inmediato en el sistema. Posteriormente,
                  <strong class="text-danger">debe presentar el documento original en físico en oficinas de Recursos Humanos</strong>
                  para la validación formal de su reposo.
                </div>

                <!-- Datos del Asegurado -->
                <div class="p-3 rounded border bg-light-subtle mb-3">
                  <div class="small fw-bold text-primary mb-2"><i class="bi bi-person-vcard me-1"></i> Datos del Asegurado</div>
                  <div class="row g-2">
                    <div class="col-md-4">
                      <label class="form-label small text-muted mb-1">Apellido Paterno</label>
                      <input type="text" class="form-control form-control-sm bg-white fw-semibold" [value]="apellidoPaterno(e.apellido)" readonly />
                    </div>
                    <div class="col-md-4">
                      <label class="form-label small text-muted mb-1">Apellido Materno</label>
                      <input type="text" class="form-control form-control-sm bg-white fw-semibold" [value]="apellidoMaterno(e.apellido)" readonly />
                    </div>
                    <div class="col-md-4">
                      <label class="form-label small text-muted mb-1">Nombre(s)</label>
                      <input type="text" class="form-control form-control-sm bg-white fw-semibold" [value]="e.nombre" readonly />
                    </div>
                  </div>
                </div>

                <div class="row g-3 mb-3">
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold mb-1">Tipo de Baja <span class="text-danger">*</span></label>
                    <select class="form-select form-select-sm" [(ngModel)]="form.tipoBaja">
                      <option value="Primera Baja">Primera Baja</option>
                      <option value="Baja Continua">Baja Continua</option>
                    </select>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold mb-1">Tipo de Incapacidad <span class="text-danger">*</span></label>
                    <select class="form-select form-select-sm" [(ngModel)]="form.tipoIncapacidad">
                      <option value="Riesgo Profesional 90%">Riesgo Profesional 90%</option>
                      <option value="Enfermedad 75%">Enfermedad 75%</option>
                      <option value="Maternidad 90%">Maternidad 90%</option>
                    </select>
                  </div>
                </div>

                <!-- Período de Incapacidad -->
                <div class="p-3 rounded border bg-light-subtle mb-3">
                  <div class="small fw-bold text-primary mb-2"><i class="bi bi-calendar-range me-1"></i> Período de Incapacidad</div>
                  <div class="row g-2 mb-2">
                    <div class="col-md-6">
                      <label class="form-label small fw-semibold mb-1">Desde <span class="text-danger">*</span></label>
                      <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaInicio" (ngModelChange)="calcDias()" />
                    </div>
                    <div class="col-md-6">
                      <label class="form-label small fw-semibold mb-1">Hasta <span class="text-danger">*</span></label>
                      <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaFin" (ngModelChange)="calcDias()" />
                    </div>
                  </div>
                  <div class="alert alert-info py-1 px-3 mb-0 d-flex justify-content-between align-items-center small">
                    <span><i class="bi bi-calendar2-week me-1"></i> <strong>N° de Días de Incapacidad: {{ form.dias }} día(s) calendario</strong></span>
                    <span class="badge bg-white text-primary border">FORM. AF-04</span>
                  </div>
                </div>

                <!-- Documento Digital Obligatorio -->
                <div class="p-3 rounded border mb-3">
                  <label class="form-label small fw-bold text-danger mb-1">
                    <i class="bi bi-file-earmark-pdf-fill me-1"></i> Documento Digital Obligatorio (PDF / Imagen) *
                  </label>
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png" class="form-control form-control-sm" (change)="onFile($event)" />
                  <div class="form-text" style="font-size: 0.7rem;">Suba el certificado médico escaneado en formato <strong>PDF</strong> o imagen <strong>JPG / PNG</strong> (Máx. 15 MB).</div>
                </div>

                <div>
                  <label class="form-label small fw-semibold mb-1">Observaciones adicionales (Opcional)</label>
                  <textarea rows="2" class="form-control form-control-sm" [(ngModel)]="form.diagnostico" placeholder="DETALLES U OBSERVACIONES RELEVANTES..."></textarea>
                </div>
              </div>
              <div class="modal-footer border-0">
                <button class="btn btn-secondary btn-sm px-3" (click)="mostrarModal.set(false)">Cancelar</button>
                <button class="btn btn-sm fw-semibold text-white px-4" style="background: #0d2847;" [disabled]="guardando()" (click)="guardar()">
                  <i class="bi bi-cloud-upload me-1"></i> {{ guardando() ? 'Registrando...' : 'Registrar Certificado' }}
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
})
export class MisBajasMedicasComponent implements OnInit {
  emp = signal<any>(null);
  bajas = signal<any[]>([]);
  error = signal('');
  mensaje = signal('');

  mostrarModal = signal(false);
  errorModal = signal('');
  guardando = signal(false);
  archivo: File | null = null;
  form: any = {};

  pdfUrl = signal<SafeResourceUrl | null>(null);
  pdfTitulo = signal('');

  constructor(private http: HttpClient, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.http.get<any>(`${API_URL}/mi/bajas-medicas`).subscribe({
      next: (r) => {
        this.emp.set(r.empleado);
        this.bajas.set(r.bajas || []);
      },
      error: (e) => this.error.set(e.error?.error || 'No se pudo cargar sus bajas médicas'),
    });
  }

  apellidoPaterno(ap?: string): string {
    return (ap || '').trim().split(/\s+/)[0] || '';
  }

  apellidoMaterno(ap?: string): string {
    return (ap || '').trim().split(/\s+/).slice(1).join(' ') || '';
  }

  abrirModal(): void {
    const hoy = new Date().toISOString().slice(0, 10);
    this.errorModal.set('');
    this.archivo = null;
    this.form = { tipoBaja: 'Primera Baja', tipoIncapacidad: 'Enfermedad 75%', fechaInicio: hoy, fechaFin: hoy, dias: 1, diagnostico: '' };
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
    this.errorModal.set('');
    if (!this.archivo) {
      this.errorModal.set('Debe adjuntar el certificado médico escaneado en PDF o imagen.');
      return;
    }
    const fd = new FormData();
    fd.append('tipoIncapacidad', this.form.tipoIncapacidad);
    fd.append('fechaInicio', this.form.fechaInicio);
    fd.append('fechaFin', this.form.fechaFin);
    fd.append('dias', String(this.form.dias));
    fd.append('diagnostico', this.form.diagnostico || '');
    fd.append('archivo', this.archivo);

    this.guardando.set(true);
    this.http.post(`${API_URL}/mi/bajas-medicas`, fd).subscribe({
      next: () => {
        this.guardando.set(false);
        this.mostrarModal.set(false);
        this.mensaje.set('Certificado registrado correctamente. Recuerde entregar el original en físico en RR.HH.');
        this.cargar();
      },
      error: (e) => {
        this.guardando.set(false);
        this.errorModal.set(e.error?.error || 'No se pudo registrar el certificado.');
      },
    });
  }

  cleanPath(ruta: string): string {
    return (ruta || '').replace(/^\/+/, '');
  }

  verPdf(ruta: string, titulo: string): void {
    this.pdfTitulo.set(titulo);
    this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(`/personal-api/documentos/${this.cleanPath(ruta)}`));
  }
}
