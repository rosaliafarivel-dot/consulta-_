import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { Subscription } from 'rxjs';
import { NavigationEnd, RouterLink, RouterLinkActive, RouterOutlet, Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { API_URL, AuthService } from '../core/auth.service';

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive, RouterOutlet, FormsModule],
  template: `
    <div class="d-flex" [class.embed-shell]="embedMode()">
      @if (!embedMode()) {
      <!-- Sidebar INTEGRA -->
      <nav class="sidebar" [class.show]="sidebarOpen()">
        <div class="brand position-relative">
          <button type="button"
                  class="btn-close position-absolute top-50 end-0 translate-middle-y me-3 d-lg-none"
                  (click)="sidebarOpen.set(false)"
                  aria-label="Cerrar menú"></button>
          <div class="csc-logo-card">
            <img src="csclogo.jpeg" alt="Caja de Salud de Caminos y R.A.">
          </div>
        </div>

        <div class="sidebar-nav" (click)="sidebarOpen.set(false)">
          @if (auth.isEmpleado()) {
            <a routerLink="/home" routerLinkActive="active">
              <i class="bi bi-speedometer2"></i> Inicio
            </a>
            <a routerLink="/mi-file" routerLinkActive="active">
              <i class="bi bi-folder-check"></i> Mi File Personal
            </a>
            @if (resumen().tieneDiasAsignados) {
              <a routerLink="/mis-vacaciones" routerLinkActive="active">
                <i class="bi bi-calendar-heart"></i> Mis vacaciones
              </a>
            }
            @if (!resumen().esConsultor) {
              <a routerLink="/mis-bajas-medicas" routerLinkActive="active">
                <i class="bi bi-heart-pulse"></i> Certificado de Incapacidad Temporal (Baja Médica)
              </a>
            }
          } @else {
            <div class="csc-section-title">Gestión de Personal</div>
            <a routerLink="/home" routerLinkActive="active">
              <i class="bi bi-speedometer2"></i> Inicio
            </a>
            <a routerLink="/empleados" routerLinkActive="active" [class.active]="esRutaPersonal()">
              <i class="bi bi-person-badge"></i> Personal
            </a>
            <a routerLink="/file" routerLinkActive="active">
              <i class="bi bi-folder-check"></i> File y Contrataciones
            </a>
            <a routerLink="/contratos" routerLinkActive="active">
              <i class="bi bi-file-earmark-text"></i> Contratos
              @if (porVencer() > 0) {
                <span class="badge bg-danger ms-auto">{{ porVencer() }}</span>
              }
            </a>
            <a routerLink="/adendas" routerLinkActive="active">
              <i class="bi bi-file-earmark-diff"></i> Adendas y Modificatorios
            </a>

            <div class="csc-section-title">Vacaciones y Permisos</div>
            <a routerLink="/vacaciones" routerLinkActive="active">
              <i class="bi bi-calendar2-week"></i> Vacaciones y Licencias
            </a>
            <a routerLink="/bajas-medicas" routerLinkActive="active">
              <i class="bi bi-heart-pulse"></i> Certificado de Incapacidad Temporal (Baja Médica)
            </a>

            @if (auth.isRRHH()) {
              <div class="csc-section-title">Mi Portal Personal</div>
              <a routerLink="/mi-file" routerLinkActive="active">
                <i class="bi bi-folder-check"></i> Mi File Personal
              </a>
              <a routerLink="/mis-vacaciones" routerLinkActive="active">
                <i class="bi bi-calendar-heart"></i> Mis vacaciones
              </a>
            } @else if (resumen().tieneDiasAsignados) {
              <a routerLink="/mis-vacaciones" routerLinkActive="active">
                <i class="bi bi-calendar-heart"></i> Mis vacaciones
              </a>
            }

            @if (auth.isAdmin() || auth.isSupervisor()) {
              <div class="csc-section-title">Configuración y Sistema</div>
              <a routerLink="/usuarios" routerLinkActive="active">
                <i class="bi bi-people"></i> Usuarios del Sistema
              </a>
              <a routerLink="/auditoria" routerLinkActive="active">
                <i class="bi bi-shield-check"></i> Auditoría
              </a>
            }
          }

          <div class="csc-section-title">Mi Cuenta</div>
          <a routerLink="/cambiar-password" routerLinkActive="active">
            <i class="bi bi-key"></i> Cambiar Contraseña
          </a>
        </div>
      </nav>

      @if (sidebarOpen()) {
        <div class="sidebar-backdrop d-lg-none" (click)="sidebarOpen.set(false)"></div>
      }
      }

      <!-- Columna principal -->
      <div class="flex-grow-1 d-flex flex-column min-vh-100" style="min-width: 0;">
        @if (!embedMode()) {
        <!-- Topbar INTEGRA -->
        <header class="topbar d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div class="d-flex align-items-center gap-2">
            <button class="btn btn-primary d-lg-none shadow-sm d-flex align-items-center justify-content-center"
                    type="button"
                    (click)="sidebarOpen.set(!sidebarOpen())"
                    aria-label="Abrir menú"
                    style="width: 40px; height: 40px; border-radius: 10px; padding: 0;">
              <i class="bi bi-list fs-4"></i>
            </button>
            <span class="d-lg-none fw-bold fs-6 text-truncate" style="color: #1E3A8A; max-width: 170px;">
              Control de Personal
            </span>
          </div>

          <div class="d-flex flex-column align-items-end" style="gap: 5px;">
            <div class="d-flex align-items-center gap-2 flex-wrap justify-content-end">
              <button type="button" class="btn-theme-toggle" (click)="toggleTheme()"
                      title="Cambiar entre modo día y modo noche">
                <i class="bi" [ngClass]="theme() === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'"></i>
                <span class="d-none d-sm-inline">{{ theme() === 'dark' ? 'Día' : 'Noche' }}</span>
              </button>

              <span class="user-chip">
                <span class="avatar">{{ inicialUsuario() }}</span>
                <span class="d-none d-sm-inline fw-semibold">{{ nombreVisible() }}</span>
                <span class="badge ms-1" style="background-color: #EFF6FF; color: #1D4ED8; border: 1px solid #BFDBFE;">
                  {{ rolVisible() }}
                </span>
              </span>

              <a routerLink="/cambiar-password"
                 class="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                 style="border-radius: 999px; font-size: 12.5px; font-weight: 600; padding: 5px 12px;">
                <i class="bi bi-key"></i>
                <span class="d-none d-sm-inline">Cambiar contraseña</span>
              </a>

              <button type="button" class="btn-logout" (click)="auth.logout()">
                <i class="bi bi-box-arrow-right"></i>
                <span class="d-none d-sm-inline">Cerrar sesión</span>
              </button>
            </div>

            <div style="padding-right: 6px;">
              @if (auth.isGestor() && auth.regionales().length > 0) {
                <div class="d-inline-flex align-items-center gap-1">
                  <i class="bi bi-geo-alt-fill text-danger fs-6"></i>
                  <select class="form-select form-select-sm fw-bold text-primary border-primary-subtle"
                          style="width: auto; font-size: 12.5px; border-radius: 999px; padding-right: 28px;"
                          [ngModel]="auth.activeRegionalId()"
                          (ngModelChange)="onChangeRegional($event)">
                    @for (r of auth.regionales(); track r.id) {
                      <option [ngValue]="r.id">{{ r.nombre }}</option>
                    }
                  </select>
                </div>
              } @else {
                <span class="regional-label" style="font-size: 13.5px; font-weight: 700; color: #1E3A8A; letter-spacing: 0.3px;">
                  <i class="bi bi-geo-alt-fill text-danger me-1 fs-6"></i>{{ auth.activeRegional().nombre }}
                </span>
              }
            </div>
          </div>
        </header>
        }

        <!-- Contenido + Botón Volver atrás -->
        <main class="flex-grow-1 d-flex flex-column" [class.p-4]="!embedMode()" [class.p-3]="embedMode()">
          <div class="flex-grow-1">
            <router-outlet></router-outlet>
          </div>

          @if (!embedMode()) {
          <div class="mt-auto pt-4 pb-1 d-flex justify-content-start align-items-center">
            <button type="button"
                    (click)="volverAtras()"
                    class="btn btn-dark d-inline-flex align-items-center shadow-sm px-3 py-2"
                    style="border-radius: 8px; font-weight: 600; font-size: 13px; background-color: #0d2847; border: none;">
              <i class="bi bi-arrow-left-circle me-2 fs-6"></i> Volver atrás
            </button>
          </div>
          }
        </main>

        @if (!embedMode()) {
        <!-- Footer institucional -->
        <footer class="mt-auto py-3 px-4 border-top bg-white d-flex justify-content-between align-items-center flex-wrap gap-2"
                style="border-color: #e2e8f0 !important;">
          <div class="text-muted small">
            &copy; {{ anioActual }} Caja de Salud de Caminos y R.A. — Sistema de Control de Personal
          </div>
          <div class="d-flex align-items-center gap-3">
            <img src="LOGO IT 18.jpg" alt="Sistemas La Paz"
                 style="height: 38px; width: auto; max-width: 130px; object-fit: contain;">
            <div class="text-end" style="line-height: 1.25;">
              <span class="d-block fw-semibold text-secondary" style="font-size: 11px;">
                Desarrollado por Rosalia Farivel Huayhua M.
              </span>
              <span class="d-block text-muted" style="font-size: 10.5px;">
                Sistemas La Paz — Pasante de Sistemas
              </span>
            </div>
          </div>
        </footer>
        }
      </div>
    </div>
  `,
})
export class ShellComponent implements OnInit, OnDestroy {
  anioActual = new Date().getFullYear();
  sidebarOpen = signal(false);
  embedMode = signal(false);
  theme = signal<'light' | 'dark'>((localStorage.getItem('integra_theme') as 'light' | 'dark') || 'light');
  porVencer = signal(0);
  resumen = signal<{ tieneEmpleado: boolean; tieneDiasAsignados: boolean; esConsultor: boolean }>({
    tieneEmpleado: false,
    tieneDiasAsignados: false,
    esConsultor: false,
  });

