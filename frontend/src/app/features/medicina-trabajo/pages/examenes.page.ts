import { Component } from '@angular/core';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { ListaMdt, opcionesEmpresa } from '../lista-mdt';
import { FilaExamen } from '../medicina-trabajo.service';
import { Tramite } from '../tramites';

/** Lista de preocupacionales, postocupacionales o controles, según la ruta. */
@Component({ standalone: false, selector: 'app-mdt-examenes', templateUrl: './examenes.page.html' })
export class ExamenesPage extends ListaMdt<FilaExamen> {
  readonly t = this.ruta.snapshot.data['tramite'] as Tramite;
  empresas: OpcionBuscable[] = [];

  override ngOnInit(): void {
    super.ngOnInit();
    opcionesEmpresa(this.api).then(r => { this.empresas = r; }).catch(err => this.api.avisarError(err));
  }

  protected endpoint(): string { return this.t.ruta; }
  protected vacios() { return { q: '', recibo: '', sigep: '', matricula: '', empresa: null, tipo_fecha: 'solicitud', desde: '', hasta: '', estado: '' }; }

  estado(x: FilaExamen): [string, string] {
    if (x.anulado) return ['Anulado', 'peligro'];
    if (x.con_certificado) return ['Con certificado', ''];
    if (x.revisado) return ['Atendido', ''];
    if (x.con_signos) return ['En atención', 'aviso'];
    return x.reprogramado ? ['Reprogramado', 'aviso'] : ['Programado', 'info'];
  }
}
