import { Component } from '@angular/core';
import { imprimirInforme } from '../documentos';
import { ListaMdt } from '../lista-mdt';
import { Informe, InformeAbierto, Paciente } from '../medicina-trabajo.service';

export type Clase = 'LAB' | 'HEMO' | 'RX';
export interface FilaInforme extends Paciente { fecha_programada: string | null; informes: Partial<Record<Clase, Informe>>; }

/** Trabajo de laboratorio o de rayos X, según la ruta. */
@Component({ standalone: false, selector: 'app-mdt-informes', templateUrl: './informes.page.html' })
export class InformesPage extends ListaMdt<FilaInforme> {
  readonly area = this.ruta.snapshot.data['area'] as 'laboratorio' | 'rayos-x';
  readonly rx = this.area === 'rayos-x';
  readonly base = `/medicina-trabajo/informes-${this.area}`;
  readonly clases: [Clase, string][] = this.rx ? [['RX', 'Informe']] : [['LAB', 'Laboratorio'], ['HEMO', 'Hemograma']];

  protected endpoint(): string { return `informes/${this.area}`; }
  protected vacios() { return { estado: 'pendientes', q: '', tipo: '', desde: '', hasta: '' }; }

  cambiar(estado: string): void { this.filtros['estado'] = estado; this.irA(1); }
  async imprimir(id: number, clase: Clase): Promise<void> {
    try { imprimirInforme(await this.api.get<InformeAbierto>(`informe/${id}/${clase}`)); } catch (err) { this.api.avisarError(err); }
  }
}
