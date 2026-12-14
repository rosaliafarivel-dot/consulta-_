import { Component, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { API_URL } from '../core/auth.service';

type FiltroAud = 'todos' | 'ingresos' | 'passwords';

@Component({
  selector: 'app-auditoria',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
      <div>
        <h4 class="fw-bold mb-0" style="color: var(--csc-blue);">
          <i class="bi bi-shield-check text-primary me-2"></i> Auditoría de Seguridad del Sistema
        </h4>
        <small class="text-muted">Monitoreo institucional restringido: Inicio de sesión y Cambio/Actualización de contraseñas.</small>
      </div>
      <div class="d-flex align-items-center gap-2 flex-wrap">
        <button class="btn btn-sm fw-semibold" [ngClass]="filtro() === 'ingresos' ? 'btn-primary' : 'btn-outline-primary'" (click)="toggleFiltro('ingresos')">
          <i class="bi bi-box-arrow-in-right me-1"></i> 1. Ingresos
        </button>
        <button class="btn btn-sm fw-semibold" [ngClass]="filtro() === 'passwords' ? 'btn-warning text-dark' : 'btn-outline-warning text-dark'" (click)="toggleFiltro('passwords')">
          <i class="bi bi-key me-1"></i> 2. Contraseñas
        </button>
        <span class="badge bg-light text-dark border px-3 py-2" style="cursor: pointer;" (click)="filtro.set('todos')" title="Ver todos">
          <i class="bi bi-list-ul me-1"></i> {{ filtrados().length }} registros
        </span>
      </div>
    </div>

    <div class="card border-0 shadow-sm">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light">
            <tr>
              <th>Fecha y Hora</th>
              <th>Usuario</th>
              <th>Evento Institucional</th>
              <th>Detalle / Registro</th>
            </tr>
          </thead>
          <tbody>
            @for (a of filtrados(); track a.id) {
              <tr>
                <td class="text-nowrap text-muted">
                  <i class="bi bi-calendar3 me-1"></i> {{ a.fecha | date:'yyyy-MM-dd HH:mm:ss' }}
                </td>
                <td class="fw-semibold">
                  <i class="bi bi-person me-1 text-muted"></i> {{ a.usuario?.nombreUsuario || a.usuario?.nombreCompleto || 'Sistema' }}
                </td>
                <td>
                  <span class="badge px-2 py-1" [ngClass]="eventoInfo(a.accion).cls">
                    <i class="bi me-1" [ngClass]="eventoInfo(a.accion).icon"></i> {{ eventoInfo(a.accion).label }}
                  </span>
                </td>
                <td>{{ a.descripcion }}</td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="text-center text-muted py-4">Sin registros de auditoría para este filtro.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class AuditoriaComponent implements OnInit {
  registros = signal<any[]>([]);
  filtro = signal<FiltroAud>('todos');

  filtrados = computed(() => {
    const f = this.filtro();
    const list = this.registros();
    if (f === 'ingresos') return list.filter((a) => String(a.accion || '').toUpperCase().includes('LOGIN'));
    if (f === 'passwords') return list.filter((a) => String(a.accion || '').toUpperCase().includes('PASS'));
    return list;
  });

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    this.http.get<any[]>(`${API_URL}/sistema/auditoria`).subscribe((res) => this.registros.set(res));
  }

  toggleFiltro(f: FiltroAud): void {
    this.filtro.set(this.filtro() === f ? 'todos' : f);
  }

  eventoInfo(accion: string): { label: string; cls: string; icon: string } {
    const a = (accion || '').toUpperCase();
    if (a.includes('LOGIN')) return { label: 'Inicio de Sesión', cls: 'bg-primary', icon: 'bi-box-arrow-in-right' };
    if (a.includes('PASS')) return { label: 'Cambio de Contraseña', cls: 'bg-warning text-dark', icon: 'bi-key-fill' };
    return { label: accion || 'Evento', cls: 'bg-secondary', icon: 'bi-shield-check' };
  }
}
