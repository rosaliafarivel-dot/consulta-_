import { Component, OnInit, ViewChild, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { API_URL, AuthService } from '../core/auth.service';
import { DigitalizadorPdfComponent } from '../shared/digitalizador-pdf.component';

@Component({
  selector: 'app-file',
  standalone: true,
  imports: [CommonModule, FormsModule, DigitalizadorPdfComponent],
  template: `
    <!-- VISTA 1: PORTADA FILE Y CONTRATACIONES (idéntica a captura PHP) -->
    @if (!modalidadActiva() && !expedienteActivo()) {
      <div class="mb-4">
        <h4 class="fw-bold mb-1" style="color: var(--csc-blue);">
          <i class="bi bi-folder-check me-2 text-primary"></i> File y Contrataciones
        </h4>
        <small class="text-muted">Administración de expedientes del personal</small>
      </div>

      <div class="row g-4 mb-3">
        @for (card of tarjetasModalidad(); track card.id) {
          <div class="col-12 col-md-6 col-xl-4">
            <div class="card h-100 border-0 shadow-sm mod-card" (click)="seleccionarModalidad(card)">
              <div class="card-body p-4 text-center">
                <div class="mod-icon-wrap mb-3" [style.background]="card.color + '16'">
                  <i class="bi" [ngClass]="card.icono" [style.color]="card.color" style="font-size: 40px;"></i>
                </div>
                <h5 class="fw-bold mb-2" style="color: var(--csc-blue);">{{ card.nombre }}</h5>
                <p class="text-muted small mb-4">{{ card.descripcion }}</p>
                <span class="btn btn-primary btn-sm px-4 fw-semibold">
                  <i class="bi bi-folder2-open me-1"></i> Ver personal
                </span>
              </div>
            </div>
          </div>
        }
      </div>

      <div class="alert alert-info border-info-subtle d-flex align-items-center gap-2 py-2 px-3 small shadow-sm">
        <i class="bi bi-info-circle-fill text-info"></i>
        <span>
          <strong>Administración del File:</strong> seleccione una modalidad para consultar y administrar los expedientes correspondientes.
        </span>
      </div>
    }

    <!-- VISTA 2: PERSONAL DE LA MODALIDAD SELECCIONADA -->
    @if (modalidadActiva(); as mod) {
      @if (!expedienteActivo()) {
        <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
          <div>
            <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
              <i class="bi bi-folder2-open me-2 text-primary"></i> {{ mod.nombre }}
            </h4>
            <small class="text-muted">{{ mod.descripcion }}</small>
          </div>
          <div class="d-flex align-items-center gap-2">
            <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="abrirModalRequisitos()">
              <i class="bi bi-list-check me-1"></i> Requisitos del File ({{ requisitosDeModalidad(mod.id).length }})
            </button>
            <button class="btn btn-outline-secondary btn-sm fw-semibold px-3" (click)="modalidadActiva.set(null)">
              ← Volver a File
            </button>
          </div>
        </div>

        <!-- Buscador con Buscar y Limpiar -->
        <div class="card border-0 shadow-sm mb-3">
          <div class="card-body py-2 px-3">
            <div class="row g-2 align-items-center">
              <div class="col-md-8">
                <input
                  type="text"
                  class="form-control form-control-sm"
                  [(ngModel)]="qInput"
                  (keyup.enter)="aplicarBusqueda()"
                  placeholder="Buscar por nombre, apellido, C.I. o cargo..."
                />
              </div>
              <div class="col-md-2">
                <button class="btn btn-primary btn-sm w-100 fw-semibold" (click)="aplicarBusqueda()">
                  <i class="bi bi-search me-1"></i> Buscar
                </button>
              </div>
              <div class="col-md-2">
                <button class="btn btn-outline-secondary btn-sm w-100" (click)="limpiarBusqueda()">
                  Limpiar
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Tabla Personal registrado - MODALIDAD -->
        <div class="card border-0 shadow-sm">
          <div class="card-header bg-transparent d-flex justify-content-between align-items-center py-2 px-3">
            <span class="fw-bold small">
              <i class="bi bi-people-fill me-1 text-primary"></i> Personal registrado - {{ mod.nombre }}
            </span>
            <span class="badge bg-dark px-3 py-1">Total: {{ personalFiltrado().length }}</span>
          </div>
          <div class="table-responsive">
            <table class="table table-hover align-middle mb-0 small">
              <thead class="table-light">
                <tr>
                  <th style="width: 50px;">N.°</th>
                  <th>Trabajador</th>
                  <th>C.I.</th>
                  <th>Cargo</th>
                  <th>Estado File</th>
                  <th class="text-end">Acciones</th>
                </tr>
              </thead>
              <tbody>
                @for (p of personalFiltrado(); track p.id; let idx = $index) {
                  <tr>
                    <td class="text-muted fw-semibold">{{ idx + 1 }}</td>
                    <td class="fw-bold text-uppercase">{{ p.apellido }} {{ p.nombre }}</td>
                    <td>{{ p.ci }}</td>
                    <td><span class="badge bg-light text-dark border">{{ p.cargo || 'SIN CARGO' }}</span></td>
                    <td>
                      <div class="d-flex align-items-center gap-2">
                        <span class="badge"
                          [class.bg-success]="porcentajePersonal(p, mod.id) >= 100"
                          [class.bg-warning]="porcentajePersonal(p, mod.id) < 100"
                          [class.text-dark]="porcentajePersonal(p, mod.id) < 100">
                          {{ porcentajePersonal(p, mod.id) >= 100 ? 'Completo' : 'Incompleto' }}
                        </span>
                        <span class="text-muted fw-semibold">
                          {{ docsDePersonal(p) }}/{{ requisitosDeModalidad(mod.id).length }} ({{ porcentajePersonal(p, mod.id) }}%)
                        </span>
                      </div>
                    </td>
                    <td class="text-end">
                      <button class="btn btn-sm fw-semibold text-white px-3" style="background: #0d2847;" (click)="abrirFilePersonal(p.id, mod.id)">
                        <i class="bi bi-folder2-open me-1"></i> Ver / Gestionar File
                      </button>
                    </td>
                  </tr>
                } @empty {
                  <tr><td colspan="6" class="text-center text-muted py-4">Sin personal registrado en esta modalidad.</td></tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    }

    <!-- VISTA 3: FILE DEL PERSONAL (idéntica a captura PHP) -->
    @if (expedienteActivo(); as exp) {
      <!-- Cabecera -->
      <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div>
          <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
            <i class="bi bi-folder2-open me-2 text-primary"></i> FILE DEL PERSONAL
          </h4>
          <small class="text-muted">Expediente de personal: <strong>{{ exp.modalidad?.nombre || modalidadActiva()?.nombre }}</strong></small>
        </div>
        <button class="btn btn-sm btn-outline-secondary px-3" (click)="cerrarDetalle()">
          ← Volver al listado
        </button>
      </div>

      <!-- Tarjeta de Datos del Trabajador (3x2) -->
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body p-3">
          <div class="row g-3 small">
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Nombres</div>
              <div class="fw-bold text-uppercase">{{ exp.empleado?.nombre || '—' }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Apellidos</div>
              <div class="fw-bold text-uppercase">{{ exp.empleado?.apellido || '—' }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Cédula de Identidad</div>
              <div class="fw-bold">{{ exp.empleado?.ci || '—' }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Cargo</div>
              <div class="fw-bold text-uppercase">{{ exp.empleado?.cargo || '—' }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Fecha de ingreso</div>
              <div class="fw-semibold">{{ exp.empleado?.fechaIngreso ? (exp.empleado.fechaIngreso | date:'yyyy-MM-dd':'UTC') : '—' }}</div>
            </div>
            <div class="col-md-4">
              <div class="text-muted" style="font-size: 0.72rem;">Código de File</div>
              <div class="fw-bold text-primary">{{ exp.codigo }}</div>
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
            <div class="kpi-value">{{ totalReqsExp(exp) }}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-green"><i class="bi bi-check2-all"></i></div>
            <div class="kpi-label">Documentos cargados</div>
            <div class="kpi-value">{{ cargadosExp(exp) }}</div>
          </div>
        </div>
        <div class="col-md-4">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-red"><i class="bi bi-clock"></i></div>
            <div class="kpi-label">Documentos pendientes</div>
            <div class="kpi-value">{{ pendientesExp(exp) }}</div>
          </div>
        </div>
      </div>

      <!-- Tabla Files del Personal (1) -->
      <div class="card border-0 shadow-sm mb-3 overflow-hidden">
        <div class="card-header cat-header-navy fw-bold small py-2 px-3">
          <i class="bi bi-folder-fill me-2"></i> Files del Personal (1)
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
                <td class="text-muted">{{ ultimoDocFecha(exp) ? (ultimoDocFecha(exp) | date:'dd/MM/yyyy HH:mm') : '—' }}</td>
                <td><span class="badge bg-dark rounded-pill">{{ cargadosExp(exp) }}</span></td>
                <td>
                  <span class="badge"
                    [class.bg-success]="pendientesExp(exp) === 0"
                    [class.bg-warning]="pendientesExp(exp) > 0"
                    [class.text-dark]="pendientesExp(exp) > 0">
                    {{ pendientesExp(exp) === 0 ? 'Completo' : 'Incompleto' }}
                  </span>
                </td>
                <td class="text-end"><span class="badge bg-primary px-3 py-1">Abierto</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Barra Requisitos del File X/Y + Filtros Todos / Subidos / Faltan Subir / Ver Subidos y Faltantes -->
      <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div class="d-flex align-items-center gap-2">
          <i class="bi bi-folder2-open text-muted"></i>
          <span class="fw-bold small">Requisitos del File</span>
          <span class="badge bg-primary">{{ cargadosExp(exp) }}/{{ totalReqsExp(exp) }}</span>
        </div>
        <div class="d-flex align-items-center flex-wrap gap-2">
          <div class="btn-group btn-group-sm">
            <button class="btn fw-semibold" [ngClass]="filtroDocs() === 'todos' ? 'btn-dark' : 'btn-outline-secondary'" (click)="filtroDocs.set('todos')">
              Todos ({{ totalReqsExp(exp) }})
            </button>
            <button class="btn fw-semibold" [ngClass]="filtroDocs() === 'subidos' ? 'btn-success' : 'btn-outline-success'" (click)="filtroDocs.set('subidos')">
              <i class="bi bi-check-circle me-1"></i> Subidos ({{ cargadosExp(exp) }})
            </button>
            <button class="btn fw-semibold" [ngClass]="filtroDocs() === 'faltantes' ? 'btn-warning text-dark' : 'btn-outline-warning text-dark'" (click)="filtroDocs.set('faltantes')">
              <i class="bi bi-clock me-1"></i> Faltan Subir ({{ pendientesExp(exp) }})
            </button>
          </div>
          <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="modalResumenDocs.set(true)">
            <i class="bi bi-list-columns-reverse me-1"></i> Ver Subidos y Faltantes
          </button>
        </div>
      </div>

      <!-- Tablas por Categoría -->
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
                  <th style="width: 160px;">Subido por / Fecha</th>
                  <th class="text-end" style="width: 190px;">Acciones</th>
                </tr>
              </thead>
              <tbody>
                @for (req of grupo.items; track req.id; let rIdx = $index) {
                  <tr>
                    <td class="text-muted fw-semibold">{{ rIdx + 1 }}</td>
                    <td>
                      <div class="fw-semibold">
                        {{ req.nombre }}
                        @if (req.obligatorio) { <span class="text-danger">*</span> }
                      </div>
                      @if (req.descripcion) {
                        <div class="text-muted" style="font-size: 0.72rem;">{{ req.descripcion }}</div>
                      }
                      @if (esBienesRentasReq(req.nombre)) {
                        @if (exp.bienesRentasResumen?.esSalud) {
                          <div class="mt-1">
                            <span class="badge"
                              [class.bg-danger]="exp.bienesRentasResumen.estadoAlerta === 'vencida'"
                              [class.bg-warning]="exp.bienesRentasResumen.estadoAlerta === 'por_vencer'"
                              [class.text-dark]="exp.bienesRentasResumen.estadoAlerta === 'por_vencer'"
                              [class.bg-success]="exp.bienesRentasResumen.estadoAlerta === 'vigente'"
                              [class.bg-info]="exp.bienesRentasResumen.estadoAlerta === 'pendiente'"
                              style="font-size: 0.68rem;">
                              <i class="bi bi-heart-pulse me-1"></i>
                              Salud (cada 10 años): {{ exp.bienesRentasResumen.mensaje }}
                            </span>
                          </div>
                        } @else if (exp.empleado?.fechaNacimiento) {
                          <span class="badge bg-info text-white mt-1" style="font-size: 0.68rem;">
                            <i class="bi bi-calendar-event me-1"></i>
                            Presentación anual ({{ anioActual }}): Todo el mes de {{ mesCumple(exp.empleado.fechaNacimiento) }} (Cumpleaños: {{ exp.empleado.fechaNacimiento | date:'dd/MM':'UTC' }})
                          </span>
                        }
                      }
                    </td>
                    <td>
                      <span class="badge" [class.bg-danger]="esObligatorioReq(req, exp)" [class.bg-secondary]="!esObligatorioReq(req, exp)">
                        {{ esObligatorioReq(req, exp) ? 'Obligatorio' : 'Opcional' }}
                      </span>
                    </td>
                    <td>
                      @if (docParaRequisito(exp, req.id); as doc) {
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
                      @if (docParaRequisito(exp, req.id); as doc) {
                        <div class="fw-semibold text-body">{{ doc.subidoPorNombre || 'Recursos Humanos' }}</div>
                        <div>{{ doc.creadoEn | date:'dd/MM/yyyy HH:mm' }}</div>
                        @if (doc.observacion) {
                          <div class="text-primary" style="font-size: 0.68rem;">{{ doc.observacion }}</div>
                        }
                      } @else {
                        —
                      }
                    </td>
                    <td class="text-end text-nowrap">
                      @if (docParaRequisito(exp, req.id); as doc) {
                        <button class="btn btn-sm btn-outline-primary py-0 px-2 me-1" title="Ver PDF" (click)="verPdf(doc.rutaArchivo, req.nombre)">
                          <i class="bi bi-eye me-1"></i> Ver
                        </button>
                      }
                      @if (auth.canEdit()) {
                        @if (docParaRequisito(exp, req.id)) {
                          <button class="btn btn-sm btn-warning text-dark py-1 px-2 fw-semibold" style="font-size: 0.74rem;" (click)="abrirModalSubir(exp.id, req)">
                            <i class="bi bi-arrow-repeat me-1"></i> Actualizar
                          </button>
                        } @else {
                          <button class="btn btn-sm btn-primary py-1 px-2 fw-semibold" style="font-size: 0.74rem;" (click)="abrirModalSubir(exp.id, req)">
                            <i class="bi bi-upload me-1"></i> Subir / Digitalizar
                          </button>
                        }
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }

      <!-- MODAL SUBIR / DIGITALIZAR DOCUMENTO (CON EMISIÓN/VENCIMIENTO SOLO PARA CENVI O REJAP) -->
      @if (subirTarget(); as st) {
        <div class="modal-backdrop fade show"></div>
        <div class="modal fade show d-block" tabindex="-1" (click)="subirTarget.set(null)">
          <div class="modal-dialog modal-dialog-centered" (click)="$event.stopPropagation()">
            <div class="modal-content border-0 shadow-lg overflow-hidden">
              <div class="modal-header cat-header-navy py-3">
                <h6 class="modal-title fw-bold mb-0">
                  <i class="bi bi-upload me-2"></i> Subir / Digitalizar: {{ st.req.nombre }}
                </h6>
                <button type="button" class="btn-close btn-close-white" (click)="subirTarget.set(null)"></button>
              </div>
              <div class="modal-body">
                @if (errorSubir()) {
                  <div class="alert alert-danger py-2 small">{{ errorSubir() }}</div>
                }
                <div class="mb-3">
                  <label class="form-label small fw-semibold mb-1">Requisito Oficial</label>
                  <input type="text" class="form-control form-control-sm bg-light" [value]="st.req.nombre" readonly />
                </div>

                <app-digitalizador-pdf #digitalizador [nombreBase]="st.req.nombre"></app-digitalizador-pdf>

                @if (esCenviORejap(st.req.nombre)) {
                  <div class="row g-2 mb-3">
                    <div class="col-6">
                      <label class="form-label small fw-semibold mb-1">Fecha de emisión <span class="text-danger">*</span></label>
                      <input type="date" class="form-control form-control-sm" [(ngModel)]="subirForm.fechaEmision" (ngModelChange)="onFechaEmision($event)" />
                      <div class="form-text" style="font-size: 0.68rem;">Fecha en que le entregaron el certificado.</div>
                    </div>
                    <div class="col-6">
                      <label class="form-label small fw-semibold mb-1">Fecha de vencimiento <span class="text-danger">*</span></label>
                      <input type="date" class="form-control form-control-sm" [(ngModel)]="subirForm.fechaVencimiento" />
                      <div class="form-text" style="font-size: 0.68rem;">Validez de 1 año.</div>
                    </div>
                  </div>
                }

                <div class="mb-2">
                  <label class="form-label small fw-semibold mb-1">Observación / Descripción (Opcional)</label>
                  <textarea rows="2" class="form-control form-control-sm" [(ngModel)]="subirForm.observacion" placeholder="Notas sobre el documento adjuntado..."></textarea>
                </div>
              </div>
              <div class="modal-footer border-0 pt-0">
                <button class="btn btn-outline-secondary btn-sm px-3" (click)="subirTarget.set(null)">Cancelar</button>
                <button class="btn btn-sm fw-semibold text-white px-4" style="background: #0d2847;" [disabled]="subiendoDoc()" (click)="confirmarSubirDoc()">
                  <i class="bi bi-check-circle me-1"></i> {{ subiendoDoc() ? 'Guardando...' : 'Guardar Documento' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- MODAL VER SUBIDOS Y FALTANTES -->
      @if (modalResumenDocs()) {
        <div class="modal-backdrop fade show"></div>
        <div class="modal fade show d-block" tabindex="-1" (click)="modalResumenDocs.set(false)">
          <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
            <div class="modal-content border-0 shadow-lg">
              <div class="modal-header cat-header-navy">
                <h6 class="modal-title fw-bold mb-0">
                  <i class="bi bi-list-columns-reverse me-2"></i> Resumen Documental — {{ exp.empleado?.apellido }} {{ exp.empleado?.nombre }}
                </h6>
                <button type="button" class="btn-close btn-close-white" (click)="modalResumenDocs.set(false)"></button>
              </div>
              <div class="modal-body">
                <div class="row g-3">
                  <div class="col-md-6">
                    <div class="card border-success-subtle h-100">
                      <div class="card-header bg-success-subtle text-success fw-bold small">
                        <i class="bi bi-check-circle-fill me-1"></i> Documentos Subidos ({{ resumenListas().subidos.length }})
                      </div>
                      <ul class="list-group list-group-flush small">
                        @for (item of resumenListas().subidos; track item.id) {
                          <li class="list-group-item d-flex justify-content-between align-items-center">
                            <span>{{ item.nombre }}</span>
                            <span class="badge bg-success-subtle text-success">Subido</span>
                          </li>
                        } @empty {
                          <li class="list-group-item text-muted text-center py-3">Ningún documento subido todavía.</li>
                        }
                      </ul>
                    </div>
                  </div>
                  <div class="col-md-6">
                    <div class="card border-warning-subtle h-100">
                      <div class="card-header bg-warning-subtle text-warning-emphasis fw-bold small">
                        <i class="bi bi-clock-fill me-1"></i> Documentos que Faltan Subir ({{ resumenListas().faltantes.length }})
                      </div>
                      <ul class="list-group list-group-flush small">
                        @for (item of resumenListas().faltantes; track item.id) {
                          <li class="list-group-item d-flex justify-content-between align-items-center">
                            <span>{{ item.nombre }}</span>
                            <span class="badge" [class.bg-danger]="item.obligatorio" [class.bg-secondary]="!item.obligatorio">
                              {{ item.obligatorio ? 'Obligatorio' : 'Opcional' }}
                            </span>
                          </li>
                        } @empty {
                          <li class="list-group-item text-success text-center py-3">¡Expediente 100% completo!</li>
                        }
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
              <div class="modal-footer border-0">
                <button class="btn btn-secondary btn-sm" (click)="modalResumenDocs.set(false)">Cerrar</button>
              </div>
            </div>
          </div>
        </div>
      }
    }

    <!-- ==================== MODAL REQUISITOS DEL FILE (2 COLUMNAS) ==================== -->
    @if (modalRequisitos() && modalidadActiva(); as mod) {
      <div class="modal-backdrop fade show"></div>
      <div class="modal fade show d-block" tabindex="-1" (click)="modalRequisitos.set(false)">
        <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable" (click)="$event.stopPropagation()">
          <div class="modal-content border-0 shadow-lg overflow-hidden">
            <div class="modal-header text-white py-3" style="background: #0d2847;">
              <div>
                <h6 class="modal-title fw-bold mb-0">
                  <i class="bi bi-list-ul me-2"></i> Documentos del File que deben subir — {{ mod.nombre }}
                </h6>
                <small class="opacity-75" style="font-size: 0.74rem;">
                  Si añades un documento aquí, aparecerá para todo el personal de esta modalidad. Si retiras uno, los archivos ya subidos se conservan guardados.
                </small>
              </div>
              <button type="button" class="btn-close btn-close-white" (click)="modalRequisitos.set(false)"></button>
            </div>

            <div class="modal-body p-3">
              <!-- Barra superior del modal -->
              <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <span class="badge bg-primary-subtle text-primary px-3 py-2 fw-semibold">
                  {{ requisitosDeModalidad(mod.id).length }} documento(s) requerido(s)
                </span>
                @if (auth.canEdit()) {
                  <button class="btn btn-primary btn-sm fw-semibold px-3" (click)="mostrarAddReq.set(!mostrarAddReq())">
                    <i class="bi bi-plus-circle-fill me-1"></i> Añadir Documento Requerido
                  </button>
                }
              </div>

              <!-- Formulario inline para Añadir Documento Requerido -->
              @if (mostrarAddReq() && auth.canEdit()) {
                <div class="card border-primary-subtle bg-light-subtle mb-3">
                  <div class="card-body py-3">
                    <div class="row g-2 align-items-end">
                      <div class="col-md-4">
                        <label class="form-label small fw-semibold mb-1">Categoría *</label>
                        <select class="form-select form-select-sm" [(ngModel)]="nuevoReq.idCategoria">
                          @for (cat of categorias(); track cat.id) {
                            <option [ngValue]="cat.id">{{ cat.nombre }}</option>
                          }
                        </select>
                      </div>
                      <div class="col-md-4">
                        <label class="form-label small fw-semibold mb-1">Nombre del Documento *</label>
                        <input class="form-control form-control-sm" [(ngModel)]="nuevoReq.nombre" placeholder="Ej. Certificado de Nacimiento" />
                      </div>
                      <div class="col-md-4">
                        <label class="form-label small fw-semibold mb-1">Descripción / Nota (opcional)</label>
                        <input class="form-control form-control-sm" [(ngModel)]="nuevoReq.descripcion" placeholder="Ej. Curso CGE o EGPP" />
                      </div>
                      <div class="col-md-4">
                        <div class="form-check form-switch mt-1">
                          <input class="form-check-input" type="checkbox" id="chkObligReq" [(ngModel)]="nuevoReq.obligatorio" />
                          <label class="form-check-label small fw-semibold" for="chkObligReq">
                            {{ nuevoReq.obligatorio ? 'Obligatorio' : 'Opcional' }}
                          </label>
                        </div>
                      </div>
                      <div class="col-md-8 text-end">
                        <button class="btn btn-sm btn-outline-secondary me-2" (click)="mostrarAddReq.set(false)">Cancelar</button>
                        <button class="btn btn-sm btn-success fw-semibold px-3" [disabled]="guardandoReq()" (click)="guardarNuevoRequisito(mod.id)">
                          <i class="bi bi-check-lg me-1"></i> Guardar Requisito
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              }

              <!-- Grid de 2 columnas con las 5 categorías -->
              <div class="row g-3">
                @for (grupo of gruposModalidadActiva(); track grupo.categoria.id) {
                  <div class="col-md-6">
                    <div class="card border shadow-sm h-100 overflow-hidden">
                      <div class="card-header cat-header-navy fw-bold small py-2 px-3 d-flex justify-content-between align-items-center">
                        <span><i class="bi bi-folder-fill me-2"></i> {{ grupo.categoria.nombre }}</span>
                        <span class="badge bg-white text-dark rounded-pill">{{ grupo.items.length }}</span>
                      </div>
                      <div class="list-group list-group-flush">
                        @for (r of grupo.items; track r.id) {
                          <div class="list-group-item d-flex justify-content-between align-items-start gap-2 py-2 px-3">
                            <div class="small">
                              <div class="fw-semibold">
                                {{ r.nombre }}
                                <span class="badge ms-1"
                                  [class.bg-danger]="r.obligatorio"
                                  [class.bg-secondary]="!r.obligatorio"
                                  style="font-size: 0.64rem;">
                                  {{ r.obligatorio ? 'Obligatorio' : 'Opcional' }}
                                </span>
                              </div>
                              @if (r.descripcion) {
                                <div class="text-muted" style="font-size: 0.72rem;">{{ r.descripcion }}</div>
                              }
                            </div>
                            @if (auth.canEdit()) {
                              <button class="btn btn-sm btn-outline-danger py-0 px-1" title="Retirar documento" (click)="retirarRequisito(r)">
                                <i class="bi bi-trash"></i>
                              </button>
                            }
                          </div>
                        }
                      </div>
                    </div>
                  </div>
                }
              </div>
            </div>

            <div class="modal-footer border-0 pt-1">
              <button class="btn btn-secondary btn-sm px-3" (click)="modalRequisitos.set(false)">Cerrar</button>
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
    .mod-card {
      border-radius: 16px;
      cursor: pointer;
      transition: transform 0.2s ease, box-shadow 0.2s ease;
    }
    .mod-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 12px 24px rgba(15, 23, 42, 0.1) !important;
    }
    .mod-icon-wrap {
      width: 82px;
      height: 82px;
      margin: 0 auto;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .cat-header-navy {
      background-color: #0d2847 !important;
      color: #ffffff !important;
      border-bottom: none !important;
    }
  `],
})
export class FileComponent implements OnInit {
  personalModalidad = signal<any[]>([]);
  modalidades = signal<any[]>([]);
  categorias = signal<any[]>([]);
  requisitos = signal<any[]>([]);

