import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Asegurado } from '../models/asegurado.model';

/** Alerta clínica mostrada en la cabecera de paciente (doble codificación: color + icono + texto). */
export interface AlertaClinica {
  tipo: 'danger' | 'warning' | 'info';
  icono: string;
  texto: string;
}

/** Paciente activo que viaja con el usuario entre módulos y subpáginas. */
export interface PacienteContexto {
  id: number;
  ci: string;
  nombreCompleto: string;
  edad: number;
  genero: 'M' | 'F';
  grupoSanguineo?: string;
  tipoAsegurado: string;
  estado: string;
  alertas: AlertaClinica[];
  /** Reserva de la que proviene esta atención (si el paciente llegó desde el worklist). */
  reservaId: number | null;
}

/**
 * Mantiene un único paciente "en contexto" para toda la sesión de trabajo.
 * Cualquier módulo (consulta, farmacia, laboratorio…) lo lee para evitar
 * reingreso del CI y mostrar la cabecera de paciente persistente.
 */
@Injectable({ providedIn: 'root' })
export class PacienteContextoService {
  private readonly _paciente = new BehaviorSubject<PacienteContexto | null>(null);

  /** Emite el paciente activo (o null si no hay ninguno). */
  readonly paciente$: Observable<PacienteContexto | null> = this._paciente.asObservable();

  /** Lectura sincrónica del paciente activo. */
  get pacienteActual(): PacienteContexto | null {
    return this._paciente.value;
  }

  /** Establece el paciente activo a partir de un registro del padrón. `reservaId` se pasa cuando la atención parte de una reserva del worklist. */
  establecerDesdeAsegurado(a: Asegurado, reservaId: number | null = null): void {
    this._paciente.next(this.mapear(a, reservaId));
  }

  /** Quita el paciente del contexto (cierre de atención). */
  limpiar(): void {
    this._paciente.next(null);
  }

  private mapear(a: Asegurado, reservaId: number | null): PacienteContexto {
    return {
      id: a.sgr_id,
      ci: a.sgr_ci,
      nombreCompleto: `${a.sgr_apellido_paterno} ${a.sgr_apellido_materno}, ${a.sgr_nombre}`,
      edad: this.calcularEdad(a.sgr_fecha_nacimiento),
      genero: a.sgr_genero,
      grupoSanguineo: a.sgr_grupo_sanguineo,
      tipoAsegurado: a.sgr_tipo_asegurado,
      estado: a.sgr_estado,
      alertas: this.derivarAlertas(a),
      reservaId
    };
  }

  private derivarAlertas(a: Asegurado): AlertaClinica[] {
    const alertas: AlertaClinica[] = [];
    if (a.sgr_estado === 'suspendido') {
      alertas.push({ tipo: 'warning', icono: 'alert-circle-outline', texto: 'Afiliación suspendida' });
    } else if (a.sgr_estado === 'baja') {
      alertas.push({ tipo: 'danger', icono: 'close-circle-outline', texto: 'Sin derechos vigentes' });
    }
    return alertas;
  }

  private calcularEdad(fechaNac: string): number {
    const hoy = new Date();
    const nac = new Date(fechaNac);
    let edad = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
    return edad;
  }
}
