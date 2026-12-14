import { Component, ElementRef, OnDestroy, OnInit, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { API_URL, AuthService } from '../core/auth.service';

declare const Chart: any;

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <!-- 1. Banner de Bienvenida INTEGRA -->
    <div class="banner-integra mb-4">
      <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
        <div>
          <div class="d-flex align-items-center gap-2 mb-2 flex-wrap">
            <span class="badge-rol">
              <i class="bi bi-shield-check me-1"></i>{{ rolVisible() }}
            </span>
            <span class="badge"
                  style="background: rgba(255, 255, 255, 0.15); color: #FFFFFF; border: 1px solid rgba(255, 255, 255, 0.25); padding: 0.42rem 0.85rem; border-radius: 999px;">
              <i class="bi bi-geo-alt-fill me-1"></i>Regional: {{ auth.activeRegional().nombre }}
            </span>
            @if (auth.isEmpleado() && miModalidad()) {
              <span class="badge"
                    style="background: rgba(16, 185, 129, 0.28); color: #FFFFFF; border: 1px solid rgba(110, 231, 183, 0.55); padding: 0.42rem 0.85rem; border-radius: 999px;">
                <i class="bi bi-person-badge-fill me-1"></i>Modalidad: {{ miModalidad() }}
              </span>
            }
          </div>
          <h2 class="h3 fw-bold mb-1 text-white">
            Bienvenido, {{ nombreVisible() }}
          </h2>
          <p class="mb-0 text-white" style="opacity: 0.88; font-size: 0.92rem;">
            Caja de Salud de Caminos y R.A. — Módulo de Personal
          </p>
        </div>
      </div>
    </div>

    @if (!auth.isEmpleado()) {
      <!-- Alertas automáticas de Declaración Jurada de Bienes y Rentas (10 años Salud / Anual Admin) -->
      @if (alertasBienes().length > 0) {
        <div class="alert alert-warning border-warning shadow-sm py-2 px-3 mb-3 small">
          <div class="fw-bold mb-1">
            <i class="bi bi-exclamation-triangle-fill text-warning me-1"></i>
            Alertas de Declaración Jurada de Bienes y Rentas ({{ alertasBienes().length }})
          </div>
          @for (al of alertasBienes(); track al.idEmpleado) {
            <div class="d-flex justify-content-between align-items-center py-1 border-top">
              <span>
                <strong class="text-uppercase">{{ al.nombreCompleto }}</strong> (CI: {{ al.ci }}) —
                <span [class.text-danger]="al.estadoAlerta === 'vencida'" class="fw-semibold">{{ al.mensaje }}</span>
              </span>
              <a class="btn btn-sm btn-outline-dark py-0 px-2" [routerLink]="['/empleados', al.idEmpleado]">Ver Ficha</a>
            </div>
          }
        </div>
      }

      <!-- 2. Indicadores Clave (KPIs) -->
      <div class="section-title mb-3">
        <i class="bi bi-lightning-charge-fill text-primary"></i> INDICADORES CLAVE
      </div>
      <div class="row g-3 mb-4">
        <div class="col-6 col-lg-3">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-blue"><i class="bi bi-people-fill"></i></div>
            <div class="kpi-label">Personal Activo</div>
            <div class="kpi-value">{{ kpis()?.empleadosActivos ?? 0 }}</div>
          </div>
        </div>
        <div class="col-6 col-lg-3">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-red"><i class="bi bi-clock-history"></i></div>
            <div class="kpi-label">Contratos por Vencer</div>
            <div class="kpi-value">{{ kpis()?.contratosPorVencer ?? 0 }}</div>
          </div>
        </div>
        <div class="col-6 col-lg-3">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-amber"><i class="bi bi-hourglass-split"></i></div>
            <div class="kpi-label">Vacaciones Pendientes</div>
            <div class="kpi-value">{{ kpis()?.vacacionesPendientes ?? 0 }}</div>
          </div>
        </div>
        <div class="col-6 col-lg-3">
          <div class="kpi-card">
            <div class="kpi-icon kpi-icon-green"><i class="bi bi-check2-all"></i></div>
            <div class="kpi-label">Vacaciones Aprobadas</div>
            <div class="kpi-value">{{ kpis()?.vacacionesAprobadas ?? 0 }}</div>
          </div>
        </div>
      </div>

      <!-- 3. Gráfico Estadístico por Año -->
      <div class="card shadow-sm mb-4 border-0 rounded-4">
        <div class="card-header bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-3">
          <h6 class="mb-0 fw-bold" style="color: #1E3A8A;">
            <i class="bi bi-graph-up-arrow text-primary me-1"></i>
            Contrataciones e Ingresos de Personal por Mes (Año {{ anio() }})
          </h6>
          <div class="btn-group btn-group-sm" role="group">
            @for (y of anios; track y) {
              <button type="button"
                      class="btn"
                      [ngClass]="anio() === y ? 'btn-primary' : 'btn-outline-secondary'"
                      (click)="cambiarAnio(y)">
                {{ y }}
              </button>
            }
          </div>
        </div>
        <div class="card-body">
          <div style="height: 290px; width: 100%; position: relative;">
            <canvas #chartCanvas></canvas>
          </div>
        </div>
      </div>

      <!-- 4. Accesos Rápidos: Herramientas y Módulos INTEGRA -->
      <div class="section-title mb-3">
        <i class="bi bi-grid-fill text-primary"></i> HERRAMIENTAS Y MÓDULOS INTEGRA
      </div>
      <div class="row g-3 mb-2 row-cols-2 row-cols-sm-3 row-cols-md-4 row-cols-lg-5">
        <div class="col">
          <a routerLink="/empleados" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
            <i class="bi bi-people-fill text-primary fs-2 mb-2"></i>
            <span class="fw-bold text-dark d-block">Nómina Personal</span>
            <small class="text-muted" style="font-size: 11px;">Altas y contratos</small>
          </a>
        </div>
        <div class="col">
          <a routerLink="/file" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
            <i class="bi bi-folder-check fs-2 mb-2" style="color: #0284C7;"></i>
            <span class="fw-bold text-dark d-block">File y Contrataciones</span>
            <small class="text-muted" style="font-size: 11px;">Expedientes y firmas</small>
          </a>
        </div>
        <div class="col">
          <a routerLink="/contratos" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
            <i class="bi bi-file-earmark-text-fill text-danger fs-2 mb-2"></i>
            <span class="fw-bold text-dark d-block">Contratos</span>
            <small class="text-muted" style="font-size: 11px;">Vigencia y renovaciones</small>
          </a>
        </div>
        <div class="col">
          <a routerLink="/adendas" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
            <i class="bi bi-file-earmark-person-fill text-info fs-2 mb-2"></i>
            <span class="fw-bold text-dark d-block">Consultoría</span>
            <small class="text-muted" style="font-size: 11px;">Adendas e informes</small>
          </a>
        </div>
        <div class="col">
          <a routerLink="/vacaciones" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
            <i class="bi bi-calendar2-week text-primary fs-2 mb-2"></i>
            <span class="fw-bold text-dark d-block">Vacaciones</span>
            <small class="text-muted" style="font-size: 11px;">AF-04 y DPN-02</small>
          </a>
        </div>
        <div class="col">
          <a routerLink="/bajas-medicas" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
            <i class="bi bi-heart-pulse-fill text-danger fs-2 mb-2"></i>
            <span class="fw-bold text-dark d-block">Baja Médica</span>
            <small class="text-muted" style="font-size: 11px;">Certificado Incapacidad</small>
          </a>
        </div>
        @if (auth.isAdmin() || auth.isSupervisor()) {
          <div class="col">
            <a routerLink="/usuarios" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
              <i class="bi bi-person-gear text-dark fs-2 mb-2"></i>
              <span class="fw-bold text-dark d-block">Usuarios</span>
              <small class="text-muted" style="font-size: 11px;">Cuentas y roles</small>
            </a>
          </div>
          <div class="col">
            <a routerLink="/auditoria" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
              <i class="bi bi-shield-check text-secondary fs-2 mb-2"></i>
              <span class="fw-bold text-dark d-block">Auditoría</span>
              <small class="text-muted" style="font-size: 11px;">Trazabilidad y logs</small>
            </a>
          </div>
        }
      </div>
    } @else {
      <!-- Portal personal para Empleados -->
      <div class="section-title mb-3">
        <i class="bi bi-grid-fill text-primary"></i> MIS ACCESOS RÁPIDOS
      </div>
      <div class="row g-3 mb-2 row-cols-2 row-cols-sm-3 row-cols-md-4">
        <div class="col">
          <a routerLink="/mi-file" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
            <i class="bi bi-folder-check text-primary fs-2 mb-2"></i>
            <span class="fw-bold text-dark d-block">Mi File Personal</span>
            <small class="text-muted" style="font-size: 11px;">Documentos y requisitos</small>
          </a>
        </div>
        @if (miTieneVacaciones()) {
          <div class="col">
            <a routerLink="/mis-vacaciones" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
              <i class="bi bi-calendar-heart text-info fs-2 mb-2"></i>
              <span class="fw-bold text-dark d-block">Mis Vacaciones</span>
              <small class="text-muted" style="font-size: 11px;">Saldos y solicitudes</small>
            </a>
          </div>
        }
        @if (!miEsConsultor()) {
          <div class="col">
            <a routerLink="/mis-bajas-medicas" class="card modulo-card text-center text-decoration-none p-3 h-100 shadow-sm border-0 rounded-4">
              <i class="bi bi-heart-pulse text-danger fs-2 mb-2"></i>
              <span class="fw-bold text-dark d-block">Baja Médica</span>
              <small class="text-muted" style="font-size: 11px;">Certificados de incapacidad</small>
            </a>
          </div>
        }
      </div>
    }
  `,
})
export class DashboardComponent implements OnInit, OnDestroy {
  @ViewChild('chartCanvas') chartCanvas?: ElementRef<HTMLCanvasElement>;

  anios = [2023, 2024, 2025, 2026];
  anio = signal(2026);
  kpis = signal<any>(null);
  alertasBienes = signal<any[]>([]);
  miModalidad = signal<string>('');
  miTieneVacaciones = signal<boolean>(false);
  miEsConsultor = signal<boolean>(false);
  private chartInstance: any = null;

  constructor(private http: HttpClient, public auth: AuthService) {}

  ngOnInit(): void {
    if (!this.auth.isEmpleado()) {
      this.cargar();
    } else {
      this.http.get<any>(`${API_URL}/mi/resumen`).subscribe((r) => {
        if (r?.modalidad) this.miModalidad.set(r.modalidad);
        this.miTieneVacaciones.set(Boolean(r?.tieneDiasAsignados));
        this.miEsConsultor.set(Boolean(r?.esConsultor));
      });
    }
  }

  ngOnDestroy(): void {
    this.chartInstance?.destroy();
  }

  nombreVisible(): string {
    const u = this.auth.user();
    if (!u) return 'Usuario';
    if (u.nombreCompleto === 'Administrador Principal' || u.nombreCompleto === 'Administrador') {
      return `Administrador ${this.auth.activeRegional().nombre}`;
    }
    return u.nombreCompleto || u.nombreUsuario;
  }

  rolVisible(): string {
    const rol = this.auth.user()?.rol || '';
    if (rol.toLowerCase() === 'administrador') return 'Recursos Humanos';
    return rol;
  }

  cambiarAnio(y: number): void {
    this.anio.set(y);
    this.cargar();
  }

  cargar(): void {
    this.http.get<{ kpis: any; contratacionesPorMes: number[]; alertasBienesRentas?: any[] }>(`${API_URL}/dashboard?year=${this.anio()}`).subscribe((res) => {
      this.alertasBienes.set(res.alertasBienesRentas || []);
      this.kpis.set(res.kpis);
      setTimeout(() => this.renderChart(res.contratacionesPorMes || Array(12).fill(0)), 0);
    });
  }

  private renderChart(datos: number[]): void {
    const canvas = this.chartCanvas?.nativeElement;
    if (!canvas || typeof Chart === 'undefined') return;
    this.chartInstance?.destroy();
    this.chartInstance = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'],
        datasets: [
          {
            label: 'Nuevos Contratos / Ingresos',
            data: datos,
            backgroundColor: 'rgba(37, 99, 235, 0.12)',
            borderColor: '#2563EB',
            borderWidth: 2.5,
            pointBackgroundColor: '#1E3A8A',
            pointBorderColor: '#ffffff',
            pointRadius: 5,
            fill: true,
            tension: 0.35,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            ticks: { precision: 0 },
          },
        },
      },
    });
  }
}
