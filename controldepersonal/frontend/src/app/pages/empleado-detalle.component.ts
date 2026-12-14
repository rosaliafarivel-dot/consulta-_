import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { API_URL, AuthService } from '../core/auth.service';

@Component({
  selector: 'app-empleado-detalle',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <!-- Botón ancho completo ← Volver al listado -->
    <a routerLink="/empleados" class="btn btn-outline-secondary btn-sm w-100 mb-3 bg-white text-muted fw-semibold py-2 volver-listado-btn">
      ← Volver al listado
    </a>

    @if (cargando()) {
      <div class="text-center py-5 text-muted">Cargando ficha del personal...</div>
    }
    @if (emp(); as e) {
      @if (e.noRecontratable) {
        <div class="alert alert-danger py-2 small d-flex align-items-center gap-2 mb-3">
          <i class="bi bi-ban-fill fs-5"></i>
          <div>
            <strong>NO RECONTRATABLE (Art. 51 — Reglamento Interno):</strong>
            Ex-funcionario destituido por falta disciplinaria. Prohibida su reincorporación o recontratación en la institución.
          </div>
        </div>
      }

      @if (mensaje()) {
        <div class="alert alert-success py-2 small d-flex justify-content-between align-items-center mb-3">
          <span><i class="bi bi-check-circle-fill me-2"></i>{{ mensaje() }}</span>
          <button class="btn-close btn-sm" (click)="mensaje.set('')"></button>
        </div>
      }

      <!-- Fila superior: Datos del Personal (Izq) + Declaración Jurada de Bienes y Rentas (Der) -->
      <div class="row g-3 mb-3">
        <!-- Tarjeta Izquierda: Ficha de Datos -->
        <div class="col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-4">
              <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <h5 class="fw-bold mb-0 text-uppercase" style="color: var(--csc-blue);">
                  {{ e.apellido }} {{ e.nombre }}
                </h5>
                @if (auth.canEdit()) {
                  <button class="btn btn-sm btn-outline-warning text-dark fw-semibold px-3" (click)="abrirModalModalidad()">
                    <i class="bi bi-arrow-repeat me-1"></i> Cambio de Modalidad
                  </button>
                }
              </div>

              <div class="table-responsive">
                <table class="table table-sm align-middle mb-0 ficha-kv-table">
                  <tbody>
                    <tr>
                      <th>CI</th>
                      <td>{{ e.ci }}</td>
                    </tr>
                    <tr>
                      <th>Cargo</th>
                      <td>
                        <span class="badge cargo-blue-pill">
                          <i class="bi bi-briefcase me-1"></i> {{ e.cargo || 'SIN CARGO' }}
                        </span>
                      </td>
                    </tr>
                    <tr>
                      <th>Monto</th>
                      <td>
                        <span class="badge monto-green-pill">Bs. {{ formatMonto(e.monto) }}</span>
                      </td>
                    </tr>
                    <tr>
                      <th>Modalidad</th>
                      <td class="d-flex flex-wrap align-items-center gap-2">
                        <span class="badge modalidad-dark-pill">{{ formatModalidadLarga(e.tipoContrato?.nombre) }}</span>
                        @if (e.historialModalidades?.length) {
                          <span class="badge cambio-mod-pill">
                            <i class="bi bi-arrow-repeat me-1"></i>
                            Se cambió de modalidad ({{ e.historialModalidades[0].modalidadAnterior }} → {{ e.historialModalidades[0].modalidadNueva }})
                          </span>
                        }
                      </td>
                    </tr>
                    <tr>
                      <th>Dirección</th>
                      <td>{{ e.direccion || '—' }}</td>
                    </tr>
                    <tr>
                      <th>Teléfono</th>
                      <td>{{ e.telefono || '—' }}</td>
                    </tr>
                    <tr>
                      <th>Regional / Sede</th>
                      <td>{{ e.regional?.nombre || e.localizacion || '—' }}</td>
                    </tr>
                    <tr>
                      <th>Antigüedad</th>
                      <td class="d-flex flex-wrap align-items-center gap-1">
                        <span class="badge bg-light text-dark border">
                          <i class="bi bi-hourglass-split me-1"></i> {{ e.vacacionResumen?.antiguedadAnios ?? 0 }} año(s)
                        </span>
                        @if (e.fechaIngreso) {
                          <small class="text-muted">(desde {{ e.fechaIngreso | date:'dd/MM/yyyy':'UTC' }})</small>
                        }
                        @if (e.reglamentoInfo?.enPeriodoPrueba) {
                          <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle" style="font-size: 0.7rem;">
                            1 año de prueba <small class="fw-normal opacity-75">(quedan {{ e.reglamentoInfo.diasRestantesPrueba }}d)</small>
                          </span>
                        }
                      </td>
                    </tr>
                    <tr>
                      <th>Bono Antigüedad <small class="text-muted">(Art. 19)</small></th>
                      <td>
                        @if ((e.reglamentoInfo?.bonoAntiguedad?.porcentaje || 0) > 0) {
                          <span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">
                            {{ e.reglamentoInfo.bonoAntiguedad.porcentaje }}% · Bs. {{ formatMonto(e.reglamentoInfo.bonoAntiguedad.montoEstimado) }}
                          </span>
                          <small class="text-muted ms-1">(2,5%/año, tope 50%)</small>
                        } @else {
                          <span class="text-muted small">0% (aplica a partir del 1.er año cumplido)</span>
                        }
                      </td>
                    </tr>
                    <tr>
                      <th>Vacaciones</th>
                      <td>
                        @if (e.vacacionResumen?.esItem) {
                          <span class="badge bg-primary-subtle text-primary">
                            <i class="bi bi-calendar2-week me-1"></i>
                            {{ e.vacacionResumen.disponibles }} / {{ e.vacacionResumen.topeMax || e.vacacionResumen.diasPorAnio }} días
                            ({{ e.vacacionResumen.gestionesVigentes }}/2 años)
                          </span>
                        } @else {
                          <span class="text-muted small">No aplica (solo personal por Ítem)</span>
                        }
                      </td>
                    </tr>
                    <tr>
                      <th>Estado</th>
                      <td>
                        <span class="badge" [class.bg-success]="e.activo" [class.bg-danger]="!e.activo">
                          {{ e.activo ? 'Activo' : 'Inactivo' }}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <!-- Tarjeta Derecha: Declaración Jurada de Bienes y Rentas (Salud: 10 años | Admin Ítem: Anual mes cumpleaños) -->
        <div class="col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-4">
              <div class="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-2">
                <h6 class="fw-bold mb-0 d-flex align-items-center gap-2" style="color: var(--csc-blue);">
                  <i class="bi bi-file-earmark-check text-primary"></i>
                  Declaración Jurada de Bienes y Rentas ({{ anioActual }})
                </h6>
                @if (e.bienesRentasResumen?.esSalud) {
                  <span class="badge bg-info text-white"><i class="bi bi-heart-pulse me-1"></i> Personal de Salud · Cada 10 años</span>
                } @else {
                  <span class="badge bg-primary-subtle text-primary">Anual · Mes de cumpleaños</span>
                }
              </div>

              <!-- Alerta de vencimiento automática (+10 años Salud / +1 año Admin) -->
              @if (e.bienesRentasResumen?.estadoAlerta === 'vencida') {
                <div class="alert alert-danger py-2 small mb-2">
                  <i class="bi bi-exclamation-octagon-fill me-1"></i>
                  <strong>{{ e.bienesRentasResumen.mensaje }}</strong>
                </div>
              } @else if (e.bienesRentasResumen?.estadoAlerta === 'por_vencer') {
                <div class="alert alert-warning py-2 small mb-2">
                  <i class="bi bi-exclamation-triangle-fill me-1"></i>
                  <strong>{{ e.bienesRentasResumen.mensaje }}</strong>
                </div>
              }

              <div class="small mb-1">
                <span class="text-muted">Estado: </span>
                <span class="badge"
                  [class.bg-danger]="e.bienesRentasResumen?.estadoAlerta === 'vencida'"
                  [class.bg-warning]="e.bienesRentasResumen?.estadoAlerta === 'por_vencer' || e.bienesRentasResumen?.estadoAlerta === 'pendiente'"
                  [class.text-dark]="e.bienesRentasResumen?.estadoAlerta === 'por_vencer' || e.bienesRentasResumen?.estadoAlerta === 'pendiente'"
                  [class.bg-success]="e.bienesRentasResumen?.estadoAlerta === 'vigente'">
                  {{ e.bienesRentasResumen?.estadoAlerta === 'vigente' ? 'Vigente'
                    : e.bienesRentasResumen?.estadoAlerta === 'por_vencer' ? 'Por vencer'
                    : e.bienesRentasResumen?.estadoAlerta === 'vencida' ? 'Vencida'
                    : 'Pendiente' }}
                </span>
              </div>

              <div class="small mb-1">
                <span class="text-muted">Fecha de presentación registrada por RR.HH.: </span>
                @if (e.bienesRentasResumen?.fechaPresentacion) {
                  <strong class="text-primary">{{ e.bienesRentasResumen.fechaPresentacion | date:'dd/MM/yyyy':'UTC' }}</strong>
                } @else {
                  <strong class="text-muted">Sin fecha asignada</strong>
                }
              </div>

              @if (e.bienesRentasResumen?.fechaVencimiento) {
                <div class="small mb-2">
                  <span class="text-muted">Próximo vencimiento (+{{ e.bienesRentasResumen.vigenciaAnios }} años): </span>
                  <strong [class.text-danger]="e.bienesRentasResumen.estadoAlerta === 'vencida'" [class.text-warning]="e.bienesRentasResumen.estadoAlerta === 'por_vencer'" [class.text-success]="e.bienesRentasResumen.estadoAlerta === 'vigente'">
                    {{ e.bienesRentasResumen.fechaVencimiento | date:'dd/MM/yyyy':'UTC' }}
                  </strong>
                  @if (e.bienesRentasResumen.diasRestantes !== null && e.bienesRentasResumen.diasRestantes >= 0) {
                    <small class="text-muted ms-1">(faltan {{ e.bienesRentasResumen.diasRestantes }} días)</small>
                  }
                </div>
              } @else if (e.bienesRentasResumen?.esSalud) {
                <div class="small text-muted mb-2">{{ e.bienesRentasResumen.mensaje }}</div>
              }

              @if (e.bienesRentasResumen?.rutaArchivo) {
                <div class="p-2 rounded border bg-success-subtle border-success-subtle d-flex justify-content-between align-items-center mb-3 small">
                  <span class="text-success fw-semibold">
                    <i class="bi bi-file-earmark-pdf-fill me-1"></i> Respaldo PDF sincronizado desde su File
                  </span>
                  <a class="btn btn-sm btn-danger py-0 px-2 fw-semibold" [href]="pdfFileUrl(e.bienesRentasResumen.rutaArchivo)" target="_blank">
                    <i class="bi bi-eye me-1"></i> Ver PDF
                  </a>
                </div>
              } @else {
                <div class="small text-muted mb-2">
                  <i class="bi bi-info-circle me-1"></i> Al subir la Declaración Jurada en <strong>File y Contrataciones</strong>, la fecha y el PDF de respaldo aparecerán aquí automáticamente.
                </div>
              }

              @if (auth.canEdit()) {
                <div class="pt-2 border-top mt-2">
                  <label class="form-label small fw-semibold mb-1">Asignar / Modificar fecha de presentación</label>
                  <div class="row g-2 align-items-center">
                    <div class="col-sm-8">
                      <input type="date" class="form-control form-control-sm" [(ngModel)]="fechaBienes" />
                    </div>
                    <div class="col-sm-4">
                      <button class="btn btn-primary btn-sm w-100 fw-semibold" [disabled]="guardandoBienes()" (click)="guardarBienes()">
                        <i class="bi bi-save me-1"></i> {{ guardandoBienes() ? '...' : 'Guardar' }}
                      </button>
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Tarjeta Inferior: Historial de Cambios de Modalidad + Historial de Traslados de Regional -->
      <div class="card border-0 shadow-sm">
        <div class="card-body p-4">
          <!-- Sección 1: Historial de Cambios de Modalidad -->
          <div class="d-flex justify-content-between align-items-center mb-2">
            <h6 class="fw-bold mb-0 small d-flex align-items-center gap-2">
              <i class="bi bi-clock-history text-warning"></i> Historial de Cambios de Modalidad
            </h6>
            <span class="badge bg-warning-subtle text-warning-emphasis px-3 py-1">
              {{ e.historialModalidades?.length || 0 }} cambio(s)
            </span>
          </div>

          <div class="table-responsive mb-4">
            <table class="table table-hover align-middle table-sm mb-0 small">
              <thead class="table-light">
                <tr>
                  <th>Fecha y Hora</th>
                  <th>Cambio de Modalidad</th>
                  <th>N° Contrato / Memo</th>
                  <th>Cargo (Anterior → Nuevo) / Monto</th>
                  <th>Motivo</th>
                  <th>Registrado por</th>
                </tr>
              </thead>
              <tbody>
                @for (h of e.historialModalidades || []; track h.id) {
                  <tr>
                    <td class="text-nowrap">
                      <div class="fw-semibold">{{ h.creadoEn | date:'dd/MM/yyyy HH:mm' }}</div>
                      @if (e.fechaIngreso) {
                        <div class="text-muted" style="font-size: 0.72rem;">Inicio: {{ e.fechaIngreso | date:'dd/MM/yyyy':'UTC' }}</div>
                      }
                    </td>
                    <td class="text-nowrap">
                      <span class="badge bg-light text-dark border">{{ h.modalidadAnterior || 'N/A' }}</span>
                      <i class="bi bi-arrow-right mx-1 text-muted"></i>
                      <span class="badge bg-primary-subtle text-primary">{{ h.modalidadNueva }}</span>
                    </td>
                    <td class="text-danger fw-semibold">{{ e.contratos?.[0]?.nContrato || e.nroMemorandum || '—' }}</td>
                    <td>
                      <div class="fw-bold">{{ e.cargo || '—' }}</div>
                      <div class="text-success fw-semibold">Bs. {{ formatMonto(e.monto) }}</div>
                    </td>
                    <td>{{ h.motivo || 'Cambio de modalidad' }}</td>
                    <td class="text-muted">{{ h.registradoPor || 'Administrador Principal' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="text-center text-muted py-3">Sin cambios de modalidad registrados.</td></tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Sección 2: Historial de Traslados de Regional -->
          <div class="d-flex justify-content-between align-items-center mb-2 pt-2 border-top">
            <h6 class="fw-bold mb-0 small d-flex align-items-center gap-2">
              <i class="bi bi-geo-alt-fill text-primary"></i> Historial de Traslados de Regional
            </h6>
            <span class="badge bg-primary-subtle text-primary px-3 py-1">
              {{ e.movimientos?.length || 0 }} traslado(s)
            </span>
          </div>

          <div class="table-responsive">
            <table class="table table-hover align-middle table-sm mb-0 small">
              <thead class="table-light">
                <tr>
                  <th>Fecha</th>
                  <th>Regional (Origen → Destino)</th>
                  <th>N° Memorándum</th>
                  <th>Cargo (Anterior → Nuevo)</th>
                  <th>Motivo</th>
                  <th>Registrado por</th>
                </tr>
              </thead>
              <tbody>
                @for (m of e.movimientos || []; track m.id) {
                  <tr>
                    <td class="text-nowrap">
                      <div class="fw-semibold">{{ m.fechaEfectiva | date:'dd/MM/yyyy':'UTC' }}</div>
                      <div class="text-muted" style="font-size: 0.72rem;">{{ m.creadoEn | date:'HH:mm' }}</div>
                    </td>
                    <td class="text-nowrap">
                      <span class="badge bg-light text-dark border">{{ m.regionalOrigenNombre }}</span>
                      <i class="bi bi-arrow-right mx-1 text-muted"></i>
                      <span class="badge bg-info-subtle text-info-emphasis">{{ m.regionalDestinoNombre }}</span>
                    </td>
                    <td class="text-danger fw-semibold">{{ m.nroMemorandum || '—' }}</td>
                    <td class="fw-semibold">{{ m.nuevoCargo || e.cargo || '—' }}</td>
                    <td>{{ m.motivo || 'Traslado de regional' }}</td>
                    <td class="text-muted">{{ m.registradoPor || 'Sistema' }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="text-center text-muted py-3">Sin traslados de regional registrados.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Cuadrados paralelos: Régimen Disciplinario y Suplencias Institucionales -->
      <div class="row g-3 mt-1">
        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-4">
              <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                <h6 class="fw-bold mb-0 small d-flex align-items-center gap-2">
                  <i class="bi bi-shield-exclamation text-danger"></i> Régimen Disciplinario (Arts. 42–46)
                  <span class="badge bg-danger-subtle text-danger px-2">{{ e.sanciones?.length || 0 }} registro(s)</span>
                </h6>
                @if (auth.canEdit()) {
                  <button class="btn btn-sm btn-outline-danger py-0 px-2 fw-semibold" (click)="abrirModalSancion()">
                    <i class="bi bi-plus-lg me-1"></i> Registrar Sanción
                  </button>
                }
              </div>

              @if (e.alertaReincidencia) {
                <div class="alert alert-warning py-2 small mb-2">
                  <i class="bi bi-exclamation-triangle-fill me-1"></i>
                  <strong>Alerta de Reincidencia (Art. 45 inc. C):</strong>
                  Acumula {{ e.multasSemestre }} multa(s) en el semestre y {{ e.multasAnio }} en el año. Corresponde <strong>suspensión de 4 a 15 días sin goce de haberes</strong>.
                </div>
              }

              <div class="table-responsive">
                <table class="table table-hover align-middle table-sm mb-0 small">
                  <thead class="table-light">
                    <tr><th>Fecha</th><th>Tipo de Sanción</th><th>Ref.</th><th>Días</th><th>N° Memo</th><th>Motivo</th></tr>
                  </thead>
                  <tbody>
                    @for (s of e.sanciones || []; track s.id) {
                      <tr>
                        <td class="text-nowrap">{{ s.fechaSancion | date:'dd/MM/yyyy':'UTC' }}</td>
                        <td>
                          <span class="badge"
                            [class.bg-warning]="s.tipo.includes('Amonestación')"
                            [class.text-dark]="s.tipo.includes('Amonestación')"
                            [class.bg-primary]="s.tipo.includes('Multa')"
                            [class.bg-danger]="s.tipo.includes('Suspensión') || s.tipo.includes('Destitución')">
                            {{ s.tipo }}
                          </span>
                        </td>
                        <td class="text-muted">{{ s.articuloRef || '—' }}</td>
                        <td>{{ s.diasSancion > 0 ? (s.diasSancion + ' d') : '—' }}</td>
                        <td class="fw-semibold text-danger">{{ s.nroMemorandum || '—' }}</td>
                        <td>{{ s.motivo }}</td>
                      </tr>
                    } @empty {
                      <tr><td colspan="6" class="text-center text-muted py-3">Sin antecedentes disciplinarios registrados.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-4">
              <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                <h6 class="fw-bold mb-0 small d-flex align-items-center gap-2">
                  <i class="bi bi-arrow-left-right text-info"></i> Suplencias Institucionales (Arts. 8–10 · Máx. 3 meses)
                  <span class="badge bg-info-subtle text-info-emphasis px-2">{{ e.suplencias?.length || 0 }} suplencia(s)</span>
                </h6>
                @if (auth.canEdit()) {
                  <button class="btn btn-sm btn-outline-info py-0 px-2 fw-semibold" (click)="abrirModalSuplencia()">
                    <i class="bi bi-plus-lg me-1"></i> Registrar Suplencia
                  </button>
                }
              </div>

              <div class="table-responsive">
                <table class="table table-hover align-middle table-sm mb-0 small">
                  <thead class="table-light">
                    <tr><th>Período</th><th>Funcionario Suplido</th><th>Cargo Suplido</th><th>Motivo</th><th>Dif. Salarial</th><th>N° Memo</th></tr>
                  </thead>
                  <tbody>
                    @for (sup of e.suplencias || []; track sup.id) {
                      <tr>
                        <td class="text-nowrap">{{ sup.fechaInicio | date:'dd/MM/yyyy':'UTC' }} → {{ sup.fechaFin ? (sup.fechaFin | date:'dd/MM/yyyy':'UTC') : 'Vigente' }}</td>
                        <td class="fw-bold">{{ sup.empleadoSuplido }}</td>
                        <td>{{ sup.cargoSuplido }}</td>
                        <td>{{ sup.motivoAusencia }}</td>
                        <td class="text-success fw-semibold">Bs. {{ formatMonto(sup.diferenciaSalarial) }}</td>
                        <td>{{ sup.nroMemorandum || '—' }}</td>
                      </tr>
                    } @empty {
                      <tr><td colspan="6" class="text-center text-muted py-3">Sin suplencias registradas.</td></tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- MODAL REGISTRAR SANCIÓN DISCIPLINARIA (ARTS. 42–46) -->
      @if (modalSancion()) {
        <div class="modal-backdrop fade show"></div>
        <div class="modal fade show d-block" tabindex="-1" (click)="modalSancion.set(false)">
          <div class="modal-dialog modal-lg modal-dialog-centered" (click)="$event.stopPropagation()">
            <div class="modal-content border-0 shadow-lg">
              <div class="modal-header" style="background: #0d2847; color: #fff;">
                <h6 class="modal-title fw-bold mb-0"><i class="bi bi-shield-exclamation text-danger me-2"></i> Registrar Sanción Disciplinaria (Arts. 42–46)</h6>
                <button type="button" class="btn-close btn-close-white" (click)="modalSancion.set(false)"></button>
              </div>
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">Tipo de Sanción (Art. 42) *</label>
                    <select class="form-select form-select-sm" [(ngModel)]="sancionForm.tipo" (ngModelChange)="onTipoSancion($event)">
                      <option value="Amonestación escrita">Amonestación escrita (Art. 43)</option>
                      <option value="Multa">Multa de 1 a 3 días (Art. 44)</option>
                      <option value="Suspensión temporal">Suspensión temporal 4 a 15 días sin goce (Art. 45)</option>
                      <option value="Destitución">Destitución sin beneficios · Art. 46 / Art. 51</option>
                    </select>
                  </div>
                  <div class="col-md-3">
                    <label class="form-label small fw-semibold">Fecha *</label>
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="sancionForm.fechaSancion" />
                  </div>
                  <div class="col-md-3">
                    <label class="form-label small fw-semibold">Días (multa/susp.)</label>
                    <input type="number" class="form-control form-control-sm" [(ngModel)]="sancionForm.diasSancion" />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">Artículo de Referencia</label>
                    <input class="form-control form-control-sm" [(ngModel)]="sancionForm.articuloRef" />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">N° Memorándum</label>
                    <input class="form-control form-control-sm" [(ngModel)]="sancionForm.nroMemorandum" placeholder="Ej. MEM-DISC-001/2026" />
                  </div>
                  <div class="col-12">
                    <label class="form-label small fw-semibold">Motivo / Detalle de la Falta *</label>
                    <textarea rows="2" class="form-control form-control-sm" [(ngModel)]="sancionForm.motivo"></textarea>
                  </div>
                  @if (sancionForm.tipo === 'Destitución') {
                    <div class="col-12">
                      <div class="alert alert-danger py-2 small mb-0">
                        <i class="bi bi-exclamation-octagon-fill me-1"></i>
                        <strong>Art. 51:</strong> La destitución desactivará automáticamente al funcionario y lo marcará como <strong>No Recontratable</strong>.
                      </div>
                    </div>
                  }
                </div>
              </div>
              <div class="modal-footer border-0">
                <button class="btn btn-secondary btn-sm" (click)="modalSancion.set(false)">Cancelar</button>
                <button class="btn btn-danger btn-sm fw-semibold px-4" (click)="guardarSancion()">Guardar Sanción</button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- MODAL REGISTRAR SUPLENCIA (ARTS. 8–10) -->
      @if (modalSuplencia()) {
        <div class="modal-backdrop fade show"></div>
        <div class="modal fade show d-block" tabindex="-1" (click)="modalSuplencia.set(false)">
          <div class="modal-dialog modal-lg modal-dialog-centered" (click)="$event.stopPropagation()">
            <div class="modal-content border-0 shadow-lg">
              <div class="modal-header" style="background: #0d2847; color: #fff;">
                <h6 class="modal-title fw-bold mb-0"><i class="bi bi-arrow-left-right text-info me-2"></i> Registrar Suplencia (Arts. 8–10)</h6>
                <button type="button" class="btn-close btn-close-white" (click)="modalSuplencia.set(false)"></button>
              </div>
              <div class="modal-body">
                <div class="alert alert-info py-2 small mb-3">
                  <i class="bi bi-info-circle-fill me-1"></i>
                  <strong>Arts. 9–10:</strong> Las suplencias inician tras ausencias mayores a 15 días hábiles y no exceden 3 meses (excepto enfermedad, comisión o beca).
                </div>
                <div class="row g-3">
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">Funcionario Suplido *</label>
                    <input class="form-control form-control-sm" [(ngModel)]="supForm.empleadoSuplido" placeholder="Nombre del titular ausente" />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">Cargo Suplido *</label>
                    <input class="form-control form-control-sm" [(ngModel)]="supForm.cargoSuplido" placeholder="Ej. JEFE DE SECCIÓN" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">Motivo de Ausencia</label>
                    <select class="form-select form-select-sm" [(ngModel)]="supForm.motivoAusencia">
                      <option value="Vacación (>15 días hábiles)">Vacación (>15 días hábiles)</option>
                      <option value="Baja Médica">Baja Médica</option>
                      <option value="Comisión de Servicio">Comisión de Servicio</option>
                      <option value="Beca de Estudio">Beca de Estudio</option>
                    </select>
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">Diferencia Salarial (Bs.)</label>
                    <input type="number" step="0.01" class="form-control form-control-sm" [(ngModel)]="supForm.diferenciaSalarial" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">N° Memorándum</label>
                    <input class="form-control form-control-sm" [(ngModel)]="supForm.nroMemorandum" />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">Fecha Inicio *</label>
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="supForm.fechaInicio" />
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">Fecha Fin (máx. 3 meses)</label>
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="supForm.fechaFin" />
                  </div>
                </div>
              </div>
              <div class="modal-footer border-0">
                <button class="btn btn-secondary btn-sm" (click)="modalSuplencia.set(false)">Cancelar</button>
                <button class="btn btn-primary btn-sm fw-semibold px-4" (click)="guardarSuplencia()">Guardar Suplencia</button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- MODAL CAMBIO DE MODALIDAD -->
      @if (modalModalidad()) {
        <div class="modal-backdrop fade show"></div>
        <div class="modal fade show d-block" tabindex="-1" (click)="modalModalidad.set(false)">
          <div class="modal-dialog modal-lg modal-dialog-centered" (click)="$event.stopPropagation()">
            <div class="modal-content border-0 shadow-lg">
              <div class="modal-header" style="background: #0d2847; color: #fff;">
                <h6 class="modal-title fw-bold mb-0">
                  <i class="bi bi-arrow-repeat text-warning me-2"></i> Cambio de Modalidad — {{ e.apellido }} {{ e.nombre }}
                </h6>
                <button type="button" class="btn-close btn-close-white" (click)="modalModalidad.set(false)"></button>
              </div>
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">Nueva Modalidad *</label>
                    <select class="form-select form-select-sm" [(ngModel)]="modForm.idTipoContrato">
                      @for (tc of tiposContrato(); track tc.id) {
                        <option [ngValue]="tc.id">{{ tc.nombre }}</option>
                      }
                    </select>
                  </div>
                  <div class="col-md-6">
                    <label class="form-label small fw-semibold">N° Contrato / Memorándum</label>
                    <input class="form-control form-control-sm" [(ngModel)]="modForm.nContrato" placeholder="Ej. 2026-015 o MEM-022/2026" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">Nuevo Cargo</label>
                    <input class="form-control form-control-sm" [(ngModel)]="modForm.cargo" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">Nuevo Monto (Bs.)</label>
                    <input type="number" step="0.01" class="form-control form-control-sm" [(ngModel)]="modForm.monto" />
                  </div>
                  <div class="col-md-4">
                    <label class="form-label small fw-semibold">Fecha Inicio</label>
                    <input type="date" class="form-control form-control-sm" [(ngModel)]="modForm.fechaInicio" />
                  </div>
                  <div class="col-12">
                    <label class="form-label small fw-semibold">Motivo del Cambio</label>
                    <input class="form-control form-control-sm" [(ngModel)]="modForm.motivo" placeholder="Ej. Asignación de Ítem por concurso de méritos" />
                  </div>
                </div>
              </div>
              <div class="modal-footer border-0">
                <button class="btn btn-secondary btn-sm" (click)="modalModalidad.set(false)">Cancelar</button>
                <button class="btn btn-warning btn-sm fw-semibold text-dark px-4" [disabled]="guardandoMod()" (click)="guardarCambioModalidad()">
                  <i class="bi bi-check-lg me-1"></i> Guardar Cambio de Modalidad
                </button>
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
    .ficha-kv-table th {
      width: 34%;
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text-muted, #475569);
      padding: 8px 6px;
    }
    .ficha-kv-table td {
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
    .modalidad-dark-pill {
      background: #475569;
      color: #ffffff;
      font-weight: 700;
      padding: 5px 10px;
    }
    .cambio-mod-pill {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fde68a;
      font-weight: 600;
      padding: 4px 8px;
      font-size: 0.72rem;
    }
  `],
})
export class EmpleadoDetalleComponent implements OnInit {
  emp = signal<any>(null);
  tiposContrato = signal<any[]>([]);
  cargando = signal(true);
  mensaje = signal('');

  anioActual = new Date().getFullYear();
  fechaBienes = '';
  archivoBienes: File | null = null;
  guardandoBienes = signal(false);

  modalModalidad = signal(false);
  guardandoMod = signal(false);
  modForm: any = {};

  modalSancion = signal(false);
  sancionForm: any = {};

  modalSuplencia = signal(false);
  supForm: any = {};

  declaracionActual = computed(() => {
    const lista = this.emp()?.bienesRentas || [];
    return lista.find((b: any) => b.anio === this.anioActual) || lista[0] || null;
  });

  constructor(private http: HttpClient, private route: ActivatedRoute, public auth: AuthService) {}

  ngOnInit(): void {
    this.http.get<any>(`${API_URL}/sistema/catalogos`).subscribe((c) => this.tiposContrato.set(c.tiposContrato || []));
    this.route.paramMap.subscribe((params) => {
      const id = Number(params.get('id'));
      if (id) this.cargar(id);
    });
  }

  cargar(id: number): void {
    this.cargando.set(true);
    this.http.get<any>(`${API_URL}/empleados/${id}`).subscribe({
      next: (d) => {
        this.emp.set(d);
        const decl = (d.bienesRentas || []).find((b: any) => b.anio === this.anioActual) || (d.bienesRentas || [])[0];
        this.fechaBienes = decl?.fechaPresentacion ? String(decl.fechaPresentacion).slice(0, 10) : '';
        this.cargando.set(false);
      },
      error: () => this.cargando.set(false),
    });
  }

  onArchivoBienes(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.archivoBienes = input.files?.[0] || null;
  }

  guardarBienes(): void {
    const e = this.emp();
    if (!e) return;
    const fd = new FormData();
    fd.append('anio', String(this.anioActual));
    if (this.fechaBienes) fd.append('fechaPresentacion', this.fechaBienes);
    fd.append('estado', this.fechaBienes ? 'Presentada' : 'Pendiente');
    if (this.archivoBienes) fd.append('archivo', this.archivoBienes);

    this.guardandoBienes.set(true);
    this.http.post(`${API_URL}/empleados/${e.id}/bienes-rentas`, fd).subscribe({
      next: () => {
        this.guardandoBienes.set(false);
        this.archivoBienes = null;
        this.mensaje.set('Declaración Jurada de Bienes y Rentas guardada y vigencia recalculada.');
        this.cargar(e.id);
      },
      error: () => this.guardandoBienes.set(false),
    });
  }

  abrirModalModalidad(): void {
    const e = this.emp();
    if (!e) return;
    this.modForm = {
      idTipoContrato: e.idTipoContrato || this.tiposContrato()[0]?.id || 1,
      nContrato: '',
      cargo: e.cargo || '',
      monto: e.monto ?? 0,
      fechaInicio: new Date().toISOString().slice(0, 10),
      motivo: 'Cambio de modalidad',
    };
    this.modalModalidad.set(true);
  }

  guardarCambioModalidad(): void {
    const e = this.emp();
    if (!e) return;
    this.guardandoMod.set(true);
    this.http.post(`${API_URL}/empleados/${e.id}/cambio-modalidad`, this.modForm).subscribe({
      next: () => {
        this.guardandoMod.set(false);
        this.modalModalidad.set(false);
        this.mensaje.set('Cambio de modalidad registrado correctamente.');
        this.cargar(e.id);
      },
      error: () => this.guardandoMod.set(false),
    });
  }

  abrirModalSancion(): void {
    this.sancionForm = {
      tipo: 'Amonestación escrita',
      articuloRef: 'Art. 43',
      diasSancion: 0,
      nroMemorandum: '',
      motivo: '',
      fechaSancion: new Date().toISOString().slice(0, 10),
    };
    this.modalSancion.set(true);
  }

  onTipoSancion(tipo: string): void {
    if (tipo === 'Amonestación escrita') { this.sancionForm.articuloRef = 'Art. 43'; this.sancionForm.diasSancion = 0; }
    else if (tipo === 'Multa') { this.sancionForm.articuloRef = 'Art. 44'; this.sancionForm.diasSancion = 1; }
    else if (tipo === 'Suspensión temporal') { this.sancionForm.articuloRef = 'Art. 45'; this.sancionForm.diasSancion = 4; }
    else { this.sancionForm.articuloRef = 'Art. 46 / Art. 51'; this.sancionForm.diasSancion = 0; }
  }

  guardarSancion(): void {
    const e = this.emp();
    if (!e || !this.sancionForm.motivo?.trim()) return;
    this.http.post(`${API_URL}/empleados/${e.id}/sanciones`, this.sancionForm).subscribe(() => {
      this.modalSancion.set(false);
      this.mensaje.set('Sanción disciplinaria registrada correctamente.');
      this.cargar(e.id);
    });
  }

  abrirModalSuplencia(): void {
    this.supForm = {
      empleadoSuplido: '',
      cargoSuplido: '',
      motivoAusencia: 'Vacación (>15 días hábiles)',
      diferenciaSalarial: 0,
      fechaInicio: new Date().toISOString().slice(0, 10),
      fechaFin: '',
      nroMemorandum: '',
    };
    this.modalSuplencia.set(true);
  }

  guardarSuplencia(): void {
    const e = this.emp();
    if (!e || !this.supForm.empleadoSuplido?.trim() || !this.supForm.cargoSuplido?.trim()) return;
    this.http.post(`${API_URL}/empleados/${e.id}/suplencias`, this.supForm).subscribe(() => {
      this.modalSuplencia.set(false);
      this.mensaje.set('Suplencia registrada correctamente.');
      this.cargar(e.id);
    });
  }

  pdfFileUrl(ruta: string): string {
    return '/personal-api/documentos/' + String(ruta || '').replace(/^\/+/, '');
  }

  formatMonto(v: any): string {
    return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  formatModalidadLarga(nombre?: string | null): string {
    const n = (nombre || 'ÍTEM').toUpperCase();
    if (n.includes('CONSULTOR')) return 'CONSULTORÍA EN LÍNEA';
    if (n.includes('ITEM') || n.includes('ÍTEM')) return 'PERSONAL POR ÍTEM';
    return n;
  }
}