  modalidadActiva = signal<any>(null);
  expedienteActivo = signal<any>(null);
  qInput = '';
  q = signal('');

  modalRequisitos = signal(false);
  mostrarAddReq = signal(false);
  guardandoReq = signal(false);
  nuevoReq: any = { idCategoria: 1, nombre: '', descripcion: '', obligatorio: true };

  filtroDocs = signal<'todos' | 'subidos' | 'faltantes'>('todos');
  modalResumenDocs = signal(false);
  anioActual = new Date().getFullYear();

  subirTarget = signal<{ idExpediente: number; req: any } | null>(null);
  subirArchivo: File | null = null;
  subiendoDoc = signal(false);
  errorSubir = signal('');
  subirForm: any = { metodo: 'pdf', fechaEmision: '', fechaVencimiento: '', observacion: '' };

  pdfUrl = signal<SafeResourceUrl | null>(null);
  pdfTitulo = signal('');

  tarjetasModalidad = computed(() => {
    const presets: Record<number, any> = {
      1: { nombre: 'PERSONAL POR ÍTEM', descripcion: 'Personal contratado bajo modalidad ÍTEM.', icono: 'bi-person-badge', color: '#198754' },
      2: { nombre: 'LABORAL', descripcion: 'Personal contratado bajo modalidad laboral.', icono: 'bi-briefcase', color: '#0d6efd' },
      3: { nombre: 'CONSULTORES', descripcion: 'Personal contratado bajo modalidad de consultoría.', icono: 'bi-file-earmark-person', color: '#0284c7' },
    };
    const mods = this.modalidades();
    if (!mods.length) {
      return [1, 2, 3].map((id) => ({ id, ...presets[id] }));
    }
    return mods.map((m, i) => {
      const p = presets[m.id] || presets[(i % 3) + 1];
      return {
        id: m.id,
        nombre: p?.nombre || m.nombre,
        descripcion: p.descripcion,
        icono: p.icono,
        color: p.color,
      };
    });
  });

