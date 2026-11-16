import { TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpClient } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { JwtInterceptor } from './jwt.interceptor';

describe('JwtInterceptor: aislamiento y renovación de sesiones', () => {
  let http: HttpClient;
  let controlador: HttpTestingController;
  let tokenInstitucional: string | null;
  let auth: { obtenerSesion: jasmine.Spy; cerrarSesion: jasmine.Spy };
  let router: { navigate: jasmine.Spy };
  const portalKey = 'integra_portal_empleador';
  const portalUrl = `${environment.apiUrl}/portal-empleador/empresas/1/mis-declaraciones`;
  const internoUrl = `${environment.apiUrl}/cotizaciones/gestion-planillas/sesion`;
  const guardarPortal = (token: string) => sessionStorage.setItem(portalKey, JSON.stringify({ token }));
  const sinAcceso = (req: ReturnType<HttpTestingController['expectOne']>) =>
    req.flush({}, { status: 401, statusText: 'Unauthorized' });

  beforeEach(() => {
    tokenInstitucional = 'institucional';
    auth = {
      obtenerSesion: jasmine.createSpy().and.callFake(() => tokenInstitucional ? { token: tokenInstitucional } : null),
      cerrarSesion: jasmine.createSpy().and.callFake(() => { tokenInstitucional = null; })
    };
    router = { navigate: jasmine.createSpy() };
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: AuthService, useValue: auth }, { provide: Router, useValue: router },
        { provide: HTTP_INTERCEPTORS, useClass: JwtInterceptor, multi: true }
      ]
    });
    http = TestBed.inject(HttpClient);
    controlador = TestBed.inject(HttpTestingController);
    sessionStorage.removeItem(portalKey);
  });

  afterEach(() => { controlador.verify(); sessionStorage.removeItem(portalKey); });

  it('envía exclusivamente la sesión patronal al portal', () => {
    guardarPortal('patronal');
    http.get(portalUrl).subscribe();
    const req = controlador.expectOne(portalUrl);
    expect(req.request.headers.get('Authorization')).toBe('Bearer patronal');
    req.flush({});
  });

  it('un 401 patronal vigente borra solo la sesión patronal y notifica una vez', () => {
    guardarPortal('patronal');
    const evento = spyOn(window, 'dispatchEvent').and.callThrough();
    http.get(portalUrl).subscribe({ error: () => undefined });
    http.get(portalUrl).subscribe({ error: () => undefined });
    const reqs = controlador.match(portalUrl);
    reqs.forEach(sinAcceso);
    expect(sessionStorage.getItem(portalKey)).toBeNull();
    expect(auth.cerrarSesion).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(evento).toHaveBeenCalledTimes(1);
  });

  it('un 401 atrasado no elimina una sesión patronal renovada', () => {
    guardarPortal('anterior');
    http.get(portalUrl).subscribe({ error: () => undefined });
    const req = controlador.expectOne(portalUrl);
    guardarPortal('renovada');
    const evento = spyOn(window, 'dispatchEvent');
    sinAcceso(req);
    expect(JSON.parse(sessionStorage.getItem(portalKey)!).token).toBe('renovada');
    expect(evento).not.toHaveBeenCalled();
  });

  it('un 401 atrasado no cierra la sesión institucional renovada', () => {
    http.get(internoUrl).subscribe({ error: () => undefined });
    const req = controlador.expectOne(internoUrl);
    tokenInstitucional = 'renovada';
    sinAcceso(req);
    expect(auth.cerrarSesion).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('un 401 de la sesión institucional vigente sí cierra sesión', () => {
    http.get(internoUrl).subscribe({ error: () => undefined });
    sinAcceso(controlador.expectOne(internoUrl));
    expect(auth.cerrarSesion).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('no adjunta credenciales a rutas que solo comparten el prefijo de la API', () => {
    const url = `${environment.apiUrl}-externa/datos`;
    http.get(url).subscribe();
    const req = controlador.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    req.flush({});
  });

  it('no adjunta credenciales al login patronal con parámetros de consulta', () => {
    guardarPortal('anterior');
    const url = `${environment.apiUrl}/portal-empleador/auth?origen=portal`;
    http.post(url, {}).subscribe({ error: () => undefined });
    const req = controlador.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBeFalse();
    sinAcceso(req);
    expect(sessionStorage.getItem(portalKey)).not.toBeNull();
  });
});
