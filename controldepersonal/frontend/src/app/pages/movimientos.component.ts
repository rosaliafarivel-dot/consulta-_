import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { API_URL, AuthService } from '../core/auth.service';
import { PersonalTabsComponent } from '../layout/personal-tabs.component';

@Component({
  selector: 'app-movimientos',
  standalone: true,
  imports: [CommonModule, FormsModule, PersonalTabsComponent],
  template: `
    <app-personal-tabs></app-personal-tabs>

    <!-- Cabecera Cambio de Regional -->
    <div class="mb-3">
      <h4 class="fw-bold mb-0 d-flex align-items-center gap-2" style="color: var(--csc-blue);">
        <i class="bi bi-geo-alt-fill text-warning"></i> Cambio de Regional
      </h4>
      <small class="text-muted">
        Traslado de personal entre las 14 regionales / centros — Regional activa: <strong>{{ regionalActiva() }}</strong>
      </small>
    </div>

    <!-- 2 Tarjetas KPI -->
    <div class="row g-3 mb-3">
      <div class="col-md-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body d-flex justify-content-between align-items-center py-3 px-4">
            <div>
              <div class="small text-muted mb-1">Personal Activo en Regional</div>
              <div class="fs-3 fw-bold lh-1">{{ empleadosActivos().length }}</div>
            </div>
            <i class="bi bi-person-check fs-2 text-primary opacity-75"></i>
          </div>
        </div>
      </div>
      <div class="col-md-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body d-flex justify-content-between align-items-center py-3 px-4">
            <div>
              <div class="small text-muted mb-1">Traslados de Regional Registrados</div>
              <div class="fs-3 fw-bold lh-1 text-warning">{{ movimientos().length }}</div>
            </div>
            <i class="bi bi-geo-alt fs-2 text-warning opacity-75"></i>
          </div>
        </div>
      </div>
    </div>

    @if (mensaje()) {
      <div class="alert alert-success py-2 small d-flex justify-content-between align-items-center">
        <span><i class="bi bi-check-circle-fill me-2"></i>{{ mensaje() }}</span>
        <button class="btn-close btn-sm" (click)="mensaje.set('')"></button>
      </div>
    }
    @if (error()) {
      <div class="alert alert-danger py-2 small d-flex justify-content-between align-items-center">
        <span><i class="bi bi-exclamation-triangle-fill me-2"></i>{{ error() }}</span>
        <button class="btn-close btn-sm" (click)="error.set('')"></button>
      </div>
    }

    <!-- Formulario Registrar Traslado / Cambio de Regional -->
    @if (auth.canEdit()) {
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-header bg-transparent fw-semibold small py-2 px-3">
          <i class="bi bi-geo-alt text-warning me-1"></i> Registrar Traslado / Cambio de Regional
        </div>
        <div class="card-body">
          <div class="row g-3">
            <div class="col-md-5">
              <label class="form-label small fw-semibold mb-1">Personal a Trasladar *</label>
              <select class="form-select form-select-sm" [(ngModel)]="form.idEmpleado">
                <option [ngValue]="null">— Seleccione un funcionario —</option>
                @for (e of empleadosActivos(); track e.id) {
                  <option [ngValue]="e.id">{{ e.apellido }} {{ e.nombre }} (CI: {{ e.ci }})</option>
                }
              </select>
            </div>
            <div class="col-md-4">
              <label class="form-label small fw-semibold mb-1">Regional Destino *</label>
              <select class="form-select form-select-sm" [(ngModel)]="form.idRegionalDestino">
                <option [ngValue]="null">— Seleccione regional destino —</option>
                @for (r of regionalesDestino(); track r.id) {
                  <option [ngValue]="r.id">{{ r.nombre }}</option>
                }
              </select>
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-semibold mb-1">Fecha de Traslado *</label>
              <input type="date" class="form-control form-control-sm" [(ngModel)]="form.fechaEfectiva" />
            </div>

            <div class="col-md-3">
              <label class="form-label small fw-semibold mb-1">Nuevo Cargo (opcional)</label>
              <input type="text" class="form-control form-control-sm" [(ngModel)]="form.nuevoCargo" placeholder="Mismo cargo si vacío" />
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-semibold mb-1">Nueva Unidad (opcional)</label>
              <input type="text" class="form-control form-control-sm" [(ngModel)]="form.nuevaUnidad" placeholder="Misma unidad si vacío" />
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-semibold mb-1">N° Memorándum</label>
              <input type="text" class="form-control form-control-sm" [(ngModel)]="form.nroMemorandum" placeholder="Ej. MEM-TRAS-012/2026" />
            </div>
            <div class="col-md-3">
              <label class="form-label small fw-semibold mb-1">Motivo del Traslado</label>
              <input type="text" class="form-control form-control-sm" [(ngModel)]="form.motivo" placeholder="Ej. Requerimiento de servicio" />
            </div>
          </div>

          <div class="mt-3">
            <button class="btn btn-warning btn-sm fw-semibold px-3 text-dark" [disabled]="guardando()" (click)="registrar()">
              <i class="bi bi-arrow-left-right me-1"></i>
              {{ guardando() ? 'Ejecutando...' : 'Ejecutar Traslado a Regional Destino' }}
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Historial de Cambios de Regional -->
    <div class="card border-0 shadow-sm">
      <div class="card-header bg-transparent d-flex justify-content-between align-items-center flex-wrap gap-2 py-2 px-3">
        <span class="fw-semibold small">
          <i class="bi bi-clock-history me-1"></i> Historial de Cambios de Regional ({{ movimientos().length }})
        </span>
        <div class="d-flex gap-2 align-items-center">
          <input
            type="text"
            class="form-control form-control-sm"
            style="width: 220px;"
            [(ngModel)]="q"
            (keyup.enter)="cargar()"
            placeholder="Nombre, CI o memorándum"
          />
          <button class="btn btn-primary btn-sm px-3 fw-semibold" (click)="cargar()">
            <i class="bi bi-search me-1"></i> Filtrar
          </button>
        </div>
      </div>
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light">
            <tr>
              <th>Fecha</th>
              <th>Personal</th>
              <th>Regional Origen → Destino</th>
              <th>Memorándum</th>
              <th>Motivo</th>
              <th>Registrado por</th>
            </tr>
          </thead>
          <tbody>
            @for (m of movimientos(); track m.id) {
              <tr>
                <td class="text-nowrap">{{ m.fechaEfectiva | date:'yyyy-MM-dd' }}</td>
                <td>
                  <div class="fw-bold text-uppercase">{{ m.empleado?.apellido }} {{ m.empleado?.nombre }}</div>
                  <div class="text-muted" style="font-size: 0.72rem;">CI: {{ m.empleado?.ci }}</div>
                </td>
                <td>
                  {{ m.regionalOrigenNombre }} <i class="bi bi-arrow-right mx-1 text-muted"></i>
                  <strong>{{ m.regionalDestinoNombre }}</strong>
                </td>
                <td>{{ m.nroMemorandum || '—' }}</td>
                <td>{{ m.motivo || '—' }}</td>
                <td class="text-muted">{{ m.registradoPor }}</td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="text-center text-muted py-4">Sin traslados registrados.</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class MovimientosComponent implements OnInit {
  regionalActiva = signal('La Paz');
  movimientos = signal<any[]>([]);
  empleadosActivos = signal<any[]>([]);
  regionalesDestino = signal<any[]>([]);
  q = '';
  guardando = signal(false);
  mensaje = signal('');
  error = signal('');

  form: any = {
    idEmpleado: null,
    idRegionalDestino: null,
    fechaEfectiva: new Date().toISOString().slice(0, 10),
    nuevoCargo: '',
    nuevaUnidad: '',
    nroMemorandum: '',
    motivo: '',
  };

  constructor(private http: HttpClient, public auth: AuthService) {}

  ngOnInit(): void {
    this.cargar();
  }

  cargar(): void {
    this.http.get<any>(`${API_URL}/movimientos`, { params: { q: this.q } }).subscribe((res) => {
      this.regionalActiva.set(res.regionalActivaNombre || this.auth.user()?.regional?.nombre || 'La Paz');
      this.movimientos.set(res.movimientos || []);
      this.empleadosActivos.set(res.empleadosActivos || []);
      this.regionalesDestino.set(res.regionalesDestino || []);
    });
  }

  registrar(): void {
    this.error.set('');
    this.mensaje.set('');
    if (!this.form.idEmpleado || !this.form.idRegionalDestino || !this.form.fechaEfectiva) {
      this.error.set('Selecciona el personal, la regional destino y la fecha de traslado.');
      return;
    }

    this.guardando.set(true);
    this.http.post(`${API_URL}/movimientos/traslado`, this.form).subscribe({
      next: () => {
        this.guardando.set(false);
        this.mensaje.set('Traslado ejecutado correctamente. El personal, su expediente y usuario fueron movidos a la regional destino.');
        this.form = {
          idEmpleado: null,
          idRegionalDestino: null,
          fechaEfectiva: new Date().toISOString().slice(0, 10),
          nuevoCargo: '',
          nuevaUnidad: '',
          nroMemorandum: '',
          motivo: '',
        };
        this.cargar();
      },
      error: (err) => {
        this.guardando.set(false);
        this.error.set(err?.error?.error || 'No se pudo ejecutar el traslado.');
      },
    });
  }
}
