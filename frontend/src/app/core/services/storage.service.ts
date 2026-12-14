import { Injectable } from '@angular/core';

const SESION_KEY = 'integra_sesion';

@Injectable({ providedIn: 'root' })
export class StorageService {

  guardar(clave: string, valor: unknown): void {
    localStorage.setItem(clave, JSON.stringify(valor));
  }

  obtener<T>(clave: string): T | null {
    const datos = localStorage.getItem(clave);
    return datos ? JSON.parse(datos) as T : null;
  }

  eliminar(clave: string): void {
    localStorage.removeItem(clave);
  }

  guardarSesion(sesion: unknown): void {
    this.guardar(SESION_KEY, sesion);
  }

  obtenerSesion<T>(): T | null {
    return this.obtener<T>(SESION_KEY);
  }

  cerrarSesion(): void {
    this.eliminar(SESION_KEY);
    if (localStorage.getItem('cp_jwt_token') || sessionStorage.getItem('cp_integra')) {
      sessionStorage.removeItem('cp_integra');
      localStorage.removeItem('cp_jwt_token');
      localStorage.removeItem('cp_active_regional_id');
      void fetch('/personal-api/auth/logout', { method: 'POST', keepalive: true }).catch(() => undefined);
    }
  }

  haySesion(): boolean {
    return !!this.obtener(SESION_KEY);
  }
}