  personalFiltrado = computed(() => {
    const term = this.q().trim().toLowerCase();
    if (!term) return this.personalModalidad();
    return this.personalModalidad().filter((p) =>
      `${p.nombre} ${p.apellido} ${p.ci} ${p.cargo}`.toLowerCase().includes(term)
    );
  });

  gruposModalidadActiva = computed(() => {
    const mod = this.modalidadActiva();
    if (!mod) return [];
    const reqs = this.requisitosDeModalidad(mod.id);
    return this.categorias()
      .map((cat) => ({
        categoria: cat,
        items: reqs.filter((r) => r.idCategoria === cat.id),
      }))
      .filter((g) => g.items.length > 0);
  });

  gruposRequisitosFiltrados = computed(() => {
    const exp = this.expedienteActivo();
    if (!exp) return [];
    const reqs = this.requisitosDeModalidad(exp.idModalidad);
    const f = this.filtroDocs();
    return this.categorias()
      .map((cat) => {
        const allCat = reqs.filter((r) => r.idCategoria === cat.id);
        const cargados = allCat.filter((r) => Boolean(this.docParaRequisito(exp, r.id))).length;
        const items = allCat.filter((r) => {
          const tiene = Boolean(this.docParaRequisito(exp, r.id));
          if (f === 'subidos') return tiene;
          if (f === 'faltantes') return !tiene;
          return true;
        });
        return { categoria: cat, items, total: allCat.length, cargados };
      })
      .filter((g) => g.items.length > 0);
  });

