import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { API_URL, AuthService } from './auth.service';

export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  if (!req.url.startsWith(API_URL + '/')) return next(req);
  if (auth.integrado) {
    const sesion = auth.sesionIntegra();
    if (!sesion?.token) return next(req);
    const setHeaders: Record<string, string> = { Authorization: 'Integra ' + sesion.token };
    const sede = sesion.establecimientoOperacion?.stb_id;
    if (sesion.alcanceDatos === 'global_local' && sede) setHeaders['X-Integra-Sede-Operacion'] = String(sede);
    return next(req.clone({ setHeaders }));
  }
  const token = auth.getToken();
  const regId = auth.activeRegionalId();

  if (token) {
    req = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
        'x-regional-id': String(regId),
      },
    });
  }
  return next(req);
};
