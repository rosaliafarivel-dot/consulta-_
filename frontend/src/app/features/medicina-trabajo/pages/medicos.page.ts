import { Component } from '@angular/core';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { PaginaMdt } from '../pagina-mdt';

interface MedicoFila { id: number; nombre: string; especialidad: string; matricula: string; tipo: string | null; consultorio: number | null; cuenta_id: number | null; }

@Component({ standalone: false, selector: 'app-mdt-medicos', templateUrl: './medicos.page.html' })
export class MedicosPage extends PaginaMdt {
  medicos: MedicoFila[] = [];
  tipos: { codigo: string; nombre: string }[] = [];
  cuentas: OpcionBuscable[] = [];
  q = '';

  protected async traer() {
    const r = await this.api.get<{ medicos: MedicoFila[]; tipos: MedicosPage['tipos']; cuentas: { id: number; nombre: string; usuario: string; rol: string }[] }>('medicos');
    return () => { this.medicos = r.medicos; this.tipos = r.tipos; this.cuentas = r.cuentas.map(u => ({ valor: u.id, etiqueta: u.usuario, detalle: `${u.nombre} · ${u.rol}` })); };
  }

  get visibles(): MedicoFila[] {
    const q = this.q.trim().toLowerCase();
    return q ? this.medicos.filter(m => `${m.nombre} ${m.especialidad} ${m.matricula}`.toLowerCase().includes(q)) : this.medicos;
  }
  get atienden(): number { return this.medicos.filter(m => m.tipo).length; }

  /** Guarda al momento, sin volver a dibujar la lista. */
  async asignar(m: MedicoFila, cambio: Partial<MedicoFila>): Promise<void> {
    const antes = { tipo: m.tipo, consultorio: m.consultorio };
    Object.assign(m, cambio);
    try {
      await this.api.put(`medicos/${m.id}`, { tipo: m.tipo, consultorio: m.consultorio });
      this.toast.exito(`${m.nombre}: cambio guardado.`);
    } catch (err) { Object.assign(m, antes); this.api.avisarError(err); }
  }

  async asignarCuenta(m: MedicoFila, cuentaId: number | null): Promise<void> {
    const antes = m.cuenta_id;
    m.cuenta_id = cuentaId;
    try {
      await this.api.put(`medicos/${m.id}`, { cuenta_id: cuentaId });
      this.toast.exito(cuentaId ? `${m.nombre}: cuenta asignada.` : `${m.nombre}: quedó sin cuenta.`);
    } catch (err) { m.cuenta_id = antes; this.api.avisarError(err); }
  }
}
