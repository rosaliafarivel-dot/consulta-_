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
    if (req.method === 'POST' && req.url === `${environment.apiUrl}/auth/login`) {
      return next.handle(req);
    }
    if (!req.url.startsWith(environment.apiUrl) && !req.url.startsWith('/dicomweb')) {
      return next.handle(req);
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
