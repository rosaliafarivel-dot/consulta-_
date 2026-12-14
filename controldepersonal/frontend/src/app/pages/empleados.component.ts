import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { API_URL, AuthService } from '../core/auth.service';
import { generarPasswordSegura, validarPasswordSegura } from '../core/password.util';
import { PersonalTabsComponent } from '../layout/personal-tabs.component';

@Component({
  selector: 'app-empleados',
  standalone: true,
  imports: [CommonModule, FormsModule, PersonalTabsComponent],
  template: `
    <app-personal-tabs></app-personal-tabs>

    <!-- Cabecera Nómina de Personal -->
    <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
      <div>
        <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">Nómina de Personal</h4>
        <small class="text-muted">Control por Modalidad (Ítem, Contrato, Pasantes)</small>
      </div>
      <div class="d-flex align-items-center flex-wrap gap-2">
        <button class="btn btn-sm btn-outline-info fw-semibold px-3" (click)="abrirTrasladados()">
          <i class="bi bi-geo-alt-fill me-1"></i> Trasladados
        </button>
        <button class="btn btn-sm btn-outline-warning text-dark fw-semibold px-3" (click)="abrirCambiosModalidad()">
          <i class="bi bi-arrow-repeat me-1"></i> Cambios de Modalidad
        </button>
        <button class="btn btn-sm btn-outline-danger fw-semibold px-3" (click)="abrirDesactivados()">
          <i class="bi bi-person-x-fill me-1"></i> Personal Desactivado
        </button>
        @if (auth.canEdit()) {
          <button class="btn btn-sm btn-success fw-semibold px-3" (click)="abrirExcel()">
            <i class="bi bi-file-earmark-excel-fill me-1"></i> Subir Excel
          </button>
          <button class="btn btn-sm btn-primary fw-semibold px-3" (click)="abrirNuevo()">
            <i class="bi bi-plus-lg me-1"></i> Nuevo Personal
          </button>
        }
      </div>
    </div>

    <!-- Alerta de credenciales creadas con botón WhatsApp -->
    @if (credencialesCreadas(); as cred) {
      <div class="alert alert-success d-flex justify-content-between align-items-center flex-wrap gap-2 shadow-sm">
        <div>
          <i class="bi bi-check-circle-fill me-2"></i>
          <strong>Personal y cuenta creados:</strong> {{ cred.nombreCompleto }} ·
          Usuario: <code>{{ cred.nombreUsuario }}</code> ·
          Clave temporal: <code>{{ cred.passwordPlano }}</code>
        </div>
        <div class="d-flex gap-2">
          <a class="btn btn-sm btn-success" [href]="whatsappUrl(cred)" target="_blank" rel="noopener">
            <i class="bi bi-whatsapp me-1"></i> Enviar por WhatsApp
          </a>
          <button class="btn btn-sm btn-outline-secondary" (click)="credencialesCreadas.set(null)">Cerrar</button>
        </div>
      </div>
    }

    <!-- Barra de búsqueda -->
    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body py-2 px-3">
        <div class="row g-2 align-items-center">
          <div class="col-md-9">
            <input
              type="text"
              class="form-control form-control-sm"
              [(ngModel)]="busqueda"
              (keyup.enter)="cargar()"
              placeholder="Buscar por nombre, apellido, CI, cargo o modalidad..."
            />
          </div>
          <div class="col-md-3">
            <button class="btn btn-sm btn-outline-primary w-100 fw-semibold" (click)="cargar()">
              <i class="bi bi-search me-1"></i> Buscar
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Tabla Nómina de Personal -->
    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 nomina-table">
          <thead>
            <tr>
              <th>Nombre completo</th>
              <th>CI</th>
              <th>Cargo</th>
              <th>Monto</th>
              <th>Modalidad</th>
              <th>Vacaciones</th>
              <th>Estado</th>
              <th class="text-end">Acciones</th>
            </tr>
          </thead>
          <tbody>
            @for (e of empleados(); track e.id) {
              <tr>
                <td>
                  <div class="fw-bold text-uppercase">{{ e.apellido }} {{ e.nombre }}</div>
                  @if (e.reglamentoInfo?.enPeriodoPrueba) {
                    <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle" style="font-size: 0.68rem;">
                      <i class="bi bi-hourglass-split me-1"></i> 1 año de prueba
                      <span class="fw-normal opacity-75 ms-1" style="font-size: 0.62rem;">(quedan {{ e.reglamentoInfo.diasRestantesPrueba }}d)</span>
                    </span>
                  }
                </td>
                <td>{{ e.ci }}</td>
                <td>
                  <span class="badge cargo-pill">{{ e.cargo || 'SIN CARGO' }}</span>
                </td>
                <td class="fw-bold text-success">Bs. {{ formatMonto(e.monto) }}</td>
                <td>
                  <span class="badge" [ngClass]="modalidadBadgeClass(e.tipoContrato?.nombre)">
                    {{ formatModalidad(e.tipoContrato?.nombre) }}
                  </span>
                </td>
                <td>
                  @if (e.vacacionResumen?.esItem) {
                    <div class="vac-pill">
                      <i class="bi bi-calendar2-week me-1"></i>
                      <strong>{{ e.vacacionResumen.disponibles }} / {{ e.vacacionResumen.topeMax || e.vacacionResumen.diasPorAnio }} días</strong>
                      ({{ e.vacacionResumen.gestionesVigentes }}/2 años)
                    </div>
                    <div class="vac-sub">
                      Antigüedad: {{ e.vacacionResumen.antiguedadAnios }} año(s) · {{ e.vacacionResumen.diasPorAnio }}d/año
                    </div>
                  } @else {
                    <span class="text-muted small">No aplica ({{ formatModalidad(e.tipoContrato?.nombre) }})</span>
                  }
                </td>
                <td>
                  <span class="badge" [class.bg-success]="e.activo" [class.bg-secondary]="!e.activo">
                    {{ e.activo ? 'Activo' : 'Inactivo' }}
                  </span>
                </td>
                <td class="text-end text-nowrap">
                  <button class="btn btn-sm btn-outline-secondary me-1" title="Ver Ficha" (click)="abrirFicha(e.id)">
                    <i class="bi bi-eye"></i>
                  </button>
                  @if (auth.canEdit()) {
                    <button class="btn btn-sm btn-outline-primary me-1" title="Editar" (click)="editar(e)">
                      <i class="bi bi-pencil"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" title="Desactivar" (click)="desactivar(e)">
                      <i class="bi bi-power"></i>
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="8" class="text-center text-muted py-4">
                  No hay personal activo registrado en esta regional.
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- ==================== MODAL 1: TRASLADADOS ==================== -->
    @if (modalTrasladados()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="modalTrasladados.set(false)">
        <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg overflow-hidden">
            <div class="modal-header modal-header-navy text-white">
              <h6 class="modal-title fw-bold mb-0">
                <i class="bi bi-geo-alt-fill text-info me-2"></i> Personal Trasladado a Otra Regional
              </h6>
              <button type="button" class="btn-close btn-close-white" (click)="modalTrasladados.set(false)"></button>
            </div>
            <div class="modal-body">
              <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <div class="input-group input-group-sm" style="max-width: 340px;">
                  <span class="input-group-text bg-transparent"><i class="bi bi-search"></i></span>
                  <input type="text" class="form-control" [(ngModel)]="qTrasladados" (ngModelChange)="cargarTrasladados()" placeholder="Buscar por nombre, CI o regional..." />
                </div>
                <span class="badge bg-info-subtle text-info-emphasis px-3 py-2">{{ trasladados().length }} traslado(s)</span>
              </div>
              <div class="table-responsive">
                <table class="table table-hover align-middle table-sm mb-0">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Personal / C.I.</th>
                      <th>Regional (Origen → Destino)</th>
                      <th>N° Memorándum</th>
                      <th>Cargo</th>
                      <th>Motivo</th>
                      <th>Registrado por</th>
                      <th class="text-end">Ficha</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (t of trasladados(); track t.id) {
                      <tr>
                        <td class="small text-nowrap">
                          <div class="fw-semibold">{{ t.fechaEfectiva | date:'dd/MM/yyyy' }}</div>
                          <div class="text-muted">{{ t.creadoEn | date:'HH:mm' }}</div>
                        </td>
                        <td>
                          <div class="fw-bold text-uppercase">{{ t.empleado?.apellido }} {{ t.empleado?.nombre }}</div>
                          <div class="small text-muted">CI: {{ t.empleado?.ci }}</div>
                        </td>
                        <td class="text-nowrap">
                          <span class="badge bg-light text-dark border">{{ t.regionalOrigenNombre }}</span>
                          <i class="bi bi-arrow-right mx-1 text-muted"></i>
                          <span class="badge bg-info-subtle text-info-emphasis">{{ t.regionalDestinoNombre }}</span>
                        </td>
                        <td>{{ t.nroMemorandum || '—' }}</td>
                        <td class="fw-semibold small">{{ t.nuevoCargo || t.empleado?.cargo || '—' }}</td>
                        <td class="small">{{ t.motivo || 'Traslado de regional' }}</td>
                        <td class="small text-muted">{{ t.registradoPor }}</td>
                        <td class="text-end">
                          <button class="btn btn-sm btn-outline-primary" (click)="abrirFicha(t.idEmpleado)">
                            <i class="bi bi-eye me-1"></i> Ver Ficha
                          </button>
                        </td>
                      </tr>
                    } @empty {
                      <tr><td colspan="8" class="text-center text-muted py-4">No existen traslados registrados.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer border-0 pt-0">
              <button class="btn btn-secondary btn-sm px-3" (click)="modalTrasladados.set(false)">Cerrar</button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- ==================== MODAL 2: CAMBIOS DE MODALIDAD ==================== -->
    @if (modalModalidad()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="modalModalidad.set(false)">
        <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg overflow-hidden">
            <div class="modal-header modal-header-navy text-white">
              <h6 class="modal-title fw-bold mb-0">
                <i class="bi bi-arrow-repeat text-warning me-2"></i> Personal con Cambio de Modalidad (Historial)
              </h6>
              <button type="button" class="btn-close btn-close-white" (click)="modalModalidad.set(false)"></button>
            </div>
            <div class="modal-body">
              <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <div class="input-group input-group-sm" style="max-width: 340px;">
                  <span class="input-group-text bg-transparent"><i class="bi bi-search"></i></span>
                  <input type="text" class="form-control" [(ngModel)]="qModalidad" (ngModelChange)="cargarCambiosModalidad()" placeholder="Buscar por nombre, CI o modalidad..." />
                </div>
                <span class="badge bg-warning-subtle text-warning-emphasis px-3 py-2">{{ cambiosModalidad().length }} registro(s)</span>
              </div>
              <div class="table-responsive">
                <table class="table table-hover align-middle table-sm mb-0">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Personal / C.I.</th>
                      <th>Cambio de Modalidad</th>
                      <th>N° Contrato / Cargo / Monto</th>
                      <th>Motivo</th>
                      <th>Registrado por</th>
                      <th class="text-end">Ficha</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (h of cambiosModalidad(); track h.id) {
                      <tr>
                        <td class="small text-nowrap">
                          <div class="fw-semibold">{{ h.creadoEn | date:'dd/MM/yyyy HH:mm' }}</div>
                          @if (h.empleado?.fechaIngreso) {
                            <div class="text-muted">Inicio: {{ h.empleado.fechaIngreso | date:'dd/MM/yyyy' }}</div>
                          }
                        </td>
                        <td>
                          <div class="fw-bold text-uppercase">{{ h.empleado?.apellido }} {{ h.empleado?.nombre }}</div>
                          <div class="small text-muted">CI: {{ h.empleado?.ci }}</div>
                        </td>
                        <td class="text-nowrap">
                          <span class="badge bg-light text-dark border">{{ h.modalidadAnterior || 'N/A' }}</span>
                          <i class="bi bi-arrow-right mx-1 text-muted"></i>
                          <span class="badge bg-primary-subtle text-primary">{{ h.modalidadNueva }}</span>
                        </td>
                        <td class="small">
                          @if (h.empleado?.contratos?.[0]?.nContrato) {
                            <div class="text-danger fw-semibold">{{ h.empleado.contratos[0].nContrato }}</div>
                          }
                          <div class="fw-bold">{{ h.empleado?.cargo || '—' }}</div>
                          <div class="text-success fw-semibold">Bs. {{ formatMonto(h.empleado?.monto) }}</div>
                        </td>
                        <td class="small">{{ h.motivo || 'Cambio de modalidad' }}</td>
                        <td class="small text-muted">{{ h.registradoPor }}</td>
                        <td class="text-end">
                          <button class="btn btn-sm btn-outline-primary" (click)="abrirFicha(h.idEmpleado)">
                            <i class="bi bi-eye me-1"></i> Ver Ficha
                          </button>
                        </td>
                      </tr>
                    } @empty {
                      <tr><td colspan="7" class="text-center text-muted py-4">Sin cambios de modalidad registrados.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer border-0 pt-0">
              <button class="btn btn-secondary btn-sm px-3" (click)="modalModalidad.set(false)">Cerrar</button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- ==================== MODAL 3: PERSONAL DESACTIVADO ==================== -->
    @if (modalDesactivados()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="modalDesactivados.set(false)">
        <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg overflow-hidden">
            <div class="modal-header bg-danger-subtle border-0">
              <div class="d-flex align-items-center gap-3">
                <div class="rounded-circle bg-white text-danger d-flex align-items-center justify-content-center shadow-sm" style="width:40px;height:40px;">
                  <i class="bi bi-person-x-fill fs-5"></i>
                </div>
                <div>
                  <h6 class="modal-title fw-bold mb-0">Personal Desactivado — Reincorporación Laboral</h6>
                  <small class="text-muted">Personal que culminó contrato o fue desactivado. Si vuelve a trabajar, puedes reincorporarlo de inmediato.</small>
                </div>
                <span class="badge bg-danger rounded-pill px-3 py-2 ms-2">{{ desactivados().length }} inactivo(s)</span>
              </div>
              <button type="button" class="btn-close" (click)="modalDesactivados.set(false)"></button>
            </div>
            <div class="modal-body">
              <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <div class="input-group input-group-sm" style="max-width: 380px;">
                  <span class="input-group-text bg-transparent"><i class="bi bi-search"></i></span>
                  <input type="text" class="form-control" [(ngModel)]="qDesactivados" (ngModelChange)="cargarDesactivados()" placeholder="Buscar personal desactivado por nombre, CI o cargo..." />
                </div>
                <small class="text-muted">Mostrando <strong>{{ desactivados().length }}</strong> registro(s)</small>
              </div>
              <div class="table-responsive border rounded">
                <table class="table table-hover align-middle table-sm mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>Nombre Completo</th>
                      <th>C.I.</th>
                      <th>Último Cargo</th>
                      <th>Modalidad</th>
                      <th>Tiempo Trabajado</th>
                      <th>File / Documentación</th>
                      <th class="text-end">Acciones de Reincorporación</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (d of desactivados(); track d.id) {
                      <tr>
                        <td class="fw-bold text-uppercase">{{ d.apellido }} {{ d.nombre }}</td>
                        <td>{{ d.ci }}</td>
                        <td>{{ d.cargo || '—' }}</td>
                        <td><span class="badge bg-secondary-subtle text-dark">{{ formatModalidad(d.tipoContrato?.nombre) }}</span></td>
                        <td class="small">{{ d.vacacionResumen?.tiempoTrabajado || '—' }}</td>
                        <td class="small">
                          @if (d.fileResumen) {
                            <span class="badge bg-info-subtle text-info-emphasis">{{ d.fileResumen.aprobados }}/{{ d.fileResumen.totalDocs }} docs</span>
                          } @else {
                            <span class="text-muted">Sin file</span>
                          }
                        </td>
                        <td class="text-end text-nowrap">
                          <button class="btn btn-sm btn-outline-secondary me-1" (click)="abrirFicha(d.id)">
                            <i class="bi bi-eye"></i>
                          </button>
                          @if (d.noRecontratable) {
                            <span class="badge bg-danger px-2 py-2" title="Art. 51: Destituido por falta disciplinaria">
                              <i class="bi bi-ban me-1"></i> No recontratable (Art. 51)
                            </span>
                          } @else if (auth.canEdit()) {
                            <button class="btn btn-sm btn-success fw-semibold" (click)="reincorporar(d)">
                              <i class="bi bi-person-check-fill me-1"></i> Reincorporar
                            </button>
                          }
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="7" class="text-center py-5">
                          <div class="text-success fs-1 mb-2"><i class="bi bi-check-circle-fill"></i></div>
                          <div class="text-muted">No hay personal desactivado actualmente. Todo el personal se encuentra activo.</div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer justify-content-between border-0 pt-0">
              <small class="text-muted">
                <i class="bi bi-info-circle me-1"></i>
                Al reincorporar o renovar al personal, su estado cambia automáticamente a <strong>Activo</strong> y no se borra su File Personal ni su historial.
              </small>
              <button class="btn btn-secondary btn-sm px-3" (click)="modalDesactivados.set(false)">Cerrar</button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- ==================== MODAL 4: SUBIR EXCEL ==================== -->
    @if (modalExcel()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="modalExcel.set(false)">
        <div class="modal-dialog modal-lg modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg overflow-hidden">
            <div class="modal-header bg-success text-white">
              <h6 class="modal-title fw-bold mb-0">
                <i class="bi bi-file-earmark-excel-fill me-2"></i> Importación Masiva de Personal (Excel / CSV)
              </h6>
              <button type="button" class="btn-close btn-close-white" (click)="modalExcel.set(false)"></button>
            </div>
            <div class="modal-body">
              <p class="small text-muted mb-3">
                Descarga la plantilla oficial, completa los datos del personal y sube el archivo <code>.xlsx</code> o <code>.csv</code>.
                Cada registro creará automáticamente el empleado, su contrato inicial y su expediente.
              </p>
              <div class="d-flex gap-2 mb-3">
                <button class="btn btn-sm btn-outline-success fw-semibold" (click)="descargarPlantilla()">
                  <i class="bi bi-download me-1"></i> Descargar Plantilla Excel (.xlsx)
                </button>
              </div>
              <div class="mb-3">
                <label class="form-label small fw-semibold">Seleccionar archivo (.xlsx, .xls, .csv)</label>
                <input type="file" class="form-control" accept=".xlsx,.xls,.csv" (change)="onExcelSelected($event)" />
              </div>
              @if (excelResult(); as res) {
                <div class="alert alert-info small mb-0">
                  <strong>Resultado:</strong> {{ res.creados }} creado(s), {{ res.omitidos }} omitido(s).
                  @if (res.errores?.length) {
                    <ul class="mb-0 mt-1 ps-3">
                      @for (err of res.errores; track err) {
                        <li>{{ err }}</li>
                      }
                    </ul>
                  }
                </div>
              }
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-secondary btn-sm" (click)="modalExcel.set(false)">Cerrar</button>
              <button class="btn btn-success btn-sm fw-semibold" [disabled]="!excelFile || subiendoExcel()" (click)="subirExcel()">
                <i class="bi bi-upload me-1"></i> {{ subiendoExcel() ? 'Importando...' : 'Importar Personal' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- ==================== MODAL 5: NUEVO / EDITAR PERSONAL ==================== -->
    @if (modalForm()) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="modalForm.set(false)">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header">
              <h5 class="modal-title fw-bold">{{ form.id ? 'Editar Personal' : 'Nuevo Personal' }}</h5>
              <button type="button" class="btn-close" (click)="modalForm.set(false)"></button>
            </div>
            <div class="modal-body">
              @if (errorForm()) {
                <div class="alert alert-danger py-2 small">{{ errorForm() }}</div>
              }

              <!-- Sección 1: Datos del Personal -->
              <div class="form-section-title mb-2">
                <i class="bi bi-person-lines-fill me-1"></i> Datos del Personal
              </div>
              <div class="row g-2 mb-3">
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Nombre *</label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.nombre" placeholder="Ej: ROSALIA FARIVEL" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Apellido *</label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.apellido" placeholder="Ej: HUAYHUA MAMANI" />
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-semibold">Cédula de Identidad (CI) *</label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.ci" placeholder="EJ: 8493021" />
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-semibold">Fecha de nacimiento</label>
                  <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaNacimiento" />
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-semibold">Sexo / Género *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.sexo">
                    <option value="">Seleccione...</option>
                    <option value="Masculino">Masculino</option>
                    <option value="Femenino">Femenino</option>
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-semibold"><i class="bi bi-briefcase me-1"></i> Cargo *</label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.cargo" placeholder="EJ: TÉCNICO SUPERIOR, CHOFER..." />
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-semibold"><i class="bi bi-diagram-3 me-1"></i> Categoría / Tipo *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.tipoPersonal">
                    <option value="Administrativo">Administrativo</option>
                    <option value="Salud">Salud</option>
                    <option value="Manual">Manual</option>
                  </select>
                </div>
                <div class="col-md-4">
                  <label class="form-label small fw-semibold"><i class="bi bi-cash-stack me-1 text-success"></i> Monto (Salario / Honorario) *</label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text text-success fw-bold">Bs.</span>
                    <input type="number" step="0.01" class="form-control" [(ngModel)]="form.monto" placeholder="Ej. 4500.00" />
                  </div>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Teléfono</label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.telefono" placeholder="Ej: 71234567" />
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Regional / Sede *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.idRegional" [disabled]="!auth.isGestor()">
                    @for (r of regionales(); track r.id) {
                      <option [ngValue]="r.id">{{ r.nombre }}</option>
                    }
                  </select>
                  <div class="form-text" style="font-size: 0.72rem;">
                    {{ auth.isGestor() ? 'Como Gestor puede asignar cualquier regional.' : 'Solo puede registrar personal en su propia regional.' }}
                  </div>
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold">Dirección</label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.direccion" placeholder="Dirección de domicilio..." />
                </div>
              </div>

              <!-- Sección 2: Vinculación Laboral y Contrato Inicial -->
              <div class="form-section-title mb-2">
                <i class="bi bi-briefcase-fill me-1"></i> Vinculación Laboral y Contrato Inicial
              </div>
              <div class="row g-2 mb-3">
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Modalidad / Tipo de Contrato *</label>
                  <select class="form-select form-select-sm" [(ngModel)]="form.idTipoContrato" (ngModelChange)="recalcularEscala()">
                    @for (tc of tiposContrato(); track tc.id) {
                      <option [ngValue]="tc.id">{{ tc.nombre }}</option>
                    }
                  </select>
                  <div class="form-text" style="font-size: 0.72rem;">Determina la modalidad en Files y en el módulo de Contratos.</div>
                </div>
                <div class="col-md-6">
                  <label class="form-label small fw-semibold">Número de contrato *</label>
                  <input class="form-control form-control-sm" [(ngModel)]="form.nContrato" placeholder="EJ: 2026-001 O N.° DE CONTRATO DE INGRESO" />
                  <div class="form-text" style="font-size: 0.72rem;">Número o código de contrato para su expediente y contrato inicial.</div>
                </div>
                @if (esFormItem()) {
                  <div class="col-md-3">
                    <label class="form-label small fw-semibold text-success"><i class="bi bi-tag-fill me-1"></i> N.° de ítem asignado *</label>
                    <input class="form-control form-control-sm border-success" [(ngModel)]="form.nroItem" placeholder="EJ: 045" />
                    <div class="form-text" style="font-size: 0.7rem;">Asignación obligatoria de ítem.</div>
                  </div>
                  <div class="col-md-3">
                    <label class="form-label small fw-semibold text-success"><i class="bi bi-file-earmark-text me-1"></i> N.° de memorándum *</label>
                    <input class="form-control form-control-sm border-success" [(ngModel)]="form.nroMemorandum" placeholder="EJ: MEM-012/2026" />
                    <div class="form-text" style="font-size: 0.7rem;">Memorándum de designación.</div>
                  </div>
                }
                <div [class.col-md-3]="esFormItem()" [class.col-md-6]="!esFormItem()">
                  <label class="form-label small fw-semibold">Fecha de ingreso / inicio</label>
                  <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaIngreso" (ngModelChange)="recalcularEscala()" />
                </div>
                <div [class.col-md-3]="esFormItem()" [class.col-md-6]="!esFormItem()">
                  <label class="form-label small fw-semibold text-success">Vigencia del contrato</label>
                  @if (esFormItem()) {
                    <div class="vigencia-indefinido">∞ Indefinido</div>
                  } @else {
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaFin" />
                  }
                </div>
              </div>

              <!-- Sección 3: Escala de Vacaciones -->
              @if (esFormItem()) {
                <div class="form-section-title mb-2">
                  <i class="bi bi-calendar2-check-fill me-1"></i> Escala de Vacaciones (Cálculo Automático por Antigüedad en Ítem)
                </div>
                <div class="row g-3 align-items-start mb-3">
                  <div class="col-md-5">
                    <table class="table table-bordered table-sm text-center mb-0" style="font-size: 0.76rem;">
                      <thead class="table-light">
                        <tr><th colspan="2">ESCALA DE VACACIONES (ART. 20)</th></tr>
                        <tr><th>ANTIGÜEDAD</th><th>TIEMPO</th></tr>
                      </thead>
                      <tbody>
                        <tr><td>1 - 5 años</td><td>18 días hábiles</td></tr>
                        <tr><td>5 - 10 años</td><td>24 días hábiles</td></tr>
                        <tr><td>10 - 15 años</td><td>36 días hábiles</td></tr>
                        <tr><td>&gt; 15 años (cada 5 años)</td><td>+6 días hábiles</td></tr>
                      </tbody>
                    </table>
                  </div>
                  <div class="col-md-7">
                    <div class="row g-2 mb-2">
                      <div class="col-4">
                        <label class="form-label small fw-semibold mb-1">Gestión Actual</label>
                        <input class="form-control form-control-sm" [(ngModel)]="form.gestionActual" readonly />
                      </div>
                      <div class="col-4">
                        <label class="form-label small fw-semibold mb-1">Días por Año</label>
                        <div class="input-group input-group-sm">
                          <input class="form-control fw-bold text-primary" [value]="escalaCalc().diasPorAnio" readonly />
                          <span class="input-group-text">días</span>
                        </div>
                      </div>
                      <div class="col-4">
                        <label class="form-label small fw-semibold text-success mb-1">Acumulado (Máx. 2)</label>
                        <div class="input-group input-group-sm">
                          <input type="number" class="form-control border-success fw-bold" [(ngModel)]="form.vacacionesAcumulado" />
                          <span class="input-group-text">días</span>
                        </div>
                      </div>
                    </div>
                    <div class="p-2 rounded border bg-light-subtle" style="font-size: 0.76rem;">
                      @if (escalaCalc().enAnioPrueba) {
                        <div class="fw-semibold text-primary">
                          <i class="bi bi-lock-fill me-1"></i> En año de prueba (hasta {{ escalaCalc().finPrueba }}): 0 días hábiles (al cumplir 1 año pasa a definitivo con 18 días — Art. 20).
                        </div>
                      } @else {
                        <div class="fw-semibold text-success">
                          <i class="bi bi-check-circle-fill me-1"></i> Antigüedad estimada: {{ escalaCalc().antiguedad }} año(s) · Corresponden {{ escalaCalc().diasPorAnio }} días hábiles/año (máx. {{ escalaCalc().diasPorAnio * 2 }} días acumulados).
                        </div>
                      }
                      <div class="text-muted mt-1">Regla: No se acumulan más de 2 años. Todo saldo mayor a 2 años se anula automáticamente.</div>
                    </div>
                  </div>
                </div>
              }

              <!-- Sección 4: Cuenta de Usuario (solo al crear) -->
              @if (!form.id) {
                <div class="form-section-title mb-2">
                  <i class="bi bi-person-badge-fill me-1"></i> Cuenta de usuario
                </div>
                <div class="alert alert-info py-2 small mb-2 d-flex justify-content-between align-items-center">
                  <span><i class="bi bi-info-circle me-1"></i> Al crear un nuevo empleado puedes crear también su usuario para ingresar al sistema.</span>
                  <div class="form-check form-switch mb-0 ms-2">
                    <input class="form-check-input" type="checkbox" [(ngModel)]="form.crearUsuario" id="chkCrearUser" />
                    <label class="form-check-label fw-semibold" for="chkCrearUser">Crear</label>
                  </div>
                </div>
                @if (form.crearUsuario) {
                  <div class="row g-2 mb-2">
                    <div class="col-12">
                      <div class="d-flex justify-content-between align-items-center">
                        <label class="form-label small fw-semibold mb-1">Nombre de usuario *</label>
                        <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" (click)="sugerirUsuario()">
                          <i class="bi bi-magic me-1"></i> Sugerir usuario (nombre.apellido)
                        </button>
                      </div>
                      <input class="form-control form-control-sm" [(ngModel)]="form.nombreUsuario" placeholder="Ej.: vladimir.quisbert" />
                    </div>
                    <div class="col-md-6">
                      <div class="d-flex justify-content-between align-items-center">
                        <label class="form-label small fw-semibold mb-1">Contraseña *</label>
                        <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none" (click)="generarClave()">
                          <i class="bi bi-key me-1"></i> Generar clave
                        </button>
                      </div>
                      <div class="input-group input-group-sm">
                        <input [type]="verPass ? 'text' : 'password'" class="form-control" [(ngModel)]="form.password" />
                        <button type="button" class="btn btn-outline-secondary" (click)="verPass = !verPass">
                          <i class="bi" [class.bi-eye]="!verPass" [class.bi-eye-slash]="verPass"></i>
                        </button>
                      </div>
                    </div>
                    <div class="col-md-6">
                      <label class="form-label small fw-semibold mb-1">Confirmar contraseña *</label>
                      <div class="input-group input-group-sm">
                        <input [type]="verPass2 ? 'text' : 'password'" class="form-control" [(ngModel)]="form.confirmarPassword" />
                        <button type="button" class="btn btn-outline-secondary" (click)="verPass2 = !verPass2">
                          <i class="bi" [class.bi-eye]="!verPass2" [class.bi-eye-slash]="verPass2"></i>
                        </button>
                      </div>
                    </div>
                    <div class="col-12">
                      <small class="text-success">
                        <i class="bi bi-shield-check me-1"></i> La contraseña se guardará encriptada en la base de datos y podrá enviarla al registrar por WhatsApp.
                      </small>
                    </div>
                  </div>
                }
              }
            </div>
            <div class="modal-footer">
              <button class="btn btn-outline-secondary btn-sm px-3" (click)="modalForm.set(false)">Cerrar</button>
              <button class="btn btn-primary btn-sm px-4 fw-semibold" [disabled]="guardando()" (click)="guardar()">
                <i class="bi bi-save me-1"></i> {{ guardando() ? 'Guardando...' : 'Guardar' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- ==================== MODAL DESACTIVAR PERSONAL (CAUSAL + ART. 51) ==================== -->
    @if (bajaTarget(); as bt) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="bajaTarget.set(null)">
        <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg">
            <div class="modal-header" style="background: #0d2847; color: #fff;">
              <h6 class="modal-title fw-bold mb-0"><i class="bi bi-person-x text-danger me-2"></i> Desactivar Personal — {{ bt.apellido }} {{ bt.nombre }}</h6>
              <button type="button" class="btn-close btn-close-white" (click)="bajaTarget.set(null)"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label class="form-label small fw-semibold">Causal de Cesación (Cap. VI / VII del Reglamento Interno) *</label>
                <select class="form-select form-select-sm" [(ngModel)]="bajaForm.causal" (ngModelChange)="onCausalBaja($event)">
                  <option value="Fin de contrato (Art. 41)">Fin de contrato a plazo fijo (Art. 41)</option>
                  <option value="Retiro voluntario (Art. 36)">Retiro voluntario (Art. 36)</option>
                  <option value="Jubilación / Renta de Vejez (Art. 38)">Jubilación / Renta de Vejez o Invalidez (Art. 38)</option>
                  <option value="Fallecimiento (Art. 38)">Fallecimiento (Art. 38)</option>
                  <option value="Destitución por falta disciplinaria (Art. 46 / Art. 51)">Destitución por falta disciplinaria (Art. 46 / Art. 51)</option>
                </select>
              </div>
              @if (bajaForm.noRecontratable) {
                <div class="alert alert-danger py-2 small mb-0">
                  <i class="bi bi-exclamation-octagon-fill me-1"></i>
                  <strong>Bloqueo Art. 51:</strong> Al registrar una destitución por falta disciplinaria, el funcionario quedará marcado como <strong>No Recontratable</strong> y el sistema bloqueará su reincorporación o nuevo registro por CI.
                </div>
              }
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-secondary btn-sm" (click)="bajaTarget.set(null)">Cancelar</button>
              <button class="btn btn-danger btn-sm fw-semibold px-3" (click)="confirmarDesactivar()">Confirmar Desactivación</button>
            </div>
          </div>
        </div>
      </div>
    }

    <!-- ==================== MODAL 6: VER FICHA ==================== -->
    @if (ficha(); as f) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="ficha.set(null)">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg overflow-hidden">
            <div class="modal-header modal-header-navy text-white">
              <div>
                <h6 class="modal-title fw-bold mb-0 text-uppercase">{{ f.apellido }} {{ f.nombre }}</h6>
                <small class="opacity-75">CI: {{ f.ci }} · {{ f.cargo || 'Sin cargo' }} · {{ f.regional?.nombre }}</small>
              </div>
              <button type="button" class="btn-close btn-close-white" (click)="ficha.set(null)"></button>
            </div>
            <div class="modal-body">
              <div class="row g-3 mb-3 small">
                <div class="col-md-4"><span class="text-muted d-block">Modalidad</span><strong>{{ f.tipoContrato?.nombre || 'ÍTEM' }}</strong></div>
                <div class="col-md-4"><span class="text-muted d-block">Salario / Honorario</span><strong class="text-success">Bs. {{ formatMonto(f.monto) }}</strong></div>
                <div class="col-md-4"><span class="text-muted d-block">Estado</span><span class="badge" [class.bg-success]="f.activo" [class.bg-danger]="!f.activo">{{ f.activo ? 'Activo' : 'Desactivado' }}</span></div>
                <div class="col-md-4"><span class="text-muted d-block">Categoría</span><strong>{{ f.tipoPersonal || 'Administrativo' }}</strong></div>
                <div class="col-md-4"><span class="text-muted d-block">Fecha de Ingreso</span><strong>{{ f.fechaIngreso ? (f.fechaIngreso | date:'dd/MM/yyyy') : '—' }}</strong></div>
                <div class="col-md-4"><span class="text-muted d-block">Teléfono</span><strong>{{ f.telefono || '—' }}</strong></div>
                <div class="col-md-4"><span class="text-muted d-block">N.° Ítem / Memo</span><strong>{{ f.nroItem || '—' }} / {{ f.nroMemorandum || '—' }}</strong></div>
                <div class="col-md-8"><span class="text-muted d-block">Dirección</span><strong>{{ f.direccion || '—' }}</strong></div>
              </div>

              <h6 class="fw-bold small text-uppercase text-primary border-bottom pb-1">Contratos ({{ f.contratos?.length || 0 }})</h6>
              <div class="table-responsive mb-3">
                <table class="table table-sm mb-0 small">
                  <thead><tr><th>N° Contrato</th><th>Cargo</th><th>Inicio</th><th>Fin</th><th>Monto</th><th>Estado</th></tr></thead>
                  <tbody>
                    @for (c of f.contratos || []; track c.id) {
                      <tr>
                        <td>{{ c.nContrato || '—' }}</td>
                        <td>{{ c.cargo || '—' }}</td>
                        <td>{{ c.fechaInicio | date:'dd/MM/yyyy' }}</td>
                        <td>{{ c.fechaFin ? (c.fechaFin | date:'dd/MM/yyyy') : 'Indefinido' }}</td>
                        <td class="text-success fw-semibold">Bs. {{ formatMonto(c.monto) }}</td>
                        <td><span class="badge bg-info-subtle text-dark">{{ c.estado }}</span></td>
                      </tr>
                    } @empty {
                      <tr><td colspan="6" class="text-muted text-center">Sin contratos registrados.</td></tr>
                    }
                  </tbody>
                </table>
              </div>

              <h6 class="fw-bold small text-uppercase text-primary border-bottom pb-1">Traslados Regionales ({{ f.movimientos?.length || 0 }})</h6>
              <div class="table-responsive mb-2">
                <table class="table table-sm mb-0 small">
                  <thead><tr><th>Fecha</th><th>Origen → Destino</th><th>Memorándum</th><th>Motivo</th></tr></thead>
                  <tbody>
                    @for (m of f.movimientos || []; track m.id) {
                      <tr>
                        <td>{{ m.fechaEfectiva | date:'dd/MM/yyyy' }}</td>
                        <td>{{ m.regionalOrigenNombre }} → <strong>{{ m.regionalDestinoNombre }}</strong></td>
                        <td>{{ m.nroMemorandum || '—' }}</td>
                        <td>{{ m.motivo || '—' }}</td>
                      </tr>
                    } @empty {
                      <tr><td colspan="4" class="text-muted text-center">Sin traslados registrados.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer border-0">
              <button class="btn btn-secondary btn-sm" (click)="ficha.set(null)">Cerrar</button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .nomina-table thead th {
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--text-muted, #475569);
      background: var(--bg-body, #f8fafc);
      border-bottom: 1px solid var(--border-subtle, #e2e8f0);
      padding: 12px 14px;
    }
    .nomina-table tbody td {
      padding: 12px 14px;
      font-size: 0.84rem;
    }
    .cargo-pill {
      background: #f1f5f9;
      color: #334155;
      border: 1px solid #e2e8f0;
      font-weight: 600;
      font-size: 0.72rem;
      padding: 4px 8px;
    }
    .vac-pill {
      display: inline-block;
      background: #dbeafe;
      color: #1d4ed8;
      border-radius: 6px;
      padding: 2px 8px;
      font-size: 0.75rem;
    }
    .vac-sub {
      font-size: 0.7rem;
      color: var(--text-muted, #64748b);
      margin-top: 2px;
    }
    .modal-header-navy {
      background: #0d2847;
    }
    .form-section-title {
      font-size: 0.85rem;
      font-weight: 700;
      color: #0b5ed7;
      border-bottom: 1px solid var(--border-subtle, #e2e8f0);
      padding-bottom: 5px;
    }
    .vigencia-indefinido {
      background: #ecfdf5;
      color: #047857;
      border: 1px solid #6ee7b7;
      border-radius: 6px;
      text-align: center;
      font-weight: 700;
      font-size: 0.85rem;
      padding: 4px 10px;
    }
  `],
})
export class EmpleadosComponent implements OnInit {
  empleados = signal<any[]>([]);
  tiposContrato = signal<any[]>([]);
  regionales = signal<any[]>([]);
  busqueda = '';

