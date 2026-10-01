import { Component } from '@angular/core';
import { Observable } from 'rxjs';
import { PacienteContexto, PacienteContextoService } from '../../../core/services/paciente-contexto.service';

/**
 * Banda de identidad de paciente que permanece visible mientras haya un
 * paciente en contexto. Estándar de seguridad clínica: previene el error
 * de "paciente equivocado" al mantener identidad y alertas siempre a la vista.
 */
@Component({
  standalone: false,
  selector: 'app-patient-header',
  templateUrl: './patient-header.component.html',
  styleUrls: ['./patient-header.component.scss']
})
export class PatientHeaderComponent {
  paciente$: Observable<PacienteContexto | null>;

  constructor(private contexto: PacienteContextoService) {
    this.paciente$ = this.contexto.paciente$;
  }

  /** Etiqueta de condición: titular o beneficiario (con su parentesco). */
  condicion(p: PacienteContexto): string {
    if (p.rol === 'BENEFICIARIO') {
      return p.parentesco ? `Beneficiario (${p.parentesco.toLowerCase()})` : 'Beneficiario';
    }
    return p.rol === 'TITULAR' ? 'Titular' : 'Sin afiliación';
  }

  cerrar(): void {
    this.contexto.limpiar();
  }
}
