import { Injectable } from '@angular/core';
import { CanActivate, Router } from '@angular/router';
import { PacienteContextoService } from '../services/paciente-contexto.service';

/**
 * Bloquea el acceso a subpáginas de atención (signos vitales, consulta,
 * prescripción) que dependen de un paciente admitido. Sin paciente en
 * contexto, redirige a /consulta-externa/admision para admitirlo primero.
 */
@Injectable({ providedIn: 'root' })
export class PacienteEnContextoGuard implements CanActivate {

  constructor(
    private pacienteContexto: PacienteContextoService,
    private router: Router
  ) {}

  canActivate(): boolean {
    if (this.pacienteContexto.pacienteActual) {
      return true;
    }
    this.router.navigate(['/consulta-externa/admision']);
    return false;
  }
}
