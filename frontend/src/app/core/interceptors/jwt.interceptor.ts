import { Injectable } from '@angular/core';
import {
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';

/**
 * Adjunta el JWT a las peticiones dirigidas al backend propio (environment.apiUrl)
 * y cierra sesión automáticamente si el backend responde 401 (token inválido/expirado).
 * También cubre `/dicomweb`: aunque es una ruta DICOMweb "externa" por convención,
 * la propia UI de INTEGRA la consume (bitácora de Interoperabilidad → PACS/DICOM)
 * y esas rutas exigen authJwt en el backend igual que `/api`.
 */
@Injectable()
export class JwtInterceptor implements HttpInterceptor {

  constructor(private authService: AuthService) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const ruta = req.url.split(/[?#]/, 1)[0];
    const api = environment.apiUrl.replace(/\/$/, '');
    const pertenece = (base: string) => ruta === base || ruta.startsWith(`${base}/`);

    if (req.method === 'POST' && ruta === `${api}/auth/login`) {
      return next.handle(req);
    }
    if (pertenece(`${api}/verificar/documento`)) return next.handle(req);
    if (!pertenece(api) && !pertenece('/dicomweb')) {
      return next.handle(req);
    }

    if (pertenece(`${api}/portal-empleador`)) {
      const tokenActual = (): string | undefined => {
        try { return JSON.parse(sessionStorage.getItem('integra_portal_empleador') || 'null')?.token; }
        catch { return undefined; }
      };
      const esLogin = ruta === `${api}/portal-empleador/auth` || ruta === `${api}/portal-empleador/accesos-demo/auth`;
      const token = tokenActual();
      const peticionPortal = token && !esLogin ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
      // Una sesión patronal no cierra ni sustituye la sesión institucional de otra pestaña.
      return next.handle(peticionPortal).pipe(catchError(error => {
        if (error?.status === 401 && !esLogin && token && tokenActual() === token) {
          sessionStorage.removeItem('integra_portal_empleador');
          window.dispatchEvent(new Event('portal-sesion-expirada'));
        }
        return throwError(() => error);
      }));
    }

    const sesion = this.authService.obtenerSesion();
    const sedeOperacion = this.authService.obtenerEstablecimientoOperacion()?.stb_id;
    const cabeceras: Record<string, string> = sesion ? { Authorization: `Bearer ${sesion.token}` } : {};
    if (sesion?.alcanceDatos === 'global_local' && sedeOperacion && sedeOperacion > 0) {
      cabeceras['X-Integra-Sede-Operacion'] = String(sedeOperacion);
    }
    const peticion = sesion
      ? req.clone({ setHeaders: cabeceras })
      : req;

    return next.handle(peticion).pipe(
      catchError(error => {
        if (error?.status === 401 && sesion?.token && sesion.token === this.authService.obtenerSesion()?.token) {
          this.authService.salirAlLogin();
        }
        return throwError(() => error);
      })
    );
  }
}