  resumenListas = computed(() => {
    const exp = this.expedienteActivo();
    if (!exp) return { subidos: [], faltantes: [] };
    const reqs = this.requisitosDeModalidad(exp.idModalidad);
    const subidos = reqs.filter((r) => Boolean(this.docParaRequisito(exp, r.id)));
    const faltantes = reqs.filter((r) => !this.docParaRequisito(exp, r.id));
    return { subidos, faltantes };
  });

  totalReqsExp(exp: any): number {
    return this.requisitosDeModalidad(exp.idModalidad).length;
  }

  cargadosExp(exp: any): number {
    const reqIds = new Set(this.requisitosDeModalidad(exp.idModalidad).map((r) => r.id));
    return new Set((exp.documentos || []).filter((d: any) => reqIds.has(d.idRequisito)).map((d: any) => d.idRequisito)).size;
  }

  pendientesExp(exp: any): number {
    return Math.max(0, this.totalReqsExp(exp) - this.cargadosExp(exp));
  }

  ultimoDocFecha(exp: any): string | null {
    const docs = exp?.documentos || [];
    if (!docs.length) return null;
    return docs[0]?.creadoEn || null;
  }

  esBienesRentasReq(nombre: string): boolean {
    return (nombre || '').toLowerCase().includes('bienes y rentas');
  }

