import { Component } from '@angular/core';
import { Paciente } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';
import { enlaceTramite } from '../tramites';

interface Persona { apellido_paterno: string; apellido_materno: string; nombres: string; nombre: string; empresa: string; ultima: string; tramites: number; }
interface TramiteVisto extends Paciente {
  fecha_solicitud: string; fecha_programada: string | null; fecha_revision: string | null; medico: string; estado: [string, string, string]; con_signos: boolean; estado_laboratorio: string; estado_rayos_x: string; con_documento: boolean;
}

@Component({ standalone: false, selector: 'app-mdt-seguimiento', templateUrl: './seguimiento.page.html' })
export class SeguimientoPage extends PaginaMdt {
  readonly enlace = enlaceTramite;
  q = '';
  buscado = false;
  personas: Persona[] = [];
  persona: Persona | null = null;
  tramites: TramiteVisto[] = [];

  protected async traer() {
    const q = this.q.trim();
    if (q.length < 2) return () => { this.buscado = false; };
    const personas = await this.api.get<Persona[]>('seguimiento', { q });
    return () => { Object.assign(this, { personas, persona: null, buscado: true }); if (personas.length === 1) this.ver(personas[0]); };
  }

  buscar(): void { this.cargar(); }
  async ver(p: Persona): Promise<void> {
    try {
      this.tramites = await this.api.get<TramiteVisto[]>('seguimiento/tramites', { ap: p.apellido_paterno, am: p.apellido_materno, nombres: p.nombres });
      this.persona = p;
    } catch (err) { this.api.avisarError(err); }
  }
}
