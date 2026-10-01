import { Injectable } from '@angular/core';
import {
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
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

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    if (!req.url.startsWith(environment.apiUrl) && !req.url.startsWith('/dicomweb')) {
      return next.handle(req);
    }

    const sesion = this.authService.obtenerSesion();
    const peticion = sesion
      ? req.clone({ setHeaders: { Authorization: `Bearer ${sesion.token}` } })
      : req;

    return next.handle(peticion).pipe(
      catchError(error => {
        if (error?.status === 401) {
          this.authService.cerrarSesion();
          this.router.navigate(['/login']);
        }
        return throwError(() => error);
      })
    );
  }
}