  mesCumple(fechaNac: string): string {
    const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const d = new Date(fechaNac);
    return meses[d.getUTCMonth()] || '';
  }

  gruposRequisitos = computed(() => {
    const exp = this.expedienteActivo();
    if (!exp) return [];
    const reqs = this.requisitosDeModalidad(exp.idModalidad);
    return this.categorias()
      .map((cat) => ({
        categoria: cat,
        items: reqs.filter((r) => r.idCategoria === cat.id),
      }))
      .filter((g) => g.items.length > 0);
  });

  @ViewChild('digitalizador') digitalizador?: DigitalizadorPdfComponent;

  constructor(private http: HttpClient, public auth: AuthService, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    this.cargarCatalogos();
  }

  cargarCatalogos(): void {
    this.http.get<any>(`${API_URL}/file/catalogos`).subscribe((c) => {
      this.modalidades.set(c.modalidades || []);
      this.categorias.set(c.categorias || []);
      this.requisitos.set(c.requisitos || []);
      if (c.categorias?.length && !this.nuevoReq.idCategoria) {
        this.nuevoReq.idCategoria = c.categorias[0].id;
      }
    });
  }

  seleccionarModalidad(card: any): void {
    this.qInput = '';
    this.q.set('');
    this.modalidadActiva.set(card);
    this.cargarPersonalModalidad(card.id);
  }

