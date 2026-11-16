import { Pipe, PipeTransform } from '@angular/core';
import { PacienteObservacion, PacienteTriaje } from '../../core/services/emergencia.service';

function normalizar(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

@Pipe({ name: 'filtrarPacientesEmergencias', standalone: false })
export class FiltrarPacientesEmergenciasPipe implements PipeTransform {
  transform<T extends PacienteTriaje | PacienteObservacion>(pacientes: T[], filtro: string, estado = 'todos'): T[] {
    const palabras = normalizar(filtro).split(/\s+/).filter(Boolean);
    return pacientes.filter(paciente => {
      if (estado !== 'todos' && paciente.estado !== estado) return false;
      if (!palabras.length) return true;
      const datos = 'cama' in paciente
        ? [paciente.cama, paciente.diagnostico, paciente.medico]
        : [paciente.motivo];
      const texto = normalizar([paciente.nombre, paciente.ci, ...datos].join(' '));
      return palabras.every(palabra => texto.includes(palabra));
    });
  }
}