  private navegacion?: Subscription;
  private readonly messageListener = (event: MessageEvent) => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'integra-theme' && (data.theme === 'dark' || data.theme === 'light')) {
      this.theme.set(data.theme);
      localStorage.setItem('integra_theme', data.theme);
      this.aplicarTheme(data.theme);
    } else if (data.type === 'integra-nav' && typeof data.ruta === 'string') {
      const ruta = data.ruta.replace(/^\/+/, '');
      if (ruta) {
        this.router.navigateByUrl('/' + ruta);
      }
    } else if (data.type === 'integra-logout') {
      this.notifyParent({ type: 'cp-state', loggedIn: false });
      this.auth.logout();
    } else if (data.type === 'integra-regional' && data.regionalId != null) {
      this.onChangeRegional(Number(data.regionalId));
    } else if (data.type === 'integra-request-state') {
      this.emitStateToParent();
    }
  };

  constructor(
    public auth: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private http: HttpClient,
    private location: Location
  ) {}

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    const isEmbed = qp.get('embed') === '1' || window.self !== window.top || sessionStorage.getItem('cp_embed_integra') === '1';
    if (isEmbed) {
      this.embedMode.set(true);
      sessionStorage.setItem('cp_embed_integra', '1');
      document.body.classList.add('embed-integra');
      window.addEventListener('message', this.messageListener);
    }

    const qTheme = qp.get('theme');
    if (qTheme === 'dark' || qTheme === 'light') {
      this.theme.set(qTheme);
      localStorage.setItem('integra_theme', qTheme);
    }

    this.aplicarTheme(this.theme());
    if (this.auth.integrado) {
      this.navegacion = this.router.events.subscribe(event => {
        if (event instanceof NavigationEnd) {
          const ruta = event.urlAfterRedirects.split(/[/?]/)[1];
          this.notifyParent({ type: 'cp-ruta', ruta });
        }
      });
      this.emitStateToParent();
      return;
    }
    this.auth.loadMe().subscribe({
      next: () => {
        this.cargarIndicadores();
        this.emitStateToParent();
      },
      error: () => {
        this.notifyParent({ type: 'cp-state', loggedIn: false });
        this.auth.logout();
      },
    });
  }

  private emitStateToParent(): void {
    if (!this.embedMode() || !this.auth.user()) return;
    this.notifyParent({
      type: 'cp-state',
      loggedIn: true,
      usuario: this.nombreVisible(),
      rol: this.rolVisible(),
      regional: this.auth.activeRegional().nombre,
      isGestor: this.auth.isGestor(),
      regionalId: this.auth.activeRegionalId(),
      regionales: this.auth.isGestor() ? this.auth.regionales() : [],
    });
  }

  private notifyParent(payload: Record<string, unknown>): void {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(payload, window.location.origin);
    }
  }

  ngOnDestroy(): void {
    this.navegacion?.unsubscribe();
    window.removeEventListener('message', this.messageListener);
    document.body.classList.remove('embed-integra');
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

  inicialUsuario(): string {
    return (this.nombreVisible().trim().charAt(0) || 'U').toUpperCase();
  }

  toggleTheme(): void {
    const next = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    localStorage.setItem('integra_theme', next);
    this.aplicarTheme(next);
  }

  private aplicarTheme(t: 'light' | 'dark'): void {
    document.documentElement.setAttribute('data-theme', t);
    document.documentElement.setAttribute('data-bs-theme', t);
  }

  volverAtras(): void {
    this.location.back();
  }

  esRutaPersonal(): boolean {
    return this.router.url.startsWith('/movimientos');
  }

  cargarIndicadores(): void {
    this.http.get<any>(`${API_URL}/mi/resumen`).subscribe((r) => this.resumen.set(r));
    if (!this.auth.isEmpleado()) {
      this.http.get<{ total: number }>(`${API_URL}/contratos/por-vencer/count?dias=30`).subscribe((r) => this.porVencer.set(r.total));
    }
  }

  onChangeRegional(id: number): void {
    this.auth.setActiveRegional(Number(id));
    this.cargarIndicadores();
    this.emitStateToParent();
    const current = this.router.url;
    this.router.navigateByUrl('/home', { skipLocationChange: true }).then(() => {
      this.router.navigateByUrl(current);
    });
  }
}
