import { Injectable, Injector } from '@angular/core';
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
import { Router } from '@angular/router';
import { PacienteContextoService } from '../services/paciente-contexto.service';

const RECURSOS_FICHAJE = new Set([
  'reservas', 'personas', 'planificaciones', 'medicos', 'especialidades', 'consultorios',
  'ausencias', 'establecimientos', 'usuarios', 'diagnosticos', 'notas-consulta', 'fichas',
  'medicamentos', 'prescripciones', 'interconsultas', 'laboratorio', 'vacunacion', 'odontologia',
]);

/**
 * Adjunta el JWT a las peticiones dirigidas al backend propio (environment.apiUrl)
 * y cierra sesión automáticamente si el backend responde 401 (token inválido/expirado).
 * También cubre `/dicomweb` y enruta recursos institucionales de `/fichaje/*`.
 */
@Injectable()
export class JwtInterceptor implements HttpInterceptor {

  constructor(private authService: AuthService, private injector: Injector) {}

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

    return next.handle(this.recursoFichaje(peticion)).pipe(
      catchError(error => {
        if (error?.status === 401 && sesion?.token && sesion.token === this.authService.obtenerSesion()?.token) {
          this.authService.salirAlLogin();
        }
        return throwError(() => error);
      })
    );
  }

  private recursoFichaje(req: HttpRequest<unknown>): HttpRequest<unknown> {
    const base = environment.apiUrl + '/';
    if (!req.url.startsWith(base)) return req;
    const recurso = req.url.slice(base.length);
    if (!RECURSOS_FICHAJE.has(recurso.split(/[/?]/)[0])) return req;
    if (recurso.startsWith('usuarios/') || recurso.split('?')[0] === 'establecimientos') return req;
    const router = this.injector.get(Router);
    const destino = router.getCurrentNavigation()?.finalUrl?.toString() ?? router.url;
    const seccion = /^(?:\/consulta-externa)?\/fichaje\/([^/?#]+)/.exec(destino)?.[1];
    if (!seccion || seccion === 'llamados') return req;
    const ordenClinica = req.method === 'POST' && seccion === 'consultorios' &&
      /^(prescripciones|interconsultas|laboratorio\/solicitudes)$/.test(recurso);
    const body = ordenClinica ? {
      ...(req.body as object),
      fichajeReservaId: this.injector.get(PacienteContextoService).pacienteActual?.reservaId
    } : req.body;
    return req.clone({ url: `${base}fichaje/institucional/${seccion}/${recurso}`, body });
  }
}