  // Modales
  modalTrasladados = signal(false);
  trasladados = signal<any[]>([]);
  qTrasladados = '';

  modalModalidad = signal(false);
  cambiosModalidad = signal<any[]>([]);
  qModalidad = '';

  modalDesactivados = signal(false);
  desactivados = signal<any[]>([]);
  qDesactivados = '';

  modalExcel = signal(false);
  excelFile: File | null = null;
  subiendoExcel = signal(false);
  excelResult = signal<any>(null);

  modalForm = signal(false);
  guardando = signal(false);
  errorForm = signal('');
  verPass = false;
  verPass2 = false;
  credencialesCreadas = signal<any>(null);

  ficha = signal<any>(null);
  bajaTarget = signal<any>(null);
  bajaForm = { causal: 'Fin de contrato (Art. 41)', noRecontratable: false };

  form: any = {};
  escalaCalc = signal({ diasPorAnio: 0, antiguedad: 0, enAnioPrueba: true, finPrueba: '' });

  constructor(private http: HttpClient, public auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    this.form = this.emptyForm();
    this.cargar();
    this.http.get<any>(`${API_URL}/sistema/catalogos`).subscribe((c) => {
      this.tiposContrato.set(c.tiposContrato || []);
      this.regionales.set(c.regionales || []);
    });
  }

