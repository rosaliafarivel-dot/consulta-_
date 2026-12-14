import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../core/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="login-page" [class.dark-page]="theme() === 'dark'" [class.embed-page]="embedMode()">
      @if (!embedMode()) {
      <button type="button" class="btn-theme-login" (click)="toggleTheme()" title="Cambiar modo día/noche">
        <i class="bi" [class.bi-moon-stars-fill]="theme() === 'light'" [class.bi-sun-fill]="theme() === 'dark'"></i>
        <span>{{ theme() === 'dark' ? 'Día' : 'Noche' }}</span>
      </button>
      }

      <div class="login-card">
        <img src="logo-control-personal.png" alt="Control de Personal — Caja de Salud de Caminos" />

        @if (error()) {
          <div class="alert alert-danger py-2 small">{{ error() }}</div>
        }

        <form (ngSubmit)="submit()">
          <div class="mb-3">
            <label class="form-label">Usuario</label>
            <input type="text" class="form-control" [(ngModel)]="usuario" name="usuario" required autofocus />
          </div>
          <div class="mb-3">
            <label class="form-label" for="password">Contraseña</label>
            <div class="input-group">
              <input
                [type]="showPass ? 'text' : 'password'"
                id="password"
                name="password"
                class="form-control"
                [(ngModel)]="password"
                required
                autocomplete="current-password"
              />
              <button
                class="btn btn-toggle-pw"
                type="button"
                (click)="showPass = !showPass"
                title="Mostrar u ocultar contraseña"
              >
                <i class="bi" [class.bi-eye]="!showPass" [class.bi-eye-slash]="showPass"></i>
              </button>
            </div>
          </div>
          <button type="submit" class="btn btn-login text-white w-100" [disabled]="loading()">
            {{ loading() ? 'Ingresando...' : 'Ingresar' }}
          </button>
        </form>
      </div>
    </div>
  `,
  styles: [`
    .login-page {
      background: radial-gradient(circle at top, #1E3A8A 0%, #0F172A 100%);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1rem;
    }
    .login-page.dark-page {
      background: radial-gradient(circle at top, #0F172A 0%, #020617 100%);
    }
    .login-card {
      background: #ffffff;
      border-radius: 18px;
      padding: 2.5rem;
      width: 100%;
      max-width: 390px;
      box-shadow: 0 20px 40px rgba(15, 23, 42, 0.45);
      border: 1px solid rgba(255, 255, 255, 0.15);
    }
    .dark-page .login-card {
      background: #111827;
      color: #F1F5F9;
      border-color: #1F2937;
    }
    .login-card img {
      display: block;
      max-width: 170px;
      height: auto;
      margin: 0 auto 1.5rem;
    }
    .btn-login {
      background: #2563EB;
      border: none;
      font-weight: 600;
      border-radius: 8px;
      padding: 0.65rem 1rem;
      box-shadow: 0 2px 6px rgba(37, 99, 235, 0.3);
      transition: all 0.15s ease-in-out;
    }
    .btn-login:hover {
      background: #1D4ED8;
      box-shadow: 0 4px 10px rgba(29, 78, 216, 0.4);
      transform: translateY(-1px);
    }
    .btn-toggle-pw {
      border: 1px solid #ced4da;
      border-left: none;
      background: #fff;
      color: #64748b;
      padding: 0.375rem 0.75rem;
    }
    .dark-page .form-control {
      background: #0F172A;
      border-color: #334155;
      color: #F1F5F9;
    }
    .dark-page .btn-toggle-pw {
      background: #0F172A;
      border-color: #334155;
      color: #94A3B8;
    }
    .btn-theme-login {
      position: fixed;
      top: 16px;
      right: 16px;
      z-index: 10;
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.4rem 0.85rem;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(255, 255, 255, 0.14);
      color: #ffffff;
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
      backdrop-filter: blur(6px);
    }
    .login-page.embed-page {
      background: #F8F5F1;
    }
    .login-page.embed-page.dark-page {
      background: #1A1511;
    }
    .login-page.embed-page .login-card {
      background: #FFFFFF;
      border-color: #E3DCD3;
      box-shadow: 0 12px 32px rgba(35, 28, 22, 0.10);
    }
    .login-page.embed-page.dark-page .login-card {
      background: #231C16;
      border-color: #463B31;
      color: #F5EFE8;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
    }
    .login-page.embed-page .btn-login {
      background: #ED7900;
      box-shadow: 0 2px 8px rgba(237, 121, 0, 0.35);
    }
    .login-page.embed-page .btn-login:hover {
      background: #BC5700;
      box-shadow: 0 4px 12px rgba(188, 87, 0, 0.4);
    }
    .login-page.embed-page.dark-page .form-control,
    .login-page.embed-page.dark-page .btn-toggle-pw {
      background: #1A1511;
      border-color: #463B31;
      color: #F5EFE8;
    }
  `],
})
export class LoginComponent implements OnInit, OnDestroy {
  usuario = '';
  password = '';
  showPass = false;
  loading = signal(false);
  error = signal('');
  theme = signal<'light' | 'dark'>('light');
  embedMode = signal(false);

  private readonly messageListener = (event: MessageEvent) => {
    if (event.origin !== window.location.origin || event.source !== window.parent) return;
    const data = event.data;
    if (data?.type === 'integra-theme' && (data.theme === 'dark' || data.theme === 'light')) {
      localStorage.setItem('integra_theme', data.theme);
      this.applyTheme(data.theme);
    }
  };

  constructor(private auth: AuthService, private router: Router, private route: ActivatedRoute) {}

  ngOnInit(): void {
    const qp = this.route.snapshot.queryParamMap;
    const isEmbed = qp.get('embed') === '1' || window.self !== window.top || sessionStorage.getItem('cp_embed_integra') === '1';
    if (isEmbed) {
      this.embedMode.set(true);
      sessionStorage.setItem('cp_embed_integra', '1');
      document.body.classList.add('embed-integra');
      window.addEventListener('message', this.messageListener);
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'cp-state', loggedIn: false }, window.location.origin);
      }
    }
    const qTheme = qp.get('theme');
    const saved = (qTheme === 'dark' || qTheme === 'light')
      ? qTheme
      : ((localStorage.getItem('integra_theme') as 'light' | 'dark') || 'light');
    if (qTheme === 'dark' || qTheme === 'light') {
      localStorage.setItem('integra_theme', qTheme);
    }
    this.applyTheme(saved);
  }

  ngOnDestroy(): void {
    window.removeEventListener('message', this.messageListener);
  }

  toggleTheme(): void {
    const next = this.theme() === 'dark' ? 'light' : 'dark';
    localStorage.setItem('integra_theme', next);
    this.applyTheme(next);
  }

  private applyTheme(t: 'light' | 'dark'): void {
    this.theme.set(t);
    document.documentElement.setAttribute('data-theme', t);
    document.documentElement.setAttribute('data-bs-theme', t);
  }

  submit(): void {
    this.error.set('');
    this.loading.set(true);
    this.auth.login(this.usuario, this.password).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.router.navigate([res?.user?.debeCambiarPassword ? '/cambiar-password' : '/home']);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.error?.error || 'Usuario o contraseña incorrectos.');
      },
    });
  }
}
