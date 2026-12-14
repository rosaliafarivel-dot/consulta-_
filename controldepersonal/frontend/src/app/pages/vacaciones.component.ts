import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { API_URL, AuthService } from '../core/auth.service';

type SeccionVac = 'portada' | 'licencias' | 'vacaciones' | 'anuladas';

@Component({
  selector: 'app-vacaciones',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <!-- ==================== VISTA 1: PORTADA GESTIÓN DE LICENCIAS Y VACACIONES ==================== -->
    @if (seccion() === 'portada') {
      <div class="mb-4">
        <h4 class="fw-bold mb-1" style="color: var(--csc-blue);">
          <i class="bi bi-calendar2-week-fill me-2 text-primary"></i> Gestión de Licencias y Vacaciones
        </h4>
        <small class="text-muted">Régimen institucional aplicable exclusivamente a <strong>Personal con ÍTEM (Modalidad 1)</strong>.</small>
      </div>

      <div class="row g-4 mb-3">
        <!-- Tarjeta 1: PAPELETA DE LICENCIA (Form. AF-04) -->
        <div class="col-md-6">
          <div class="card h-100 border-0 shadow-sm hub-card" (click)="abrirSeccion('licencias')">
            <div class="card-body p-4 text-center d-flex flex-column justify-content-between">
              <div>
                <div class="hub-icon-wrap mb-3 position-relative" style="background: rgba(37, 99, 235, 0.12);">
                  <i class="bi bi-file-earmark-text text-primary" style="font-size: 36px;"></i>
                  @if (pendientesLicencias() > 0) {
                    <span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">{{ pendientesLicencias() }}</span>
                  }
                </div>
                <h5 class="fw-bold mb-2" style="color: var(--csc-blue);">PAPELETA DE LICENCIA (A cuenta de vacación)</h5>
                <p class="text-muted small mb-3">Solicitudes de corta duración de medio día (0.5) a cinco (5) días hábiles (Form. AF-04).</p>
                <div class="mb-3">
                  @if (pendientesLicencias() === 0) {
                    <span class="badge bg-success rounded-pill px-3 py-2"><i class="bi bi-check-circle-fill me-1"></i> Al día (Sin pendientes)</span>
                  } @else {
                    <span class="badge bg-danger rounded-pill px-3 py-2"><i class="bi bi-hourglass-split me-1"></i> {{ pendientesLicencias() }} pendiente(s) de entrega física</span>
                  }
                </div>
              </div>
              <button class="btn btn-primary w-100 fw-semibold"><i class="bi bi-folder2-open me-1"></i> Gestionar Licencias</button>
            </div>
          </div>
        </div>

        <!-- Tarjeta 2: VACACIONES ANUALES (Form. DPN-02) -->
        <div class="col-md-6">
          <div class="card h-100 border-0 shadow-sm hub-card" (click)="abrirSeccion('vacaciones')">
            <div class="card-body p-4 text-center d-flex flex-column justify-content-between">
              <div>
                <div class="hub-icon-wrap mb-3 position-relative" style="background: rgba(15, 37, 87, 0.10);">
                  <i class="bi bi-brightness-high" style="font-size: 36px; color: #0f2557;"></i>
                  @if (pendientesAnuales() > 0) {
                    <span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger">{{ pendientesAnuales() }}</span>
                  }
                </div>
                <h5 class="fw-bold mb-2" style="color: var(--csc-blue);">VACACIONES ANUALES</h5>
                <p class="text-muted small mb-3">Solicitudes de descanso anual para períodos mayores a 5 días hábiles (Form. DPN-02).</p>
                <div class="mb-3">
                  @if (pendientesAnuales() === 0) {
                    <span class="badge bg-success rounded-pill px-3 py-2"><i class="bi bi-check-circle-fill me-1"></i> Al día (Sin pendientes)</span>
                  } @else {
                    <span class="badge bg-danger rounded-pill px-3 py-2"><i class="bi bi-hourglass-split me-1"></i> {{ pendientesAnuales() }} pendiente(s) de entrega física</span>
                  }
                </div>
              </div>
              <button class="btn w-100 fw-semibold text-white" style="background: #163263;"><i class="bi bi-sun me-1"></i> Gestionar Vacaciones</button>
            </div>
          </div>
        </div>
      </div>

      <div class="alert alert-info border-info-subtle d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 px-3 small shadow-sm">
        <div class="d-flex align-items-center gap-2">
          <i class="bi bi-info-circle-fill text-info"></i>
          <span>
            <strong>Administración de descansos y permisos:</strong> Seleccione una sección para consultar, registrar solicitudes o validar la recepción física original del personal con Ítem.
          </span>
        </div>
        <button class="btn btn-sm btn-outline-danger fw-semibold" (click)="abrirSeccion('anuladas')">
          <i class="bi bi-archive me-1"></i> Vacaciones Anuladas (&gt; 2 años)
          <span class="badge bg-danger ms-1">{{ saldosAnulados().length }}</span>
        </button>
      </div>
    }

    <!-- ==================== VISTA 2C: VACACIONES ANULADAS (> 2 AÑOS) ==================== -->
    @if (seccion() === 'anuladas') {
      <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div>
          <button class="btn btn-sm btn-outline-secondary py-0 px-2 mb-1" (click)="seccion.set('portada')">← Volver a selección</button>
          <h4 class="fw-bold mb-0 text-danger"><i class="bi bi-archive-fill me-2"></i> Vacaciones Anuladas (&gt; 2 años)</h4>
          <small class="text-muted">Gestiones prescritas automáticamente por superar los 2 años máximos de acumulación (Art. 23).</small>
        </div>
      </div>

      <div class="card border-0 shadow-sm">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr><th>Funcionario</th><th>CI</th><th>Gestión</th><th>Días Asignados</th><th>Días Usados</th><th>Días Anulados</th><th>Estado</th></tr>
            </thead>
            <tbody>
              @for (sa of saldosAnulados(); track sa.id) {
                <tr>
                  <td class="fw-bold text-uppercase">{{ sa.empleado?.apellido }} {{ sa.empleado?.nombre }}</td>
                  <td>{{ sa.empleado?.ci || '—' }}</td>
                  <td><span class="badge bg-secondary">{{ sa.anio }}</span></td>
                  <td>{{ sa.diasAsignados }} d</td>
                  <td>{{ sa.diasUsados }} d</td>
                  <td class="fw-bold text-danger">{{ sa.diasAnulados || sa.diasAsignados }} d</td>
                  <td><span class="badge bg-danger-subtle text-danger">{{ sa.estadoGestion || 'Anulada (>2 años)' }}</span></td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="text-center text-muted py-4">No existen gestiones de vacaciones anuladas.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    <!-- ==================== VISTA 2A: PAPELETAS DE LICENCIA (FORM. AF-04) ==================== -->
    @if (seccion() === 'licencias') {
      <div class="d-flex justify-content-between align-items-start mb-3 flex-wrap gap-2">
        <div>
          <div class="d-flex align-items-center gap-2 mb-1">
            <button class="btn btn-sm btn-outline-secondary py-0 px-2" (click)="seccion.set('portada')">← Volver a selección</button>
            <span class="badge bg-primary">FORM. AF-04 (0.5 a 5 días)</span>
          </div>
          <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
            <i class="bi bi-file-earmark-text me-2 text-primary"></i> Papeletas de Licencia (A cuenta de vacación)
          </h4>
          <small class="text-muted">Solicitudes de corta duración de medio día (0.5) a cinco (5) días hábiles con trazabilidad digital y control de entrega física.</small>
        </div>
        @if (auth.canEdit()) {
          <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="mostrarCrear.set(true)">
            <i class="bi bi-plus-circle me-1"></i> + Nueva Papeleta (Form. AF-04)
          </button>
        }
      </div>

      <!-- Separar por Personal -->
      <div class="d-flex align-items-center flex-wrap gap-2 mb-3 small">
        <span class="text-muted fw-semibold"><i class="bi bi-people me-1"></i> Separar por Personal:</span>
        <button class="btn btn-sm rounded-pill px-3" [ngClass]="filtroTipo() === '' ? 'btn-dark' : 'btn-outline-secondary'" (click)="filtroTipo.set('')">
          Todos <span class="badge bg-white text-dark ms-1">{{ solicitudesSeccion().length }}</span>
        </button>
        <button class="btn btn-sm rounded-pill px-3" [ngClass]="filtroTipo() === 'Administrativo' ? 'btn-primary' : 'btn-outline-primary'" (click)="filtroTipo.set('Administrativo')">
          Administrativos <span class="badge bg-primary text-white ms-1">{{ countTipo('Administrativo') }}</span>
        </button>
        <button class="btn btn-sm rounded-pill px-3" [ngClass]="filtroTipo() === 'Salud' ? 'btn-success' : 'btn-outline-success'" (click)="filtroTipo.set('Salud')">
          Personal de Salud <span class="badge bg-success text-white ms-1">{{ countTipo('Salud') }}</span>
        </button>
        <button class="btn btn-sm rounded-pill px-3" [ngClass]="filtroTipo() === 'Manual' ? 'btn-warning text-dark' : 'btn-outline-warning text-dark'" (click)="filtroTipo.set('Manual')">
          Manuales <span class="badge bg-warning text-dark ms-1">{{ countTipo('Manual') }}</span>
        </button>
      </div>

      <!-- 4 KPIs Entrega Física / Visto Digital -->
      <div class="row g-3 mb-3">
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm h-100" style="border-left: 4px solid #f59e0b !important;">
            <div class="card-body py-3 d-flex align-items-center gap-3">
              <div class="vac-kpi-icon" style="background: #fef3c7; color: #d97706;"><i class="bi bi-hourglass-split"></i></div>
              <div>
                <div class="small text-muted">Pendientes Entrega Física</div>
                <div class="fs-5 fw-bold">{{ pendientesCount() }}</div>
              </div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm h-100" style="border-left: 4px solid #10b981 !important;">
            <div class="card-body py-3 d-flex align-items-center gap-3">
              <div class="vac-kpi-icon" style="background: #d1fae5; color: #059669;"><i class="bi bi-check-circle"></i></div>
              <div>
                <div class="small text-muted">Documentos Entregados</div>
                <div class="fs-5 fw-bold">{{ aprobadasCount() }}</div>
              </div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm h-100" style="border-left: 4px solid #0284c7 !important;">
            <div class="card-body py-3 d-flex align-items-center gap-3">
              <div class="vac-kpi-icon" style="background: #e0f2fe; color: #0284c7;"><i class="bi bi-eye"></i></div>
              <div>
                <div class="small text-muted">Vistos en Sistema (Digital)</div>
                <div class="fs-5 fw-bold">{{ historialSeccion().length }}</div>
              </div>
            </div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm h-100" style="border-left: 4px solid #64748b !important;">
            <div class="card-body py-3 d-flex align-items-center gap-3">
              <div class="vac-kpi-icon" style="background: #f1f5f9; color: #475569;"><i class="bi bi-eye-slash"></i></div>
              <div>
                <div class="small text-muted">Pendientes de Visto Digital</div>
                <div class="fs-5 fw-bold">{{ pendientesCount() }}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Tarjeta 1: Solicitudes Pendientes de Entrega Física -->
      <div class="card border-0 shadow-sm mb-3" style="border-left: 4px solid #f59e0b !important;">
        <div class="card-body">
          <div class="fw-bold small mb-1"><i class="bi bi-hourglass-split text-warning me-1"></i> Solicitudes de Licencia — Deben Pasar a Dejar en Físico</div>
          <div class="text-muted small mb-3">Personal que aún debe presentar su boleta física en RRHH para aprobar su licencia.</div>

          @if (pendientesLista().length > 0) {
            <div class="table-responsive">
              <table class="table table-hover align-middle table-sm mb-0 small">
                <thead class="table-light">
                  <tr><th>Personal</th><th>Tipo de Personal</th><th>Período</th><th>Días</th><th>Doc. Digital</th><th class="text-end">Acciones</th></tr>
                </thead>
                <tbody>
                  @for (v of pendientesLista(); track v.id) {
                    <tr>
                      <td>
                        <div class="fw-bold text-uppercase">{{ v.empleado?.apellido }} {{ v.empleado?.nombre }}</div>
                        <div class="text-muted" style="font-size: 0.7rem;">CI: {{ v.empleado?.ci }}</div>
                      </td>
                      <td><span class="badge bg-primary">{{ v.empleado?.tipoPersonal || 'Administrativo' }}</span></td>
                      <td class="text-nowrap">{{ v.fechaInicio | date:'dd/MM/yyyy':'UTC' }} a {{ v.fechaFin | date:'dd/MM/yyyy':'UTC' }}</td>
                      <td><span class="badge bg-primary">Pide: {{ v.diasSolicitados }} día(s)</span></td>
                      <td>
                        @if (v.rutaArchivo) {
                          <a class="btn btn-sm btn-outline-primary py-0 px-2 me-1" [href]="'/personal-api/documentos/' + v.rutaArchivo" target="_blank" title="Ver archivo subido por funcionario">
                            <i class="bi bi-file-earmark-pdf me-1"></i> Archivo
                          </a>
                        }
                        <button class="btn btn-sm btn-outline-secondary py-0 px-2" (click)="boleta.set(v)">
                          <i class="bi bi-printer me-1"></i> Boleta
                        </button>
                      </td>
                      <td class="text-end text-nowrap">
                        @if (v.estado === 'visto_digital') {
                          <span class="badge bg-info text-dark me-1"><i class="bi bi-eye-fill me-1"></i> Visto Digital</span>
                        }
                        @if (auth.canEdit()) {
                          @if (v.estado === 'pendiente') {
                            <button class="btn btn-sm btn-outline-info py-0 px-2 me-1" (click)="cambiarEstado(v.id, 'visto_digital')">
                              <i class="bi bi-eye me-1"></i> Visto Digital
                            </button>
                          }
                          <button class="btn btn-sm btn-success py-0 px-2 me-1" (click)="cambiarEstado(v.id, 'aprobada')"><i class="bi bi-check-lg me-1"></i> Recepcionar y Aprobar</button>
                          <button class="btn btn-sm btn-outline-danger py-0 px-2" (click)="cambiarEstado(v.id, 'rechazada')">Rechazar</button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="text-center py-3 text-muted small">
              <div class="text-success fs-4 mb-1"><i class="bi bi-check-circle"></i></div>
              No existen solicitudes de licencia pendientes de entrega física.
            </div>
          }
        </div>
      </div>

      <!-- Tarjeta 2: Historial de Licencias Concedidas (Form. AF-04) -->
      <div class="card border-0 shadow-sm" style="border-left: 4px solid #10b981 !important;">
        <div class="card-header bg-transparent d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 px-3">
          <div>
            <div class="fw-bold small"><i class="bi bi-file-earmark-check text-success me-1"></i> Historial de Licencias Concedidas (Form. AF-04)</div>
            <div class="text-muted" style="font-size: 0.72rem;">Licencias ya recepcionadas en físico, aprobadas o cerradas.</div>
          </div>
          <div class="d-flex align-items-center gap-2">
            <select class="form-select form-select-sm" style="width: 140px;" [(ngModel)]="filtroGestion">
              <option value="">Gestión: Todas</option>
              <option value="2026">2026</option>
              <option value="2025">2025</option>
            </select>
            <span class="badge bg-success px-3 py-2">{{ historialSeccion().length }} registros</span>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>Personal</th>
                <th>Tipo de Personal</th>
                <th>Período</th>
                <th>Días</th>
                <th>Visto Digital</th>
                <th>Doc. Digital</th>
                <th>Estado Entrega Física</th>
                <th>Estado</th>
                <th>Acción de Impresión</th>
              </tr>
            </thead>
            <tbody>
              @for (v of historialSeccion(); track v.id) {
                <tr>
                  <td>
                    <div class="fw-bold text-uppercase">{{ v.empleado?.apellido }} {{ v.empleado?.nombre }}</div>
                    <div class="text-muted" style="font-size: 0.7rem;">CI: {{ v.empleado?.ci }}</div>
                  </td>
                  <td><span class="badge bg-primary">{{ v.empleado?.tipoPersonal || 'Administrativo' }}</span></td>
                  <td class="text-nowrap">{{ v.fechaInicio | date:'dd/MM/yyyy':'UTC' }} a {{ v.fechaFin | date:'dd/MM/yyyy':'UTC' }}</td>
                  <td><span class="badge bg-light text-dark border">Tomó: {{ v.diasSolicitados }} día(s)</span></td>
                  <td><span class="badge bg-success"><i class="bi bi-eye me-1"></i> Visto</span></td>
                  <td><button class="btn btn-sm btn-outline-primary py-0 px-2" (click)="boleta.set(v)"><i class="bi bi-file-earmark-pdf me-1"></i> Ver PDF</button></td>
                  <td>
                    @if (v.estado === 'aprobada') {
                      <span class="badge bg-success-subtle text-success">Entregado</span>
                    } @else {
                      <span class="badge bg-warning text-dark">Pendiente</span>
                    }
                  </td>
                  <td>
                    <span class="badge text-capitalize" [class.bg-success]="v.estado === 'aprobada'" [class.bg-danger]="v.estado === 'rechazada'">{{ v.estado }}</span>
                  </td>
                  <td>
                    <button class="btn btn-sm btn-outline-primary py-0 px-2" (click)="boleta.set(v)">
                      <i class="bi bi-printer me-1"></i> Imprimir Boleta
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="9" class="text-center text-muted py-4">Sin registros históricos de licencias.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    <!-- ==================== VISTA 2B: VACACIONES ANUALES INSTITUCIONALES (FORM. DPN-02) ==================== -->
    @if (seccion() === 'vacaciones') {
      <div class="d-flex justify-content-between align-items-start mb-3 flex-wrap gap-2">
        <div>
          <div class="d-flex align-items-center gap-2 mb-1">
            <button class="btn btn-sm btn-outline-secondary py-0 px-2" (click)="seccion.set('portada')">← Volver a selección</button>
            <span class="badge bg-warning text-dark">FORM. DPN-02 (> 5 días)</span>
          </div>
          <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
            <i class="bi bi-brightness-high-fill text-warning me-2"></i> Vacaciones Anuales Institucionales
          </h4>
          <small class="text-muted">Solicitudes de descanso anual para períodos mayores a 5 días hábiles (Form. DPN-02).</small>
        </div>
        @if (auth.canEdit()) {
          <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="mostrarCrear.set(true)">
            <i class="bi bi-plus-circle me-1"></i> + Nueva Solicitud de Vacación (Form. DPN-02)
          </button>
        }
      </div>

      <!-- Separar por Personal -->
      <div class="d-flex align-items-center flex-wrap gap-2 mb-3 small">
        <span class="text-muted fw-semibold"><i class="bi bi-people me-1"></i> Separar por Personal:</span>
        <button class="btn btn-sm rounded-pill px-3" [ngClass]="filtroTipo() === '' ? 'btn-dark' : 'btn-outline-secondary'" (click)="filtroTipo.set('')">
          Todos <span class="badge bg-white text-dark ms-1">{{ solicitudesSeccion().length }}</span>
        </button>
        <button class="btn btn-sm rounded-pill px-3" [ngClass]="filtroTipo() === 'Administrativo' ? 'btn-primary' : 'btn-outline-primary'" (click)="filtroTipo.set('Administrativo')">
          Administrativos <span class="badge bg-primary text-white ms-1">{{ countTipo('Administrativo') }}</span>
        </button>
        <button class="btn btn-sm rounded-pill px-3" [ngClass]="filtroTipo() === 'Salud' ? 'btn-success' : 'btn-outline-success'" (click)="filtroTipo.set('Salud')">
          Personal de Salud <span class="badge bg-success text-white ms-1">{{ countTipo('Salud') }}</span>
        </button>
        <button class="btn btn-sm rounded-pill px-3" [ngClass]="filtroTipo() === 'Manual' ? 'btn-warning text-dark' : 'btn-outline-warning text-dark'" (click)="filtroTipo.set('Manual')">
          Manuales <span class="badge bg-warning text-dark ms-1">{{ countTipo('Manual') }}</span>
        </button>
      </div>

      <!-- Tarjeta 1: Pendientes de Entrega Física (> 5 días) -->
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-header bg-transparent fw-bold small py-2 px-3 d-flex align-items-center gap-2">
          <i class="bi bi-hourglass-split text-warning"></i>
          Solicitudes de Vacación Anual Pendientes de Entrega Física (> 5 días)
          <span class="badge bg-danger rounded-pill">{{ pendientesLista().length }}</span>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>Funcionario</th>
                <th>Tipo de Personal</th>
                <th>Fechas (Desde / Hasta)</th>
                <th>Días Solicitados (> 5 días)</th>
                <th>Doc. Digital</th>
                <th class="text-end">Acciones</th>
              </tr>
            </thead>
            <tbody>
              @for (v of pendientesLista(); track v.id) {
                <tr>
                  <td>
                    <div class="fw-bold text-uppercase">{{ v.empleado?.apellido }} {{ v.empleado?.nombre }}</div>
                    <div class="text-muted" style="font-size: 0.7rem;">CI: {{ v.empleado?.ci }}</div>
                  </td>
                  <td><span class="badge bg-primary">{{ v.empleado?.tipoPersonal || 'Administrativo' }}</span></td>
                  <td class="text-nowrap">Desde <strong>{{ v.fechaInicio | date:'dd/MM/yyyy':'UTC' }}</strong> Hasta <strong>{{ v.fechaFin | date:'dd/MM/yyyy':'UTC' }}</strong></td>
                  <td><span class="badge bg-primary px-2 py-1">Pide: {{ v.diasSolicitados }} día(s)</span></td>
                  <td>
                    @if (v.rutaArchivo) {
                      <a class="btn btn-sm btn-outline-primary py-0 px-2 me-1" [href]="'/personal-api/documentos/' + v.rutaArchivo" target="_blank">
                        <i class="bi bi-file-earmark-pdf me-1"></i> Archivo
                      </a>
                    }
                    <button class="btn btn-sm btn-outline-secondary py-0 px-2" (click)="boleta.set(v)">
                      <i class="bi bi-printer me-1"></i> Boleta
                    </button>
                  </td>
                  <td class="text-end text-nowrap">
                    @if (v.estado === 'visto_digital') {
                      <span class="badge bg-info text-dark me-1"><i class="bi bi-eye-fill me-1"></i> Visto Digital</span>
                    }
                    <button class="btn btn-sm btn-outline-primary py-0 px-2 me-1" (click)="boleta.set(v)"><i class="bi bi-eye me-1"></i> Visualizar</button>
                    @if (auth.canEdit()) {
                      @if (v.estado === 'pendiente') {
                        <button class="btn btn-sm btn-outline-info py-0 px-2 me-1" (click)="cambiarEstado(v.id, 'visto_digital')">
                          <i class="bi bi-eye me-1"></i> Visto Digital
                        </button>
                      }
                      <button class="btn btn-sm btn-success py-0 px-2 me-1 fw-semibold" (click)="cambiarEstado(v.id, 'aprobada')">
                        <i class="bi bi-check2-circle me-1"></i> Recepcionar y Aprobar
                      </button>
                      <button class="btn btn-sm btn-outline-danger py-0 px-2" (click)="cambiarEstado(v.id, 'rechazada')">
                        <i class="bi bi-x-circle me-1"></i> Rechazar
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="text-center text-muted py-4">Sin solicitudes pendientes de entrega física.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Tarjeta 2: Historial de Vacaciones Anuales -->
      <div class="card border-0 shadow-sm">
        <div class="card-header bg-transparent d-flex justify-content-between align-items-center py-2 px-3">
          <span class="fw-bold small"><i class="bi bi-calendar2-check me-1 text-primary"></i> Historial de Vacaciones Anuales (> 5 días)</span>
          <select class="form-select form-select-sm" style="width: 140px;" [(ngModel)]="filtroGestion">
            <option value="">Gestión: Todas</option>
            <option value="2026">2026</option>
            <option value="2025">2025</option>
          </select>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <tbody>
              @for (v of historialSeccion(); track v.id) {
                <tr>
                  <td class="fw-bold text-uppercase">{{ v.empleado?.apellido }} {{ v.empleado?.nombre }}</td>
                  <td class="text-nowrap">{{ v.fechaInicio | date:'dd/MM/yyyy':'UTC' }} → {{ v.fechaFin | date:'dd/MM/yyyy':'UTC' }}</td>
                  <td><span class="badge bg-primary">{{ v.diasSolicitados }} día(s)</span></td>
                  <td><span class="badge text-capitalize" [class.bg-success]="v.estado === 'aprobada'" [class.bg-danger]="v.estado === 'rechazada'">{{ v.estado }}</span></td>
                  <td class="text-end"><button class="btn btn-sm btn-outline-primary py-0 px-2" (click)="boleta.set(v)"><i class="bi bi-printer me-1"></i> Boleta</button></td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="text-center text-muted py-4">Sin registros históricos de vacaciones anuales.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    <!-- MODAL NUEVA SOLICITUD -->
    @if (mostrarCrear()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="mostrarCrear.set(false)">
        <div class="modal-dialog modal-lg modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header" style="background: #0d2847; color: #fff;">
              <h6 class="modal-title fw-bold mb-0"><i class="bi bi-calendar-plus me-2"></i> Nueva Solicitud ({{ seccion() === 'licencias' ? 'Form. AF-04' : 'Form. DPN-02' }})</h6>
              <button type="button" class="btn-close btn-close-white" (click)="mostrarCrear.set(false)"></button>
            </div>
            <div class="modal-body">
              <div class="row g-3">
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Personal *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.idEmpleado">
                    <option [ngValue]="null">— Seleccione —</option>
                    @for (e of empleados(); track e.id) {
                      <option [ngValue]="e.id">{{ e.apellido }} {{ e.nombre }} ({{ e.ci }})</option>
                    }
                  </select>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Tipo de Solicitud</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.idTipoPermiso">
                    <option [ngValue]="null">{{ seccion() === 'licencias' ? 'Papeleta de Licencia (Form. AF-04)' : 'Vacación Anual (Form. DPN-02)' }}</option>
                    @for (tp of tiposPermiso(); track tp.id) {
                      <option [ngValue]="tp.id">{{ tp.nombre }}</option>
                    }
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-semibold">Desde *</label>
                  <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaInicio" (ngModelChange)="calcDias()" />
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-semibold">Hasta *</label>
                  <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaFin" (ngModelChange)="calcDias()" />
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-semibold">Días hábiles *</label>
                  <input type="number" step="0.5" class="form-control form-control-sm" [(ngModel)]="form.diasSolicitados" />
                </div>
                @if (+form.diasSolicitados === 0.5) {
                  <div class="col-12">
                    <label class="form-label small fw-semibold mb-1">Turno de Medio Día *</label>
                    <div class="btn-group btn-group-sm w-100">
                      <button type="button" class="btn fw-semibold" [ngClass]="form.turnoMedioDia === 'Mañana' ? 'btn-primary' : 'btn-outline-primary'" (click)="form.turnoMedioDia = 'Mañana'">
                        <i class="bi bi-sunrise me-1"></i> Mañana
                      </button>
                      <button type="button" class="btn fw-semibold" [ngClass]="form.turnoMedioDia === 'Tarde' ? 'btn-primary' : 'btn-outline-primary'" (click)="form.turnoMedioDia = 'Tarde'">
                        <i class="bi bi-sunset me-1"></i> Tarde
                      </button>
                    </div>
                  </div>
                }
                <div class="col-12">
                  <label class="form-label small fw-semibold">Motivo / Observación</label>
                  <textarea rows="2" class="form-control form-control-sm" [(ngModel)]="form.motivo"></textarea>
                </div>
              </div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-secondary btn-sm" (click)="mostrarCrear.set(false)">Cancelar</button>
              <button class="btn btn-primary btn-sm fw-semibold px-4" (click)="crear()">Registrar Solicitud</button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- MODAL BOLETA IMPRIMIBLE AF-04 / DPN-02 -->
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
                  <img src="csclogo.jpeg" alt="CSC" style="height: 56px; border-radius: 6px;" />
                  <div>
                    <div class="fw-bold" style="color: #0f2557;">CAJA DE SALUD DE CAMINOS Y R.A.</div>
                    <div class="small text-muted">Unidad de Recursos Humanos — Control de Personal</div>
                  </div>
                </div>
                <div class="text-end">
                  <div class="badge bg-primary fs-6">{{ +b.diasSolicitados <= 5 ? 'FORM. AF-04' : 'FORM. DPN-02' }}</div>
                  <div class="small text-muted mt-1">N.° Solicitud: #{{ b.id }}</div>
                </div>
              </div>

              <h6 class="text-center fw-bold text-uppercase mb-3">BOLETA DE SOLICITUD Y AUTORIZACIÓN DE VACACIÓN / LICENCIA</h6>

              <table class="table table-bordered table-sm small mb-4">
                <tbody>
                  <tr><th style="width: 30%; background: #f8fafc;">Funcionario</th><td class="fw-bold text-uppercase">{{ b.empleado?.apellido }} {{ b.empleado?.nombre }}</td></tr>
                  <tr><th style="background: #f8fafc;">Cédula de Identidad (CI)</th><td>{{ b.empleado?.ci || '—' }}</td></tr>
                  <tr><th style="background: #f8fafc;">Cargo</th><td>{{ b.empleado?.cargo || '—' }}</td></tr>
                  <tr><th style="background: #f8fafc;">Fecha Inicio / Fin</th><td><strong>{{ b.fechaInicio | date:'dd/MM/yyyy':'UTC' }}</strong> al <strong>{{ b.fechaFin | date:'dd/MM/yyyy':'UTC' }}</strong> ({{ b.diasSolicitados }} días hábiles)</td></tr>
                  <tr><th style="background: #f8fafc;">Estado</th><td class="text-uppercase fw-bold">{{ b.estado }}</td></tr>
                  <tr><th style="background: #f8fafc;">Motivo / Observaciones</th><td>{{ b.motivo || 'Sin observaciones' }}</td></tr>
                </tbody>
              </table>

              <div class="row text-center mt-5 pt-3 small">
                <div class="col-4"><div class="border-top pt-2 mx-2">Firma del Funcionario</div></div>
                <div class="col-4"><div class="border-top pt-2 mx-2">Inmediato Superior</div></div>
                <div class="col-4"><div class="border-top pt-2 mx-2">Vo.Bo. Recursos Humanos</div></div>
              </div>
            </div>
            <div class="modal-footer border-0 no-print">
              @if (b.rutaArchivo) {
                <a class="btn btn-outline-primary btn-sm fw-semibold me-auto" [href]="'/personal-api/documentos/' + b.rutaArchivo" target="_blank">
                  <i class="bi bi-file-earmark-pdf-fill text-danger me-1"></i> Ver Documento Subido por Funcionario
                </a>
              }
              <button class="btn btn-secondary btn-sm" (click)="boleta.set(null)">Cerrar</button>
              <button class="btn btn-primary btn-sm fw-semibold" (click)="imprimirBoleta()">
                <i class="bi bi-printer-fill me-1"></i> Imprimir / Guardar PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .hub-card { border-radius: 16px; cursor: pointer; transition: transform 0.2s ease; }
    .hub-card:hover { transform: translateY(-4px); }
    .hub-icon-wrap { width: 76px; height: 76px; margin: 0 auto; border-radius: 50%; display: flex; align-items: center; justify-content: center; }
    .vac-kpi-icon { width: 40px; height: 40px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.1rem; flex-shrink: 0; }
  `],
})
export class VacacionesComponent implements OnInit {
  seccion = signal<SeccionVac>('portada');
  solicitudes = signal<any[]>([]);
  saldosAnulados = signal<any[]>([]);
  tiposPermiso = signal<any[]>([]);
  empleados = signal<any[]>([]);

  filtroTipo = signal('');
  filtroGestion = '';
  mostrarCrear = signal(false);
  boleta = signal<any>(null);
  form: any = { idEmpleado: null, idTipoPermiso: null, fechaInicio: '', fechaFin: '', diasSolicitados: 1, turnoMedioDia: 'Mañana', motivo: '' };

  esLicenciaCorta(v: any): boolean {
    return Number(v.diasSolicitados || 0) <= 5 && v.tipoSolicitud !== 'vacacion_anual';
  }

  pendientesLicencias = computed(() => this.solicitudes().filter((v) => this.esLicenciaCorta(v) && (v.estado === 'pendiente' || v.estado === 'visto_digital')).length);
  pendientesAnuales = computed(() => this.solicitudes().filter((v) => !this.esLicenciaCorta(v) && (v.estado === 'pendiente' || v.estado === 'visto_digital')).length);

  solicitudesSeccion = computed(() => {
    const s = this.seccion();
    if (s === 'licencias') return this.solicitudes().filter((v) => this.esLicenciaCorta(v));
    if (s === 'vacaciones') return this.solicitudes().filter((v) => !this.esLicenciaCorta(v));
    return this.solicitudes();
  });

  filtradasPorTipo = computed(() => {
    const t = this.filtroTipo();
    return this.solicitudesSeccion().filter((v) => !t || (v.empleado?.tipoPersonal || 'Administrativo') === t);
  });

  pendientesLista = computed(() => this.filtradasPorTipo().filter((v) => v.estado === 'pendiente' || v.estado === 'visto_digital'));
  historialSeccion = computed(() =>
    this.filtradasPorTipo().filter((v) => {
      if (v.estado === 'pendiente' || v.estado === 'visto_digital') return false;
      if (this.filtroGestion && !String(v.fechaInicio || '').startsWith(this.filtroGestion)) return false;
      return true;
    })
  );

  pendientesCount = computed(() => this.pendientesLista().length);
  aprobadasCount = computed(() => this.filtradasPorTipo().filter((v) => v.estado === 'aprobada').length);

  constructor(private http: HttpClient, public auth: AuthService) {}

  ngOnInit(): void {
    this.cargar();
    this.http.get<any[]>(`${API_URL}/empleados`).subscribe((res) => this.empleados.set(res));
  }

  abrirSeccion(s: SeccionVac): void {
    this.filtroTipo.set('');
    this.filtroGestion = '';
    this.seccion.set(s);
  }

  countTipo(tipo: string): number {
    return this.solicitudesSeccion().filter((v) => (v.empleado?.tipoPersonal || 'Administrativo') === tipo).length;
  }

  cargar(): void {
    this.http.get<any>(`${API_URL}/vacaciones`).subscribe((res) => {
      this.solicitudes.set(res.solicitudes || []);
      this.tiposPermiso.set(res.tiposPermiso || []);
      this.saldosAnulados.set(res.saldosAnulados || []);
    });
  }

  calcDias(): void {
    if (!this.form.fechaInicio || !this.form.fechaFin) return;
    const d1 = new Date(this.form.fechaInicio);
    const d2 = new Date(this.form.fechaFin);
    const diff = Math.floor((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    if (diff > 0) this.form.diasSolicitados = diff;
  }

  crear(): void {
    if (!this.form.idEmpleado || !this.form.fechaInicio || !this.form.fechaFin) return;
    const payload = { ...this.form, tipoSolicitud: this.seccion() === 'licencias' ? 'permiso' : 'vacacion' };
    this.http.post(`${API_URL}/vacaciones`, payload).subscribe(() => {
      this.mostrarCrear.set(false);
      this.form = { idEmpleado: null, idTipoPermiso: null, fechaInicio: '', fechaFin: '', diasSolicitados: 1, motivo: '' };
      this.cargar();
    });
  }

  cambiarEstado(id: number, estado: string): void {
    this.http.patch(`${API_URL}/vacaciones/${id}/estado`, { estado }).subscribe(() => this.cargar());
  }

  imprimirBoleta(): void {
    window.print();
  }
}