  emptyForm(): any {
    const hoy = new Date().toISOString().slice(0, 10);
    const defaultTipo = this.tiposContrato().find((t) => this.esTipoItemNombre(t.nombre))?.id || this.tiposContrato()[0]?.id || 1;
    return {
      id: null,
      nombre: '',
      apellido: '',
      ci: '',
      sexo: '',
      fechaNacimiento: '',
      cargo: '',
      tipoPersonal: 'Administrativo',
      monto: '',
      telefono: '',
      direccion: '',
      idRegional: this.auth?.activeRegionalId?.() || 1,
      idTipoContrato: defaultTipo,
      nContrato: '',
      nroItem: '',
      nroMemorandum: '',
      fechaIngreso: hoy,
      fechaFin: '',
      gestionActual: new Date().getFullYear(),
      vacacionesAcumulado: 0,
      crearUsuario: true,
      nombreUsuario: '',
      password: 'cambiameCsc',
      confirmarPassword: 'cambiameCsc',
    };
  }

  cargar(): void {
    this.http
      .get<any[]>(`${API_URL}/empleados`, { params: { q: this.busqueda, activos: 'true' } })
      .subscribe((d) => this.empleados.set(d));
  }

  abrirTrasladados(): void {
    this.qTrasladados = '';
    this.modalTrasladados.set(true);
    this.cargarTrasladados();
  }

