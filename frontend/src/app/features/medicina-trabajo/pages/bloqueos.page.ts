import { Component } from '@angular/core';
import { PaginaMdt } from '../pagina-mdt';

interface Respuesta {
  medicos: { id: number; nombre: string }[]; fichas: { ficha: number; estado: string; detalle: string }[];
  bloqueos: { id: number; fecha: string; medico: string; ficha: number; motivo: string; por: string }[];
}

@Component({ standalone: false, selector: 'app-mdt-bloqueos', templateUrl: './bloqueos.page.html' })
export class BloqueosPage extends PaginaMdt {
  medicos: Respuesta['medicos'] = [];
  fichas: Respuesta['fichas'] = [];
  bloqueos: Respuesta['bloqueos'] = [];
  medico: number | null = null;
  fecha = this.ctx.hoy;
  elegidas: number[] = [];
  motivo = '';

  protected async traer() {
    const r = await this.api.get<Respuesta>('bloqueos', { medico: this.medico, fecha: this.fecha });
    return () => { Object.assign(this, { medicos: r.medicos, fichas: r.fichas, bloqueos: r.bloqueos }); };
  }

  marcar(n: number): void { this.elegidas = this.elegidas.includes(n) ? this.elegidas.filter(x => x !== n) : [...this.elegidas, n]; }
  todas(): void { this.elegidas = this.fichas.filter(f => f.estado === 'libre').map(f => f.ficha); }

  async bloquear(): Promise<void> {
    const r = await this.guardar(() => this.api.post<{ omitidas: number }>('bloqueos', { medico_id: this.medico, fecha: this.fecha, fichas: this.elegidas, motivo: this.motivo }), 'Fichas bloqueadas.');
    if (!r) return;
    if (r.omitidas) this.toast.error(`${r.omitidas} ya estaban ocupadas y no se bloquearon.`);
    this.elegidas = [];
    this.motivo = '';
    this.cargar();
  }

  async desbloquear(id: number): Promise<void> { if (await this.guardar(() => this.api.borrar(`bloqueos/${id}`), 'Ficha desbloqueada.')) this.cargar(); }
}
