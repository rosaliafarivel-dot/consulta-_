import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs';

export interface Regional {
  id: number;
  codigo: string;
  nombre: string;
}

export interface UserSession {
  id: number;
  nombreUsuario: string;
  nombreCompleto: string;
  rol: string;
  idRol: number;
  idRegional: number | null;
  idEmpleado: number | null;
  accesoTotal: boolean;
  esGestor: boolean;
  debeCambiarPassword?: boolean;
  regional?: Regional | null;
}

export const API_URL = '/personal-api';

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly integrado = window.parent !== window;

  sesionIntegra(): { token: string; alcanceDatos?: string; establecimientoOperacion?: { stb_id: number } } | null {
    if (!this.integrado) return null;
    try { return JSON.parse(localStorage.getItem('integra_sesion') || 'null'); }
    catch { return null; }
  }

  private tokenKey = 'cp_jwt_token';
  private regKey = 'cp_active_regional_id';

  token = signal<string | null>(this.integrado ? null : localStorage.getItem(this.tokenKey));
  user = signal<UserSession | null>(null);
  regionales = signal<Regional[]>([]);
  activeRegionalId = signal<number>(Number(localStorage.getItem(this.regKey) || 1));

  isAuthenticated = computed(() => !!this.token());
  isGestor = computed(() => !!this.user()?.esGestor);
  isSupervisor = computed(() => (this.user()?.rol || '').toLowerCase() === 'supervisor');
  isAdmin = computed(() => ['administrador', 'super administrador'].includes((this.user()?.rol || '').toLowerCase()));
  isRRHH = computed(() => ['recursos humanos', 'rrhh'].includes((this.user()?.rol || '').toLowerCase()));
  isEmpleado = computed(() => !!this.user() && !this.isAdmin() && !this.isRRHH() && !this.isSupervisor());
  canEdit = computed(() => this.isAdmin() || this.isRRHH());

  activeRegional = computed(() => {
    const id = this.activeRegionalId();
    return this.regionales().find((r) => r.id === id) || this.user()?.regional || { id: 1, codigo: 'LA_PAZ', nombre: 'La Paz' };
  });

  constructor(private http: HttpClient, private router: Router) {
    window.addEventListener('storage', event => {
      if (this.integrado) {
        if (event.key === 'integra_sesion') location.reload();
        return;
      }
      if (event.key === this.tokenKey && event.newValue !== this.token()) {
        this.user.set(null);
        this.token.set(event.newValue);
        this.router.navigate(['/login']);
      }
    });
  }

  getToken(): string | null {
    return this.token();
  }

  login(usuario: string, password: string) {
    return this.http.post<{ token: string; user: UserSession }>(`${API_URL}/auth/login`, { usuario, password }).pipe(
      tap((res) => {
        localStorage.setItem(this.tokenKey, res.token);
        this.token.set(res.token);
        this.user.set(res.user);
        const regId = res.user.idRegional || 1;
        this.activeRegionalId.set(regId);
        localStorage.setItem(this.regKey, String(regId));
      })
    );
  }

  loadMe() {
    return this.http.get<{ user: UserSession; regionales: Regional[] }>(`${API_URL}/auth/me`).pipe(
      tap((res) => {
        this.user.set(res.user);
        this.regionales.set(res.regionales);
        if (this.integrado && res.user.idRegional) {
          this.activeRegionalId.set(res.user.idRegional);
        } else if (!localStorage.getItem(this.regKey) && res.user.idRegional) {
          this.setActiveRegional(res.user.idRegional);
        }
      })
    );
  }

  setActiveRegional(id: number) {
    this.activeRegionalId.set(id);
    localStorage.setItem(this.regKey, String(id));
  }

  logout() {
    if (this.integrado) {
      window.parent.postMessage({ type: 'cp-error', mensaje: 'Vuelva a abrir Control de personal desde Recursos Humanos.' }, location.origin);
      return;
    }
    this.http.post(API_URL + '/auth/logout', {}).subscribe({ error: () => undefined });
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.regKey);
    this.token.set(null);
    this.user.set(null);
    this.router.navigate(['/login']);
  }
}