  aplicarBusqueda(): void {
    this.q.set(this.qInput);
  }

  limpiarBusqueda(): void {
    this.qInput = '';
    this.q.set('');
  }

  abrirModalRequisitos(): void {
    this.mostrarAddReq.set(false);
    this.nuevoReq = { idCategoria: this.categorias()[0]?.id || 1, nombre: '', descripcion: '', obligatorio: true };
    this.modalRequisitos.set(true);
  }

  guardarNuevoRequisito(idModalidad: number): void {
    if (!this.nuevoReq.nombre?.trim()) return;
    this.guardandoReq.set(true);
    this.http
      .post(`${API_URL}/file/requisitos`, { ...this.nuevoReq, idModalidad })
      .subscribe({
        next: () => {
          this.guardandoReq.set(false);
          this.mostrarAddReq.set(false);
          this.nuevoReq = { idCategoria: this.categorias()[0]?.id || 1, nombre: '', descripcion: '', obligatorio: true };
          this.cargarCatalogos();
        },
        error: () => this.guardandoReq.set(false),
      });
  }

  retirarRequisito(r: any): void {
    if (!confirm(`¿Retirar "${r.nombre}" de los requisitos? Los archivos ya subidos se conservarán guardados.`)) return;
    this.http.delete(`${API_URL}/file/requisitos/${r.id}`).subscribe(() => this.cargarCatalogos());
  }

