import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { API_URL } from '../core/auth.service';

@Component({
  selector: 'app-mis-vacaciones',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="mb-3">
      <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
        <i class="bi bi-calendar-heart me-2 text-primary"></i> Mis vacaciones
      </h4>
    </div>

    @if (error()) { <div class="alert alert-danger py-2 small">{{ error() }}</div> }
    @if (mensaje()) { <div class="alert alert-success py-2 small"><i class="bi bi-check-circle-fill me-1"></i> {{ mensaje() }}</div> }

    @if (data(); as d) {
      <!-- 1. Fila Superior: Resumen Disponible + Saldo por Gestión (Máx. 2 años acumulables) -->
      <div class="row g-3 mb-3">
        <div class="col-lg-4">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-3 d-flex flex-column justify-content-center text-center">
              <div class="mb-1">
                <span class="badge bg-primary px-2 py-1 me-1">Gestión {{ anioActual }}</span>
                <span class="badge bg-light text-dark border">{{ d.antiguedadAnios ?? 0 }} años</span>
              </div>
              <div class="display-6 fw-bold text-primary my-1">{{ d.disponibleTotal ?? 0 }}</div>
              <div class="small fw-semibold">Días disponibles</div>
              <div class="text-muted" style="font-size: 0.72rem;">
                {{ d.totalAsignados ?? 0 }} asignados — {{ d.totalUsados ?? 0 }} usados
              </div>
            </div>
          </div>
        </div>

        <div class="col-lg-8">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-3">
              <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-1">
                <span class="fw-bold small" style="color: var(--csc-blue);">
                  <i class="bi bi-calendar3 me-1"></i> Saldo por Gestión (Máx. 2 años acumulables)
                </span>
                <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle" style="font-size: 0.68rem;">
                  <i class="bi bi-info-circle me-1"></i> Todo saldo con más de 2 años se anula automáticamente
                </span>
              </div>
              <div class="d-flex flex-wrap gap-2">
                @for (s of d.saldos; track s.id) {
                  @let esAnulado = (s.estadoGestion || '').toLowerCase().includes('anulad') || (+s.diasAnulados || 0) > 0 || s.anio <= anioActual - 2;
                  @let disp = (+s.diasAsignados) - (+s.diasUsados) - (+s.diasAnulados || 0);
                  <div class="p-2 rounded border" style="min-width: 175px;"
                    [class.border-danger-subtle]="esAnulado"
                    [class.bg-danger-subtle]="esAnulado"
                    [class.border-primary-subtle]="!esAnulado">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                      <span class="fw-bold small">Gestión {{ s.anio }}</span>
                      <span class="badge" [class.bg-danger]="esAnulado" [class.bg-success]="!esAnulado" style="font-size: 0.64rem;">
                        {{ esAnulado ? 'Anulado (>2 años)' : 'Vigente' }}
                      </span>
                    </div>
                    <div class="fw-bold" [class.text-danger]="esAnulado" [class.text-primary]="!esAnulado">
                      {{ esAnulado ? ((s.diasAnulados || s.diasAsignados) + ' d. anulados') : (disp + ' d. disponibles') }}
                    </div>
                    <div class="text-muted" style="font-size: 0.68rem;">
                      {{ esAnulado ? ('Anulado por superar 2 años (' + s.diasAsignados + ' asig. / ' + s.diasUsados + ' us.)') : (s.diasAsignados + ' asig. / ' + s.diasUsados + ' us.') }}
                    </div>
                  </div>
                } @empty {
                  <div class="text-muted small py-2">Sin gestiones de vacación asignadas.</div>
                }
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 2. Permisos y Salidas Guardián -->
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body py-2 px-3 small">
          <div class="fw-semibold mb-1"><i class="bi bi-clock-history text-primary me-1"></i> Permisos y Salidas Guardián</div>
          <div class="text-muted" style="font-size: 0.76rem;">
            <i class="bi bi-info-circle me-1"></i> No cuentas con permisos o salidas institucionales registradas.
          </div>
        </div>
      </div>

      <!-- 3. Tarjeta de Solicitud (AF-04 vs DPN-02) -->
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-header bg-transparent fw-bold small py-2 px-3" style="color: var(--csc-blue);">
          <i class="bi bi-file-earmark-text me-1 text-primary"></i>
          {{ modo() === 'af04' ? 'Papeleta de Licencia a Cuenta de Vacación (Form. AF-04)' : 'Solicitud de Vacaciones (Form. DPN-02)' }}
        </div>
        <div class="card-body p-3">
          <!-- Selector Tipo de Solicitud * -->
          <label class="form-label small fw-semibold mb-2">Tipo de Solicitud <span class="text-danger">*</span></label>
          <div class="row g-2 mb-3">
            <div class="col-md-6">
              <div class="tipo-card p-3 rounded border d-flex align-items-center gap-3"
                [class.tipo-card-active]="modo() === 'af04'"
                (click)="cambiarModo('af04')">
                <div class="tipo-icon-box">
                  <i class="bi bi-file-earmark-text fs-4"></i>
                </div>
                <div class="small">
                  <div class="fw-bold">Papeleta de Licencia a Cuenta de Vacación (Form. AF-04) — (0.5 a 5 días)</div>
                  <div style="font-size: 0.72rem; opacity: 0.85;">A cuenta de vacación (0.5 a 5 días)</div>
                  <span class="badge mt-1" [ngClass]="modo() === 'af04' ? 'bg-light text-primary' : 'bg-light text-dark border'" style="font-size: 0.65rem;">
                    Formulario Oficial Form. AF-04
                  </span>
                </div>
              </div>
            </div>

            <div class="col-md-6">
              <div class="tipo-card p-3 rounded border d-flex align-items-center gap-3"
                [class.tipo-card-active]="modo() === 'dpn02'"
                (click)="cambiarModo('dpn02')">
                <div class="tipo-icon-box">
                  <i class="bi bi-brightness-high fs-4"></i>
                </div>
                <div class="small">
                  <div class="fw-bold">Solicitud de Vacaciones (Form. DPN-02) — (Más de 5 días)</div>
                  <div style="font-size: 0.72rem; opacity: 0.85;">Larga duración (Más de 5 días)</div>
                  <span class="badge mt-1" [ngClass]="modo() === 'dpn02' ? 'bg-light text-primary' : 'bg-light text-dark border'" style="font-size: 0.65rem;">
                    Formulario Oficial Form. DPN-02
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Aviso amarillo entrega física -->
          <div class="alert alert-warning py-2 px-3 small mb-3">
            <i class="bi bi-exclamation-triangle-fill me-2"></i>
            Debe entregar su papeleta original firmada en oficinas de Recursos Humanos para su aprobación.
          </div>

          <!-- Duración / Días solicitados -->
          @if (modo() === 'af04') {
            <div class="row g-3 mb-3">
              <div [class.col-md-6]="+form.diasSolicitados === 0.5" [class.col-12]="+form.diasSolicitados !== 0.5">
                <label class="form-label small fw-semibold mb-1"><i class="bi bi-hourglass-split me-1"></i> Duración en días <span class="text-danger">*</span></label>
                <select class="form-select form-select-sm" [(ngModel)]="form.diasSolicitados" (ngModelChange)="onDuracionChange($event)">
                  <option [ngValue]="0.5">0.5 días (Medio día)</option>
                  <option [ngValue]="1">1 día</option>
                  <option [ngValue]="2">2 días</option>
                  <option [ngValue]="3">3 días</option>
                  <option [ngValue]="4">4 días</option>
                  <option [ngValue]="5">5 días</option>
                </select>
                <div class="form-text" style="font-size: 0.7rem;">Licencias a cuenta de vacación otorgables entre 0.5 y 5 días hábiles.</div>
              </div>

              @if (+form.diasSolicitados === 0.5) {
                <div class="col-md-6">
                  <label class="form-label small fw-semibold mb-1"><i class="bi bi-sun me-1 text-warning"></i> Turno de Medio Día <span class="text-danger">*</span></label>
                  <div class="btn-group btn-group-sm w-100">
                    <button type="button" class="btn fw-semibold"
                      [ngClass]="form.turnoMedioDia === 'Mañana' ? 'btn-primary' : 'btn-outline-primary'"
                      (click)="form.turnoMedioDia = 'Mañana'">
                      <i class="bi bi-sunrise me-1"></i> Mañana
                    </button>
                    <button type="button" class="btn fw-semibold"
                      [ngClass]="form.turnoMedioDia === 'Tarde' ? 'btn-primary' : 'btn-outline-primary'"
                      (click)="form.turnoMedioDia = 'Tarde'">
                      <i class="bi bi-sunset me-1"></i> Tarde
                    </button>
                  </div>
                  <div class="form-text" style="font-size: 0.7rem;">Indique si el permiso de medio día es en la mañana o en la tarde.</div>
                </div>
              }
            </div>
          } @else {
            <div class="mb-3">
              <label class="form-label small fw-semibold mb-1"><i class="bi bi-calendar-check me-1"></i> Días solicitados <span class="text-danger">*</span></label>
              <input
                type="number"
                step="0.5"
                min="5.5"
                [max]="d.disponibleTotal ?? 0"
                class="form-control form-control-sm"
                [class.is-invalid]="excedeSaldo()"
                [(ngModel)]="form.diasSolicitados"
                (ngModelChange)="onDiasInput($event)"
              />
              @if (excedeSaldo()) {
                <div class="text-danger fw-semibold mt-1" style="font-size: 0.74rem;">
                  <i class="bi bi-exclamation-octagon-fill me-1"></i>
                  No puedes solicitar {{ form.diasSolicitados }} días porque solo tienes {{ d.disponibleTotal ?? 0 }} día(s) disponibles.
                </div>
              } @else {
                <div class="form-text" style="font-size: 0.7rem;">Puede solicitar más de 5 días hasta su saldo disponible ({{ d.disponibleTotal ?? 0 }} día(s)).</div>
              }
            </div>
          }

          <!-- Fecha Desde / Hasta -->
          <div class="row g-3 mb-3">
            <div class="col-md-6">
              <label class="form-label small fw-semibold mb-1">{{ modo() === 'af04' ? 'Fecha Desde (Del)' : 'Fecha Desde' }} <span class="text-danger">*</span></label>
              <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaInicio" (change)="calcularDias()" />
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold mb-1">{{ modo() === 'af04' ? 'Fecha Hasta (Al)' : 'Fecha Hasta' }} <span class="text-danger">*</span></label>
              <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaFin" (change)="calcularDias()" />
            </div>
          </div>

          <!-- Adjuntar Papeleta/Solicitud Firmada -->
          <div class="mb-3">
            <label class="form-label small fw-semibold mb-1">
              <i class="bi bi-paperclip me-1"></i>
              {{ modo() === 'af04' ? 'Papeleta de Licencia Firmada (Digital / Escaneada en PDF o Imagen)' : 'Solicitud de Vacación Firmada (Digital / Escaneada en PDF o Imagen)' }}
              <span class="text-danger">*</span>
            </label>
            <input type="file" accept=".pdf,.jpg,.jpeg,.png" class="form-control form-control-sm" (change)="onFile($event)" />
            <div class="form-text" style="font-size: 0.7rem;">
              Adjunte su {{ modo() === 'af04' ? 'Papeleta de Licencia (Form. AF-04)' : 'Solicitud de Vacaciones (Form. DPN-02)' }} debidamente firmada en formato PDF o imagen JPG/PNG (Máx. 15 MB).
            </div>
          </div>

          <!-- Motivo / Justificación -->
          <div class="mb-3">
            <label class="form-label small fw-semibold mb-1">Motivo / Justificación</label>
            <input type="text" class="form-control form-control-sm" [(ngModel)]="form.motivo" placeholder="Opcional: Motivo institucional de la solicitud" />
          </div>

          <!-- Contraseña para verificar identidad * -->
          <div class="mb-3">
            <label class="form-label small fw-semibold mb-1 text-primary">
              <i class="bi bi-shield-lock-fill me-1"></i> Contraseña para verificar identidad <span class="text-danger">*</span>
            </label>
            <input type="password" class="form-control form-control-sm" [(ngModel)]="form.passwordConfirm" placeholder="Ingresa tu contraseña para verificar que eres la persona" autocomplete="current-password" />
            <div class="form-text" style="font-size: 0.7rem;">Ingresa tu contraseña para verificar que eres la persona que realiza la solicitud.</div>
          </div>

          @if (modo() === 'af04') {
            <div class="alert alert-warning py-2 px-3 small mb-3">
              <i class="bi bi-exclamation-triangle-fill me-1"></i>
              <strong>Recomendación institucional:</strong> Las licencias se otorgarán por un mínimo de medio día y máximo de cinco días.
            </div>
          }

          <button class="btn btn-sm fw-semibold text-white px-4 py-2" style="background: #0d2847;" [disabled]="enviando() || excedeSaldo()" (click)="solicitar()">
            <i class="bi bi-send me-1"></i>
            {{ enviando() ? 'Enviando...' : (modo() === 'af04' ? 'Solicitar Papeleta AF-04' : 'Solicitar Vacación DPN-02') }}
          </button>
        </div>
      </div>

      <!-- 4. Historial de Solicitudes -->
      <div class="card border-0 shadow-sm">
        <div class="card-header bg-transparent d-flex justify-content-between align-items-center py-2 px-3">
          <span class="fw-bold small"><i class="bi bi-clock-history me-1 text-primary"></i> Historial de Solicitudes</span>
          <span class="badge bg-dark px-2 py-1">{{ d.solicitudes?.length || 0 }} trámite(s)</span>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>N° Papeleta/Código</th>
                <th>Tipo de Trámite</th>
                <th>Días</th>
                <th>Período (Del / Al)</th>
                <th>Doc. Digital</th>
                <th>Estado</th>
                <th class="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (s of d.solicitudes; track s.id) {
                <tr>
                  <td>
                    <div class="fw-bold text-primary">TR-{{ s.id }}</div>
                    <div class="text-muted" style="font-size: 0.7rem;">{{ s.creadoEn | date:'dd/MM/yyyy' }}</div>
                  </td>
                  <td>
                    <span class="badge" [ngClass]="+s.diasSolicitados <= 5 ? 'bg-info text-dark' : 'bg-primary'">
                      {{ +s.diasSolicitados <= 5 ? 'Licencia (Form. AF-04)' : 'Vacaciones (Form. DPN-02)' }}
                    </span>
                  </td>
                  <td class="fw-semibold">
                    {{ s.diasSolicitados }} día(s)
                    @if (+s.diasSolicitados === 0.5 && s.motivo?.includes('[Medio día:')) {
                      <div class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle mt-1" style="font-size: 0.65rem;">
                        {{ s.motivo.includes('Tarde') ? 'Turno: Tarde' : 'Turno: Mañana' }}
                      </div>
                    }
                  </td>
                  <td class="text-nowrap">Del {{ s.fechaInicio | date:'dd/MM/yyyy':'UTC' }} Al {{ s.fechaFin | date:'dd/MM/yyyy':'UTC' }}</td>
                  <td>
                    @if (s.rutaArchivo) {
                      <button class="btn btn-sm btn-outline-primary py-0 px-2" (click)="verPdf(s.rutaArchivo, 'Respaldo TR-' + s.id)">
                        <i class="bi bi-eye me-1"></i> Ver lo subido
                      </button>
                    } @else {
                      <span class="text-muted">—</span>
                    }
                  </td>
                  <td>
                    <div class="d-flex flex-column gap-1 align-items-start">
                      <span class="badge"
                        [class.bg-warning]="s.estado === 'pendiente'"
                        [class.text-dark]="s.estado === 'pendiente' || s.estado === 'visto_digital'"
                        [class.bg-info]="s.estado === 'visto_digital'"
                        [class.bg-success]="s.estado === 'aprobada'"
                        [class.bg-danger]="s.estado === 'rechazada'">
                        {{
                          s.estado === 'pendiente'
                            ? 'Pendiente de Revisión en RRHH'
                            : s.estado === 'visto_digital'
                              ? 'Visto en Digital por RRHH'
                              : s.estado === 'aprobada'
                                ? 'Aprobada'
                                : 'Rechazada'
                        }}
                      </span>
                      @if (s.estado === 'pendiente' || s.estado === 'visto_digital') {
                        <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle" style="font-size: 0.65rem;">
                          {{ s.estado === 'visto_digital' ? 'Debe entregar boleta física en RRHH' : 'Pendiente entrega de boleta física' }}
                        </span>
                      }
                    </div>
                  </td>
                  <td class="text-end">
                    <button class="btn btn-sm btn-outline-primary py-0 px-2" (click)="boleta.set(s)">
                      <i class="bi bi-printer me-1"></i> Ver / Imprimir
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="text-center text-muted py-4">Sin solicitudes registradas.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>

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

      <!-- MODAL BOLETA IMPRIMIBLE -->
      @if (boleta(); as b) {
        <div class="modal-backdrop fade show no-print"></div>
        <div class="modal fade show d-block" tabindex="-1" (click)="boleta.set(null)">
          <div class="modal-dialog modal-lg modal-dialog-centered" (click)="$event.stopPropagation()">
            <div class="modal-content border-0 shadow-lg">
              <div class="modal-header no-print" style="background: #0d2847; color: #fff;">
                <h6 class="modal-title fw-bold mb-0"><i class="bi bi-printer me-2"></i> Boleta ({{ +b.diasSolicitados <= 5 ? 'Form. AF-04' : 'Form. DPN-02' }})</h6>
                <button type="button" class="btn-close btn-close-white" (click)="boleta.set(null)"></button>
              </div>
              <div class="modal-body p-4 bg-white text-dark">
                <div class="d-flex justify-content-between align-items-center border-bottom pb-3 mb-3">
                  <div class="d-flex align-items-center gap-3">
                    <img src="csclogo.jpeg" alt="CSC" style="height: 54px; border-radius: 6px;" />
                    <div>
                      <div class="fw-bold" style="color: #0f2557;">CAJA DE SALUD DE CAMINOS Y R.A.</div>
                      <div class="small text-muted">Unidad de Recursos Humanos — Control de Personal</div>
                    </div>
                  </div>
                  <div class="text-end">
                    <div class="badge bg-primary fs-6">{{ +b.diasSolicitados <= 5 ? 'FORM. AF-04' : 'FORM. DPA-02' }}</div>
                    <div class="small text-muted mt-1">N.° Trámite: TR-{{ b.id }}</div>
                  </div>
                </div>
                <table class="table table-bordered table-sm small mb-4">
                  <tbody>
                    <tr><th style="width: 30%; background: #f8fafc;">Funcionario</th><td class="fw-bold text-uppercase">{{ d.empleado?.apellido }} {{ d.empleado?.nombre }}</td></tr>
                    <tr><th style="background: #f8fafc;">Cédula de Identidad</th><td>{{ d.empleado?.ci || '—' }}</td></tr>
                    <tr><th style="background: #f8fafc;">Período</th><td><strong>{{ b.fechaInicio | date:'dd/MM/yyyy':'UTC' }}</strong> al <strong>{{ b.fechaFin | date:'dd/MM/yyyy':'UTC' }}</strong> ({{ b.diasSolicitados }} días)</td></tr>
                    <tr><th style="background: #f8fafc;">Estado</th><td class="text-uppercase fw-bold">{{ b.estado }}</td></tr>
                    <tr><th style="background: #f8fafc;">Motivo</th><td>{{ b.motivo || 'Sin observaciones' }}</td></tr>
                  </tbody>
                </table>
                <div class="row text-center mt-5 pt-3 small">
                  <div class="col-4"><div class="border-top pt-2 mx-2">Firma del Funcionario</div></div>
                  <div class="col-4"><div class="border-top pt-2 mx-2">Inmediato Superior</div></div>
                  <div class="col-4"><div class="border-top pt-2 mx-2">Vo.Bo. Recursos Humanos</div></div>
                </div>
              </div>
              <div class="modal-footer border-0 no-print">
                <button class="btn btn-secondary btn-sm" (click)="boleta.set(null)">Cerrar</button>
                <button class="btn btn-primary btn-sm fw-semibold" (click)="imprimir()"><i class="bi bi-printer-fill me-1"></i> Imprimir / Guardar PDF</button>
              </div>
            </div>
          </div>
        </div>
      }
    }
  `,
  styles: [`
    .tipo-card {
      cursor: pointer;
      transition: all 0.15s ease;
      background: var(--bg-card, #ffffff);
    }
    .tipo-card:hover {
      border-color: #2563eb !important;
    }
    .tipo-card-active {
      background: #0d6efd !important;
      color: #ffffff !important;
      border-color: #0d6efd !important;
    }
    .tipo-icon-box {
      width: 44px;
      height: 44px;
      border-radius: 10px;
      background: rgba(255, 255, 255, 0.18);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
  `],
})
export class MisVacacionesComponent implements OnInit {
  data = signal<any>(null);
  error = signal('');
  mensaje = signal('');
  enviando = signal(false);
  modo = signal<'af04' | 'dpn02'>('af04');
  anioActual = new Date().getFullYear();

  archivo: File | null = null;
  pdfUrl = signal<SafeResourceUrl | null>(null);
  pdfTitulo = signal('');
  boleta = signal<any>(null);

  form: any = {
    fechaInicio: '',
    fechaFin: '',
    diasSolicitados: 1,
    turnoMedioDia: 'Mañana',
    motivo: '',
    passwordConfirm: '',
  };

  constructor(private http: HttpClient, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.http.get<any>(`${API_URL}/mi/vacaciones`).subscribe({
      next: (r) => this.data.set(r),
      error: (e) => this.error.set(e.error?.error || 'No se pudo cargar sus vacaciones'),
    });
  }

  cambiarModo(m: 'af04' | 'dpn02'): void {
    this.modo.set(m);
    this.form.diasSolicitados = m === 'af04' ? 1 : 6;
  }

  onDuracionChange(val: number): void {
    if (Number(val) === 0.5 && this.form.fechaInicio) {
      this.form.fechaFin = this.form.fechaInicio;
    }
  }

  onFile(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.archivo = input.files?.[0] || null;
  }

  calcularDias(): void {
    if (this.modo() === 'af04' && Number(this.form.diasSolicitados) === 0.5 && this.form.fechaInicio) {
      this.form.fechaFin = this.form.fechaInicio;
      return;
    }
    if (!this.form.fechaInicio || !this.form.fechaFin) return;
    const d = new Date(this.form.fechaInicio + 'T00:00:00');
    const fin = new Date(this.form.fechaFin + 'T00:00:00');
    let n = 0;
    while (d <= fin) {
      if (d.getDay() !== 0 && d.getDay() !== 6) n++;
      d.setDate(d.getDate() + 1);
    }
    if (n > 0) this.form.diasSolicitados = n;
  }

  excedeSaldo(): boolean {
    const disp = Number(this.data()?.disponibleTotal ?? 0);
    return Number(this.form.diasSolicitados || 0) > disp;
  }

  onDiasInput(val: any): void {
    const disp = Number(this.data()?.disponibleTotal ?? 0);
    const num = Number(val);
    if (!isNaN(num) && num > disp && disp > 0) {
      this.form.diasSolicitados = disp;
    }
  }

  solicitar(): void {
    this.error.set('');
    this.mensaje.set('');
    const disp = Number(this.data()?.disponibleTotal ?? 0);
    if (Number(this.form.diasSolicitados || 0) > disp) {
      this.error.set(`No puedes solicitar más días (${this.form.diasSolicitados}) que tu saldo disponible (${disp} día(s)).`);
      return;
    }
    if (!this.form.fechaInicio || !this.form.fechaFin) {
      this.error.set('Debe seleccionar Fecha Desde y Fecha Hasta.');
      return;
    }
    if (!this.archivo) {
      this.error.set('Debe adjuntar su papeleta o solicitud firmada en PDF o imagen.');
      return;
    }
    if (!this.form.passwordConfirm) {
      this.error.set('Debe ingresar su contraseña para verificar su identidad.');
      return;
    }

    const fd = new FormData();
    fd.append('tipoSolicitud', this.modo() === 'af04' ? 'permiso' : 'vacacion_anual');
    fd.append('fechaInicio', this.form.fechaInicio);
    fd.append('fechaFin', this.form.fechaFin);
    fd.append('diasSolicitados', String(this.form.diasSolicitados));
    if (Number(this.form.diasSolicitados) === 0.5) {
      fd.append('turnoMedioDia', this.form.turnoMedioDia || 'Mañana');
    }
    fd.append('motivo', this.form.motivo || '');
    fd.append('passwordConfirm', this.form.passwordConfirm);
    fd.append('archivo', this.archivo);

    this.enviando.set(true);
    this.http.post(`${API_URL}/mi/vacaciones`, fd).subscribe({
      next: () => {
        this.enviando.set(false);
        this.mensaje.set('Solicitud enviada correctamente. Recuerde entregar la boleta física original en RR.HH.');
        this.archivo = null;
        this.form = { fechaInicio: '', fechaFin: '', diasSolicitados: this.modo() === 'af04' ? 1 : 6, turnoMedioDia: 'Mañana', motivo: '', passwordConfirm: '' };
        this.cargar();
      },
      error: (e) => {
        this.enviando.set(false);
        this.error.set(e.error?.error || 'No se pudo enviar la solicitud');
      },
    });
  }

  verPdf(ruta: string, titulo: string): void {
    const clean = (ruta || '').replace(/^\/+/, '');
    this.pdfTitulo.set(titulo);
    this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(`/personal-api/documentos/${clean}`));
  }

  imprimir(): void {
    window.print();
  }
}
