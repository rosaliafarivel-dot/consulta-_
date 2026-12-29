import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { imprimirInforme } from '../documentos';
import { InformeAbierto } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';
import { Clase } from './informes.page';

const TITULOS: Record<Clase, string> = { LAB: 'Informe de laboratorio', HEMO: 'Hemograma', RX: 'Informe de rayos X' };

@Component({ standalone: false, selector: 'app-mdt-informe-form', templateUrl: './informe-form.page.html' })
export class InformeFormPage extends PaginaMdt {
  private readonly ruta = inject(ActivatedRoute).snapshot;
  private readonly router = inject(Router);
  readonly base = `/medicina-trabajo/informes-${this.ruta.data['area']}`;
  readonly clase = this.ruta.paramMap.get('clase') as Clase;
  readonly titulo = TITULOS[this.clase] ?? 'Informe';
  private readonly url = `informe/${this.ruta.paramMap.get('id')}/${this.clase}`;
  x: InformeAbierto | null = null;

  protected async traer() {
    const r = await this.api.get<InformeAbierto>(this.url);
    r.informe.datos['radiologo_id'] ??= null;
    return () => { this.x = r; };
  }

  async enviar(): Promise<void> {
    if (this.x && await this.guardar(() => this.api.put(this.url, this.x?.informe), 'Informe guardado.')) await this.router.navigateByUrl(this.base);
  }

  imprimir(): void { if (this.x) imprimirInforme(this.x); }
}
