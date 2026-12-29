import { Component } from '@angular/core';
import { Clase, FilaInforme, InformesPage } from './informes.page';

@Component({ standalone: false, selector: 'app-mdt-recepcion', templateUrl: './recepcion.page.html' })
export class RecepcionPage extends InformesPage {
  readonly clase: Clase = this.rx ? 'RX' : 'LAB';
  protected override endpoint(): string { return `recepcion/${this.area}`; }
  async recibir(x: FilaInforme): Promise<void> { if (await this.guardar(() => this.api.post(`recepcion/${this.area}/${x.id}`), `Informe de ${x.nombre} recibido.`)) this.cargar(); }
}
