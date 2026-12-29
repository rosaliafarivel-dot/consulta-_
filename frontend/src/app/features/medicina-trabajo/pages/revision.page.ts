import { Component } from '@angular/core';
import { Turno } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';

type Grupo = 'espera' | 'atendidos' | 'ausentes';
type Revision = Record<Grupo, Turno[]> & { medico: string | null; sin_signos: number };

@Component({ standalone: false, selector: 'app-mdt-revision', templateUrl: './revision.page.html' })
export class RevisionPage extends PaginaMdt {
  grupos: Revision = { medico: null, sin_signos: 0, espera: [], atendidos: [], ausentes: [] };
  grupo: Grupo = 'espera';

  protected async traer() { const r = await this.api.get<Revision>('revision'); return () => { this.grupos = r; }; }
  tono(estado = ''): string { return estado === 'recibido' ? '' : estado === 'no pedido' ? 'info' : 'aviso'; }
  async atendido(t: Turno): Promise<void> { if (await this.guardar(() => this.api.post(`revision/${t.id}/atendido`), 'Atención actualizada.')) this.cargar(); }
}
