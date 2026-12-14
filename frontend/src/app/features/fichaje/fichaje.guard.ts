import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { FichajeService } from './fichaje.service';
import { PadronService } from '../../core/services/padron.service';
import { PacienteContextoService } from '../../core/services/paciente-contexto.service';

export const fichajeGuard: CanActivateChildFn = (_ruta, estado) => {
  const router = inject(Router);
  const clinica = estado.url.startsWith('/consulta-externa/fichaje/');
  const destino = (clinica ? estado.url.slice('/consulta-externa'.length) : estado.url).split(/[?#]/)[0].replace(/\/+$/, '');
  const inicio = router.parseUrl(clinica ? '/consulta-externa/dashboard' : '/landing');
  return inject(FichajeService).accesos().pipe(
    map(menus => {
      if (menus.some(m => destino === m.mns_ruta || destino.startsWith(m.mns_ruta + '/'))) return true;
      return !clinica && menus.length ? router.parseUrl(menus[0].mns_ruta) : inicio;
    }),
    catchError(() => of(inicio))
  );
};

export const fichajePacienteGuard: CanActivateFn = (ruta) => {
  const seccion = ruta.data['cola'] as 'signos-vitales' | 'consultorios';
  const id = Number(ruta.paramMap.get('id'));
  const redirigir = inject(Router).parseUrl(`/consulta-externa/fichaje/${seccion}`);
  const fichaje = inject(FichajeService);
  const padron = inject(PadronService);
  const contexto = inject(PacienteContextoService);
  return fichaje.cola(seccion).pipe(
    switchMap(turnos => {
      const turno = turnos.find(t => t.id === id);
      if (!turno || (seccion === 'consultorios' && turno.fichajeEstado !== 'EN_CONSULTA') ||
        (seccion === 'signos-vitales' && turno.fichajeEstado === 'ESPERA_CONSULTORIO')) return of(redirigir);
      return padron.obtenerPaciente(turno.personaId).pipe(
        tap(paciente => contexto.establecerDesdePaciente(paciente, id, turno.especialidad.codigo, turno.fecha.slice(0, 10))),
        map(() => true)
      );
    }),
    catchError(() => of(redirigir))
  );
};