  cargarPersonalModalidad(idModalidad: number): void {
    this.http.get<any[]>(`${API_URL}/file/personal/${idModalidad}`).subscribe((res) => {
      this.personalModalidad.set(res);
    });
  }

  abrirFilePersonal(idEmpleado: number, idModalidad: number): void {
    this.http.post<any>(`${API_URL}/file/abrir`, { idEmpleado, idModalidad }).subscribe((exp) => {
      this.expedienteActivo.set(exp);
    });
  }

  cerrarDetalle(): void {
    this.expedienteActivo.set(null);
    const mod = this.modalidadActiva();
    if (mod) this.cargarPersonalModalidad(mod.id);
  }

  requisitosDeModalidad(idModalidad: number): any[] {
    return this.requisitos().filter((r) => r.idModalidad === idModalidad);
  }

  docsDePersonal(p: any): number {
    const docs = p.expedientes?.[0]?.documentos || [];
    return new Set(docs.map((d: any) => d.idRequisito)).size;
  }

  porcentajePersonal(p: any, idModalidad: number): number {
    const total = this.requisitosDeModalidad(idModalidad).length;
    if (!total) return 0;
    return Math.min(100, Math.round((this.docsDePersonal(p) / total) * 100));
  }

  porcentajeExp(exp: any): number {
    const total = this.requisitosDeModalidad(exp.idModalidad).length;
    if (!total) return 0;
    const unicos = new Set((exp.documentos || []).map((d: any) => d.idRequisito));
    return Math.min(100, Math.round((unicos.size / total) * 100));
  }