  cargarTrasladados(): void {
    this.http
      .get<any[]>(`${API_URL}/empleados/trasladados`, { params: { q: this.qTrasladados } })
      .subscribe((d) => this.trasladados.set(d));
  }

  abrirCambiosModalidad(): void {
    this.qModalidad = '';
    this.modalModalidad.set(true);
    this.cargarCambiosModalidad();
  }

  cargarCambiosModalidad(): void {
    this.http
      .get<any[]>(`${API_URL}/empleados/cambios-modalidad`, { params: { q: this.qModalidad } })
      .subscribe((d) => this.cambiosModalidad.set(d));
  }

  abrirDesactivados(): void {
    this.qDesactivados = '';
    this.modalDesactivados.set(true);
    this.cargarDesactivados();
  }

  cargarDesactivados(): void {
    this.http
      .get<any[]>(`${API_URL}/empleados`, { params: { q: this.qDesactivados, activos: 'false' } })
      .subscribe((d) => this.desactivados.set(d));
  }

  reincorporar(e: any): void {
    if (!confirm(`¿Reincorporar a ${e.apellido} ${e.nombre} al personal activo?`)) return;
    this.http.patch(`${API_URL}/empleados/${e.id}/estado`, { activo: true }).subscribe(() => {
      this.cargarDesactivados();
      this.cargar();
    });
  }

