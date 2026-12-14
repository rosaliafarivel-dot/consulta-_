import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { Paciente, RolAfiliado } from '../models/persona.model';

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
  /**
   * En años cumplidos `edad` no sirve para lactantes; quien necesite meses
   * (antropometría, percentiles OMS) parte de esta fecha.
   */
  fechaNacimiento: string;
  genero: 'M' | 'F';
  grupoSanguineo?: string;
  /** TITULAR o BENEFICIARIO — se deriva de la afiliación, ya no es un campo del padrón. */
  rol: RolAfiliado | null;
  parentesco?: string | null;
  /** ¿Se le puede atender? Es distinto de estar validado ante la ASUSS. */
  derechosVigentes: boolean;
  enCesantia?: boolean;
  cesantiaHasta?: string | null;
  matricula?: string | null;
  alertas: AlertaClinica[];
  /** Reserva de la que proviene esta atención (si el paciente llegó desde el worklist). */
  reservaId: number | null;
  /** Especialidad actual de atención cuando proviene de Admisión o Worklist. */
  especialidadId?: number | null;
  /** Última nota de consulta médica guardada en esta sesión de atención. */
  notaConsultaId?: number | null;
  /** Diagnóstico CIE-10 registrado en la consulta médica actual para heredar en Prescripción. */
  diagnosticoId?: number | null;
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
  establecerDesdePaciente(p: Paciente, reservaId: number | null = null, especialidadId: number | null = null): void {
    this._paciente.next(this.mapear(p, reservaId, especialidadId));
  }

  /** Actualiza datos vinculados a la atención médica en curso sin perder al asegurado en contexto. */
  actualizarAtencion(parcial: { notaConsultaId?: number | null; diagnosticoId?: number | null }): void {
    const actual = this._paciente.value;
    if (!actual) return;
    this._paciente.next({
      ...actual,
      ...parcial,
    });
  }

  /** Quita el paciente del contexto (cierre de atención). */
  limpiar(): void {
    this._paciente.next(null);
  }

  private mapear(p: Paciente, reservaId: number | null, especialidadId: number | null = null): PacienteContexto {
    return {
      id: p.id,
      ci: p.numeroDocumento ?? 'S/D',
      nombreCompleto: p.nombreCompleto,
      edad: p.edad,
      fechaNacimiento: p.fechaNacimiento,
      genero: p.sexo,
      grupoSanguineo: p.grupoSanguineo ?? undefined,
      rol: p.rol,
      parentesco: p.parentesco ?? null,
      derechosVigentes: p.derechos.vigente,
      enCesantia: Boolean(p.derechos.enCesantia),
      cesantiaHasta: p.derechos.cesantiaHasta ?? null,
      matricula: p.matricula ?? null,
      alertas: this.derivarAlertas(p),
      reservaId,
      especialidadId
    };
  }

  /**
   * La identidad no validada ADVIERTE pero no bloquea la atención: solo la
   * afiliación decide los derechos. Ver `derechos` en persona.model.ts.
   */
  private derivarAlertas(p: Paciente): AlertaClinica[] {
    const alertas: AlertaClinica[] = [];

    if (!p.derechos.vigente) {
      alertas.push({ tipo: 'danger', icono: 'close-circle-outline', texto: p.derechos.motivo });
    } else if (p.derechos.enCesantia) {
      alertas.push({
        tipo: 'warning',
        icono: 'id-card-outline',
        texto: `En período de cesantía${p.derechos.cesantiaHasta ? ' hasta ' + p.derechos.cesantiaHasta : ''}`
      });
    }

    if (p.derechos.estadoIdentidad === 'OBSERVADO') {
      alertas.push({ tipo: 'warning', icono: 'alert-circle-outline', texto: 'Identidad observada — requiere saneamiento' });
    } else if (p.derechos.estadoIdentidad === 'NO_VALIDADO' || p.derechos.estadoIdentidad === 'PENDIENTE') {
      alertas.push({ tipo: 'info', icono: 'information-circle-outline', texto: 'Identidad sin validar ante SEGIP' });
    }

    if (p.derechos.estadoRelacion === 'OBSERVADA' || p.derechos.estadoRelacion === 'PENDIENTE') {
      alertas.push({ tipo: 'warning', icono: 'people-outline', texto: 'Relación familiar sin acreditar' });
    }

    return alertas;
  }
}
