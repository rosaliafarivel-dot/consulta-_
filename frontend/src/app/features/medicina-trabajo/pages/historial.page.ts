import { Component } from '@angular/core';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { imprimirCertificado } from '../documentos';
import { ListaMdt, opcionesEmpresa } from '../lista-mdt';
import { Certificado, Paciente } from '../medicina-trabajo.service';

interface Atencion extends Paciente { fecha: string; medico: string; con_documento: boolean; estado: [string, string, string]; }

@Component({ standalone: false, selector: 'app-mdt-historial', templateUrl: './historial.page.html' })
export class HistorialPage extends ListaMdt<Atencion> {
  empresas: OpcionBuscable[] = [];
  override ngOnInit(): void { super.ngOnInit(); opcionesEmpresa(this.api).then(r => { this.empresas = r; }).catch(err => this.api.avisarError(err)); }
  protected endpoint(): string { return 'historial'; }
  protected vacios() { return { q: '', tipo: '', empresa: null, desde: '', hasta: '' }; }
  async imprimir(id: number): Promise<void> { try { imprimirCertificado(await this.api.get<Certificado>(`certificados/${id}`)); } catch (err) { this.api.avisarError(err); } }
}