  desactivar(e: any): void {
    this.bajaForm = { causal: 'Fin de contrato (Art. 41)', noRecontratable: false };
    this.bajaTarget.set(e);
  }

  onCausalBaja(c: string): void {
    this.bajaForm.noRecontratable = c.includes('Art. 51') || c.toLowerCase().includes('destituci');
  }

  confirmarDesactivar(): void {
    const bt = this.bajaTarget();
    if (!bt) return;
    this.http
      .patch(`${API_URL}/empleados/${bt.id}/estado`, {
        activo: false,
        motivoBaja: this.bajaForm.causal,
        noRecontratable: this.bajaForm.noRecontratable,
      })
      .subscribe(() => {
        this.bajaTarget.set(null);
        this.cargar();
      });
  }

  abrirExcel(): void {
    this.excelFile = null;
    this.excelResult.set(null);
    this.modalExcel.set(true);
  }

  descargarPlantilla(): void {
    this.http.get(`${API_URL}/empleados/plantilla-excel`, { responseType: 'blob' }).subscribe((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'plantilla_personal.xlsx';
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  onExcelSelected(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.excelFile = input.files?.[0] || null;
  }

  subirExcel(): void {
    if (!this.excelFile) return;
    const fd = new FormData();
    fd.append('archivo', this.excelFile);
    this.subiendoExcel.set(true);
    this.http.post<any>(`${API_URL}/empleados/importar-excel`, fd).subscribe({
      next: (res) => {
        this.subiendoExcel.set(false);
        this.excelResult.set(res);
        this.cargar();
      },
      error: (err) => {
        this.subiendoExcel.set(false);
        this.excelResult.set({ creados: 0, omitidos: 0, errores: [err?.error?.error || 'Error al importar'] });
      },
    });
  }

  abrirFicha(id: number): void {
    this.modalTrasladados.set(false);
    this.modalModalidad.set(false);
    this.modalDesactivados.set(false);
    this.router.navigate(['/empleados', id]);
  }

  abrirNuevo(): void {
    this.errorForm.set('');
    this.form = this.emptyForm();
    this.recalcularEscala();
    this.modalForm.set(true);
  }

  editar(e: any): void {
    this.errorForm.set('');
    this.form = {
      id: e.id,
      nombre: e.nombre || '',
      apellido: e.apellido || '',
      ci: e.ci || '',
      sexo: e.sexo || '',
      fechaNacimiento: e.fechaNacimiento ? String(e.fechaNacimiento).slice(0, 10) : '',
      cargo: e.cargo || '',
      tipoPersonal: e.tipoPersonal || 'Administrativo',
      monto: e.monto ?? 0,
      telefono: e.telefono || '',
      direccion: e.direccion || '',
      idRegional: e.idRegional || this.auth.activeRegionalId() || 1,
      idTipoContrato: e.idTipoContrato || 1,
      nContrato: e.contratos?.[0]?.nContrato || '',
      nroItem: e.nroItem || '',
      nroMemorandum: e.nroMemorandum || '',
      fechaIngreso: e.fechaIngreso ? String(e.fechaIngreso).slice(0, 10) : '',
      fechaFin: e.contratos?.[0]?.fechaFin ? String(e.contratos[0].fechaFin).slice(0, 10) : '',
      gestionActual: new Date().getFullYear(),
      vacacionesAcumulado: e.vacacionResumen?.disponibles ?? 0,
      crearUsuario: false,
    };
    this.recalcularEscala();
    this.modalForm.set(true);
  }

  esTipoItemNombre(nombre?: string | null): boolean {
    const n = (nombre || '').toUpperCase();
    return n.includes('ITEM') || n.includes('ÍTEM') || n.includes('PLANTA');
  }

  esFormItem(): boolean {
    const tc = this.tiposContrato().find((t) => t.id === Number(this.form.idTipoContrato));
    return this.esTipoItemNombre(tc?.nombre);
  }

  recalcularEscala(): void {
    const fi = this.form.fechaIngreso ? new Date(this.form.fechaIngreso + 'T00:00:00') : new Date();
    const hoy = new Date();
    const diffMs = hoy.getTime() - fi.getTime();
    const meses = diffMs > 0 ? Math.floor(diffMs / (1000 * 60 * 60 * 24 * 30.4375)) : 0;
    const antiguedad = Math.floor(meses / 12);

    let diasPorAnio = 0;
    if (antiguedad >= 10) {
      diasPorAnio = 36 + Math.floor((antiguedad - 10) / 5) * 6;
    } else if (antiguedad >= 5) {
      diasPorAnio = 24;
    } else if (antiguedad >= 1) {
      diasPorAnio = 18;
    }

    const finPruebaDate = new Date(fi);
    finPruebaDate.setFullYear(finPruebaDate.getFullYear() + 1);
    const finPrueba = finPruebaDate.toLocaleDateString('es-BO');

    const enAnioPrueba = antiguedad < 1;
    this.escalaCalc.set({ diasPorAnio, antiguedad, enAnioPrueba, finPrueba });

    if (!this.form.id) {
      const gestiones = Math.min(2, antiguedad);
      this.form.vacacionesAcumulado = diasPorAnio * gestiones;
      const tcSel = this.tiposContrato().find((t) => t.id === Number(this.form.idTipoContrato));
      const modNom = (tcSel?.nombre || '').toUpperCase();
      if ((modNom.includes('LABORAL') || modNom.includes('EVENTUAL')) && this.form.fechaIngreso) {
        this.form.fechaFin = `${String(this.form.fechaIngreso).slice(0, 4)}-12-31`;
      }
    }
  }

  sugerirUsuario(): void {
    const clean = (s: string) =>
      (s || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
        .split(/\s+/)[0] || '';
    const n = clean(this.form.nombre);
    const a = clean(this.form.apellido);
    this.form.nombreUsuario = [n, a].filter(Boolean).join('.') || 'usuario.csc';
  }

  generarClave(): void {
    const pass = generarPasswordSegura();
    this.form.password = pass;
    this.form.confirmarPassword = pass;
    this.verPass = true;
    this.verPass2 = true;
  }

  guardar(): void {
    this.errorForm.set('');
    if (!this.form.nombre?.trim() || !this.form.apellido?.trim() || !this.form.ci?.trim()) {
      this.errorForm.set('Nombre, Apellido y Cédula de Identidad son obligatorios.');
      return;
    }
    if (!this.form.id && this.form.crearUsuario) {
      if (!this.form.nombreUsuario?.trim() || !this.form.password) {
        this.errorForm.set('Completa el nombre de usuario y contraseña, o desactiva "Crear" cuenta de usuario.');
        return;
      }
      if (this.form.password !== 'cambiameCsc') {
        const errPass = validarPasswordSegura(this.form.password);
        if (errPass) {
          this.errorForm.set(errPass);
          return;
        }
      }
      if (this.form.password !== this.form.confirmarPassword) {
        this.errorForm.set('Las contraseñas no coinciden.');
        return;
      }
    }

    this.guardando.set(true);
    const req = this.form.id
      ? this.http.put<any>(`${API_URL}/empleados/${this.form.id}`, this.form)
      : this.http.post<any>(`${API_URL}/empleados`, this.form);

    req.subscribe({
      next: (res) => {
        this.guardando.set(false);
        this.modalForm.set(false);
        if (res?.usuarioCreado) {
          this.credencialesCreadas.set({
            nombreCompleto: `${this.form.nombre} ${this.form.apellido}`.toUpperCase(),
            telefono: this.form.telefono || '',
            ...res.usuarioCreado,
          });
        }
        this.cargar();
      },
      error: (err) => {
        this.guardando.set(false);
        this.errorForm.set(err?.error?.error || 'No se pudo guardar el registro.');
      },
    });
  }

  whatsappUrl(cred: any): string {
    const tel = String(cred.telefono || '').replace(/\D/g, '');
    const msg = `Hola ${cred.nombreCompleto}, tus credenciales del Sistema de Control de Personal (Caja de Salud de Caminos y R.A.) son:\nUsuario: ${cred.nombreUsuario}\nContraseña temporal: ${cred.passwordPlano}`;
    const phone = tel ? (tel.startsWith('591') ? tel : `591${tel}`) : '';
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  }

  formatMonto(v: any): string {
    const num = Number(v || 0);
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  formatModalidad(nombre?: string | null): string {
    const n = (nombre || 'ÍTEM').toUpperCase();
    if (n.includes('ITEM') || n.includes('ÍTEM')) return 'ÍTEM';
    if (n.includes('CONSULTOR')) return 'CONSULTOR';
    if (n.includes('EVENTUAL') || n.includes('CONTRATO')) return 'CONTRATO';
    return n;
  }

  modalidadBadgeClass(nombre?: string | null): string {
    const n = (nombre || '').toUpperCase();
    if (n.includes('ITEM') || n.includes('ÍTEM') || !n) return 'bg-success';
    if (n.includes('CONSULTOR')) return 'bg-info text-dark';
    return 'bg-warning text-dark';
  }
}
