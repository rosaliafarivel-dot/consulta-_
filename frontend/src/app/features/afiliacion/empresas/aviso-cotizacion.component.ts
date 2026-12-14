import { Component, Input, OnChanges } from '@angular/core';
import { SharedModule } from '../../../shared/shared.module';
import { Empresa } from '../../../core/models/persona.model';
import { imprimirDocumento } from '../../enfermeria/print-document';

@Component({
  standalone: true,
  selector: 'app-aviso-cotizacion',
  imports: [SharedModule],
  template: `
    <aside *ngIf="tramites > 0" aria-label="Aviso de presentación fuera de plazo">
      <article #nota>
        <h3>Aviso de presentación fuera de plazo</h3>
        <p>{{ empresa.mpr_razon_social }} · NIT {{ empresa.mpr_nit }}<span *ngIf="lote"> · Lote {{ lote }}</span></p>
        <p>{{ lote ? 'Desvinculaciones fuera de plazo en el lote' : 'Bajas presentadas fuera de plazo' }} · {{ tramites }}</p>
        <p *ngIf="completo">Monto adeudado según liquidación {{ referencia.trim() }} · <strong>Bs {{ monto }}</strong></p>
        <p *ngIf="!completo" role="status">Ingrese el monto y la referencia emitidos por Cotizaciones para preparar el aviso.</p>
      </article>
      <div>
        <app-form-field label="Monto liquidado por Cotizaciones (Bs)">
          <ion-input type="text" inputmode="decimal" maxlength="15" [(ngModel)]="monto"></ion-input>
        </app-form-field>
        <app-form-field label="Referencia de la liquidación">
          <ion-input maxlength="160" [(ngModel)]="referencia"></ion-input>
        </app-form-field>
      </div>
      <ion-button fill="outline" [disabled]="!completo" (click)="imprimir(nota)">Imprimir aviso al empleador</ion-button>
      <ion-button *ngIf="empresa.mpr_correo_oficial" fill="outline" [disabled]="!completo"
                  (click)="prepararCorreo(nota)">Preparar correo al empleador</ion-button>
    </aside>
  `,
  styles: [`
    aside { margin: 1rem 0; padding: 1rem; border: 1px solid var(--glass-border-soft);
      border-left: 3px solid var(--ion-color-warning); border-radius: 12px; background: var(--surface-raised); }
    h3 { margin-top: 0; }
    div { display: grid; gap: 12px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); margin-bottom: .75rem; }
  `],
})
export class AvisoCotizacionComponent implements OnChanges {
  @Input({ required: true }) empresa!: Empresa;
  @Input({ required: true }) tramites = 0;
  @Input() lote = '';
  monto = '';
  referencia = '';

  ngOnChanges(): void {
    this.monto = '';
    this.referencia = '';
  }

  get completo(): boolean {
    return /^\d{1,12}([.,]\d{1,2})?$/.test(this.monto) && /[1-9]/.test(this.monto) && !!this.referencia?.trim();
  }

  imprimir(nota: HTMLElement): void {
    if (this.completo) imprimirDocumento('Aviso de presentación fuera de plazo', nota.outerHTML, 'portrait');
  }

  prepararCorreo(nota: HTMLElement): void {
    const correo = this.empresa.mpr_correo_oficial?.trim();
    if (!correo || !this.completo) return;
    const asunto = 'INTEGRA · Aviso de cotizaciones por presentación fuera de plazo';
    window.location.href = 'mailto:' + encodeURIComponent(correo) + '?subject=' +
      encodeURIComponent(asunto) + '&body=' + encodeURIComponent(nota.innerText);
  }
}
