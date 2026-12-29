import { Component, inject } from '@angular/core';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { Turno } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';

interface Registro { id: number; fecha: string; medico: string; tipo_texto: string; nro_cit: string; referencia: string; registrado_por: string; paciente: string | null; }
interface Respuesta { registros: Registro[]; pendientes: Turno[]; medicos: { id: number; nombre: string }[]; tipos: [string, string][]; }

@Component({ standalone: false, selector: 'app-mdt-registros', templateUrl: './registros.page.html' })
export class RegistrosPage extends PaginaMdt {
  private readonly confirm = inject(ConfirmService);
  registros: Registro[] = [];
  pendientes: Turno[] = [];
  medicos: Respuesta['medicos'] = [];
  tipos: Respuesta['tipos'] = [];
  filtro = { medico: null as number | null, desde: '', hasta: '' };
  derivado: Turno | null = null;
  f = this.vacio();

  private vacio() { return { medico_id: null as number | null, fecha: this.ctx.hoy, tipo: 'VISTO_BUENO', nro_cit: '', referencia: '' }; }

  protected async traer() { const r = await this.api.get<Respuesta>('registros', this.filtro); return () => { Object.assign(this, r); }; }

  elegir(t: Turno): void { this.derivado = t; this.f = this.vacio(); }

  async enviar(): Promise<void> {
    if (!await this.guardar(() => this.api.post('registros', { ...this.f, turno_id: this.derivado?.id ?? null }), 'Registro guardado.')) return;
    this.derivado = null;
    this.f = this.vacio();
    this.cargar();
  }

  async eliminar(r: Registro): Promise<void> {
    if (!await this.confirm.confirmar({ titulo: 'Eliminar registro', mensaje: `Se eliminará el registro CIT ${r.nro_cit}. No se puede deshacer.`, textoConfirmar: 'Eliminar', peligroso: true })) return;
    if (await this.guardar(() => this.api.borrar(`registros/${r.id}`), 'Registro eliminado.')) this.cargar();
  }
}
