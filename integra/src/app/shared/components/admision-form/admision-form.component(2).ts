import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Asegurado } from '../../../core/models/asegurado.model';
import { AseguradoService } from '../../../core/services/asegurado.service';

/**
 * Formulario compartido de búsqueda + admisión de un asegurado por CI.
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
  @Output() admitido = new EventEmitter<Asegurado>();

  ci = '';
  buscando = false;
  asegurado: Asegurado | null = null;
  noEncontrado = false;
  yaAdmitido = false;

  constructor(private aseguradoService: AseguradoService) {}

  buscar(): void {
    if (!this.ci.trim()) return;
    this.buscando = true;
    this.asegurado = null;
    this.noEncontrado = false;
    this.yaAdmitido = false;

    this.aseguradoService.buscarPorCi(this.ci.trim()).subscribe(resultado => {
      this.buscando = false;
      if (resultado) {
        this.asegurado = resultado;
      } else {
        this.noEncontrado = true;
      }
    });
  }

  admitir(): void {
    if (!this.asegurado) return;
    this.yaAdmitido = true;
    this.admitido.emit(this.asegurado);
  }

  nueva(): void {
    this.ci = '';
    this.asegurado = null;
    this.noEncontrado = false;
    this.yaAdmitido = false;
  }

  nombreCompleto(a: Asegurado): string {
    return `${a.sgr_apellido_paterno} ${a.sgr_apellido_materno}, ${a.sgr_nombre}`;
  }

  colorEstado(estado: string): string {
    const mapa: Record<string, string> = { activo: 'success', suspendido: 'warning', baja: 'danger' };
    return mapa[estado] ?? 'medium';
  }

  edadAsegurado(fechaNac: string): number {
    const hoy = new Date();
    const nac = new Date(fechaNac);
    let edad = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
    return edad;
  }
}
