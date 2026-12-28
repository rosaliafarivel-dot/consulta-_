import { Component } from '@angular/core';
import { SolicitudAlp, tonoSolicitud } from '../solicitud.model';
import { PaginaAlp } from '../pagina-alp';

@Component({ standalone: false, selector: 'app-alp-solicitudes', templateUrl: './solicitudes.page.html' })
export class SolicitudesPage extends PaginaAlp {
  solicitudes: SolicitudAlp[] = [];
  filtro: 'todas' | 'atender' | 'abiertas' = 'todas';
  readonly tono = tonoSolicitud;

  protected async traer() {
    const solicitudes = await this.api.get<SolicitudAlp[]>('solicitudes');
    return () => { this.solicitudes = solicitudes; };
  }

  get visibles(): SolicitudAlp[] {
    if (this.filtro === 'atender') return this.solicitudes.filter(s => s.atender);
    if (this.filtro === 'abiertas') return this.solicitudes.filter(s => !['entregada', 'rechazada', 'cancelada'].includes(s.estado));
    return this.solicitudes;
  }
}
