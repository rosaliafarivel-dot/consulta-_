import { Component } from '@angular/core';
import { ConfiguracionMdt } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';

@Component({ standalone: false, selector: 'app-mdt-configuracion', templateUrl: './configuracion.page.html' })
export class ConfiguracionPage extends PaginaMdt {
  c: ConfiguracionMdt | null = null;
  readonly grupos: { titulo: string; campos: [keyof ConfiguracionMdt, string][] }[] = [
    { titulo: 'Medicina del Trabajo', campos: [['dir_medicina', 'Dirección'], ['horario_revision', 'Horario de revisión médica'], ['nombre_encargado', 'Nombre del encargado'], ['cargo_encargado', 'Cargo del encargado']] },
    { titulo: 'Laboratorio', campos: [['dir_laboratorio', 'Dirección'], ['tel_laboratorio', 'Teléfono'], ['horario_laboratorio', 'Horario']] },
    { titulo: 'Rayos X', campos: [['dir_rayos_x', 'Dirección'], ['tel_rayos_x', 'Teléfono'], ['horario_rayos_x', 'Horario']] },
  ];
  protected async traer() { const r = await this.api.get<ConfiguracionMdt>('configuracion'); return () => { this.c = r; }; }
  async enviar(): Promise<void> { const r = await this.guardar(() => this.api.put<ConfiguracionMdt>('configuracion', this.c), 'Configuración guardada.'); if (r) this.c = r; }
}