  docParaRequisito(exp: any, idReq: number): any {
    return (exp.documentos || []).find((d: any) => d.idRequisito === idReq);
  }

  esObligatorioReq(req: any, exp: any): boolean {
    const n = (req?.nombre || '').toUpperCase();
    if (n.includes('LIBRETA') && n.includes('MILITAR')) {
      const sexo = (exp?.empleado?.sexo || '').toLowerCase();
      return sexo.startsWith('m');
    }
    return Boolean(req?.obligatorio);
  }

  esCenviORejap(nombre: string): boolean {
    const n = (nombre || '').toUpperCase();
    return n.includes('CENVI') || n.includes('REJAP') || n.includes('NO VIOLENCIA') || n.includes('ANTECEDENTES PENALES');
  }

  abrirModalSubir(idExpediente: number, req: any): void {
    this.errorSubir.set('');
    this.subirArchivo = null;
    this.subirForm = { metodo: 'pdf', fechaEmision: '', fechaVencimiento: '', observacion: '' };
    this.subirTarget.set({ idExpediente, req });
  }

  onArchivoSubir(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    this.subirArchivo = input.files?.[0] || null;
  }

  onFechaEmision(val: string): void {
    if (!val) return;
    const d = new Date(val + 'T00:00:00');
    if (isNaN(d.getTime())) return;
    d.setFullYear(d.getFullYear() + 1);
    this.subirForm.fechaVencimiento = d.toISOString().slice(0, 10);
  }

  async confirmarSubirDoc(): Promise<void> {
    const st = this.subirTarget();
    if (!st) return;
    this.errorSubir.set('');
    const archivoFinal = await this.digitalizador?.obtenerArchivoFinal();
    if (!archivoFinal) {
      this.errorSubir.set('Debe seleccionar un archivo PDF o capturar al menos una imagen para generar el PDF.');
      return;
    }
    if (this.esCenviORejap(st.req.nombre) && (!this.subirForm.fechaEmision || !this.subirForm.fechaVencimiento)) {
      this.errorSubir.set('Para CENVI y REJAP debe indicar la fecha de emisión y la fecha de vencimiento.');
      return;
    }

    const fd = new FormData();
    fd.append('archivo', archivoFinal);
    fd.append('idRequisito', String(st.req.id));
    if (this.subirForm.fechaEmision) fd.append('fechaEmision', this.subirForm.fechaEmision);
    if (this.subirForm.fechaVencimiento) fd.append('fechaVencimiento', this.subirForm.fechaVencimiento);
    if (this.subirForm.observacion) fd.append('observacion', this.subirForm.observacion);

    this.subiendoDoc.set(true);
    this.http.post(`${API_URL}/file/expedientes/${st.idExpediente}/documentos`, fd).subscribe({
      next: () => {
        this.subiendoDoc.set(false);
        this.subirTarget.set(null);
        const exp = this.expedienteActivo();
        if (exp) this.abrirFilePersonal(exp.idEmpleado, exp.idModalidad);
      },
      error: (err) => {
        this.subiendoDoc.set(false);
        this.errorSubir.set(err?.error?.error || 'No se pudo subir el documento.');
      },
    });
  }

  subirDoc(ev: Event, idExpediente: number, idRequisito: number): void {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('archivo', file);
    fd.append('idRequisito', String(idRequisito));
    this.http.post(`${API_URL}/file/expedientes/${idExpediente}/documentos`, fd).subscribe(() => {
      const exp = this.expedienteActivo();
      if (exp) this.abrirFilePersonal(exp.idEmpleado, exp.idModalidad);
    });
    input.value = '';
  }

  verPdf(ruta: string, titulo: string): void {
    const clean = ruta.replace(/^\/+/, '');
    this.pdfTitulo.set(titulo);
    this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(`/personal-api/documentos/${clean}`));
  }
}
