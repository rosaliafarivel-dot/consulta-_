import { Component } from '@angular/core';
import { Paciente, Turno } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';

interface Disponible extends Paciente { fecha_programada: string | null; revisado: boolean; }
interface Ficha { ficha: number; estado: 'libre' | 'bloqueada' | 'ocupada' | 'ausente' | 'atendida'; detalle: string; turno?: Turno; }
interface MedicoTablero { id: number; nombre: string; tipo: string | null; tipo_texto: string; consultorio: number | null; libres: number; asignadas: number; bloqueadas: number; extras: number; siguiente_extra: number; turnos: Turno[]; fichas: Ficha[]; }

@Component({ standalone: false, selector: 'app-mdt-fichas', templateUrl: './fichas.page.html' })
export class FichasPage extends PaginaMdt {
  medicos: MedicoTablero[] = [];
  pacientes: Disponible[] = [];
  elegido: Disponible | null = null;
  abierto: Turno | null = null;
  q = '';
  cantidad = 2;
  motivo = '';

  protected async traer() {
    const [tablero, pacientes] = await Promise.all([this.api.get<{ medicos: MedicoTablero[] }>('turnos'), this.api.get<Disponible[]>('turnos/pacientes', { q: this.q })]);
    return () => {
      this.medicos = tablero.medicos.map(m => ({ ...m, fichas: this.fichasDe(m) }));
      this.pacientes = pacientes;
      this.abierto = null;
      this.elegido = pacientes.find(p => p.id === this.elegido?.id) ?? null;
    };
  }

  /** Las 22 del día, las extras usadas y una extra más. */
  private fichasDe(m: MedicoTablero): Ficha[] {
    const ultima = m.tipo ? m.siguiente_extra : Math.max(22, ...m.turnos.map(t => t.ficha));
    return Array.from({ length: ultima }, (_, i) => {
      const turno = m.turnos.find(t => t.ficha === i + 1);
      if (!turno) return { ficha: i + 1, estado: 'libre', detalle: '' };
      if (turno.tipo === 'BLOQUEO') return { ficha: i + 1, estado: 'bloqueada', detalle: turno.motivo };
      return { ficha: i + 1, estado: turno.completado ? 'atendida' : turno.ausente ? 'ausente' : 'ocupada', detalle: turno.paciente.nombre, turno };
    });
  }

  async buscar(): Promise<void> {
    try { this.pacientes = await this.api.get<Disponible[]>('turnos/pacientes', { q: this.q }); } catch (err) { this.api.avisarError(err); }
  }

  elegir(p: Disponible): void { this.elegido = this.elegido?.id === p.id ? null : p; this.abierto = null; this.cantidad = 2; }

  async tocar(m: MedicoTablero, f: Ficha): Promise<void> {
    if (f.turno) { this.abierto = f.turno; this.elegido = null; this.motivo = ''; return; }
    const p = this.elegido;
    if (!p) { this.toast.error('Primero elige un paciente de la lista.'); return; }
    if (await this.guardar(() => this.api.post('turnos', { examen_id: p.id, medico_id: m.id, ficha: f.ficha, cantidad: this.cantidad }), `${p.nombre}: ficha ${f.ficha} asignada.`)) this.elegido = null;
    this.cargar();
  }

  async ausente(): Promise<void> {
    if (await this.guardar(() => this.api.post(`turnos/${this.abierto?.id}/ausente`), 'Asistencia actualizada.')) this.cargar();
  }

  async liberar(): Promise<void> {
    if (await this.guardar(() => this.api.post(`turnos/${this.abierto?.id}/liberar`, { motivo: this.motivo }), 'Ficha liberada.')) this.cargar();
  }
}
