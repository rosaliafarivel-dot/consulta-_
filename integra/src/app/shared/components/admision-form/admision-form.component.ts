import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Paciente } from '../../../core/models/persona.model';
import { PadronService } from '../../../core/services/padron.service';

/**
 * Formulario compartido de búsqueda + admisión de un paciente por documento.
 * No decide qué pasa tras admitir — el padre escucha (admitido) y navega o
 * crea el registro de dominio que corresponda (consulta externa, emergencias...).
 */
@Component({
  standalone: false,
  selector: 'app-admision-form',
  templateUrl: './admision-form.component.html',
  styleUrls: ['./admision-form.component.scss']
})
export class AdmisionFormComponent {
  @Input() textoBotonAdmitir = 'Admitir paciente';
  @Output() admitido = new EventEmitter<Paciente>();

  ci = '';
  buscando = false;
  paciente: Paciente | null = null;
  noEncontrado = false;
  yaAdmitido = false;

  constructor(private padron: PadronService) {}

  buscar(): void {
    if (!this.ci.trim()) return;
    this.buscando = true;
    this.paciente = null;
    this.noEncontrado = false;
    this.yaAdmitido = false;

    this.padron.buscarPorDocumento(this.ci.trim()).subscribe({
      next: resultado => {
        this.buscando = false;
        if (resultado) {
          this.paciente = resultado;
        } else {
          this.noEncontrado = true;
        }
      },
      error: () => {
        this.buscando = false;
        this.noEncontrado = true;
      }
    });
  }

  admitir(): void {
    if (!this.paciente) return;
    this.yaAdmitido = true;
    this.admitido.emit(this.paciente);
  }

  nueva(): void {
    this.ci = '';
    this.paciente = null;
    this.noEncontrado = false;
    this.yaAdmitido = false;
  }

  /** Solo la afiliación bloquea la atención; la identidad observada advierte. */
  colorDerechos(p: Paciente): string {
    return p.derechos.vigente ? 'success' : 'danger';
  }

  rolLegible(p: Paciente): string {
    if (p.rol === 'TITULAR') return 'Titular';
    if (p.rol === 'BENEFICIARIO') return 'Beneficiario';
    return 'Sin afiliación';
  }
}
