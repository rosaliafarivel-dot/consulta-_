import { Component, Input } from '@angular/core';
import { SharedModule } from '../../../shared/shared.module';
import { Empresa } from '../../../core/models/persona.model';
import { AvisoCotizacion } from '../../../core/services/padron.service';
import { imprimirDocumentoAfiliacion } from '../afiliacion-impresion';

@Component({
  standalone: true,
  selector: 'app-aviso-cotizacion',
  imports: [SharedModule],
  template: `
    <aside *ngIf="visible" aria-label="Aviso de cotizaciones">
      <article #nota>
        <h3>Aviso de cotizaciones</h3>
        <p>{{ empresa.mpr_razon_social }} · NIT {{ empresa.mpr_nit }}<span *ngIf="lote"> · Lote {{ lote }}</span></p>
        <p *ngIf="tramites > 0">{{ lote ? 'Desvinculaciones fuera de plazo en el lote' : 'Bajas presentadas fuera de plazo' }}: <strong>{{ tramites }}</strong></p>
        <p *ngIf="cargando" role="status">Consultando saldos registrados por Cotizaciones…</p>
        <p *ngIf="errorCarga" role="alert">{{ errorCarga }}</p>
        <p *ngIf="!cargando && !errorCarga && !adeudos.length">Cotizaciones no registra saldos adeudados para esta empresa.</p>
        <table *ngIf="adeudos.length">
          <thead><tr><th>Periodo</th><th>Estado</th><th>Vencimiento</th><th>Monto registrado (Bs)</th></tr></thead>
          <tbody><tr *ngFor="let adeudo of adeudos">
            <td>{{ adeudo.periodo }}</td><td>{{ etiquetaEstado(adeudo.estado) }}</td>
            <td>{{ adeudo.fechaVencimiento | date:'dd/MM/yyyy':'UTC' }}</td>
            <td>{{ adeudo.montoAdeudado | number:'1.2-2' }}</td>
          </tr></tbody>
        </table>
        <p class="ayuda" *ngIf="adeudos.length">Montos oficiales registrados por Cotizaciones. Afiliaciones no calcula aportes ni mora.</p>
      </article>
      <ion-button *ngIf="adeudos.length" fill="outline" (click)="imprimir(nota)">Imprimir aviso al empleador</ion-button>
      <ion-button *ngIf="adeudos.length && empresa.mpr_correo_oficial" fill="outline"
                  (click)="prepararCorreo(nota)">Preparar correo al empleador</ion-button>
    </aside>
  `,
  styles: [`
    aside { margin: 1rem 0; padding: 1rem; border: 1px solid var(--glass-border-soft);
      border-left: 3px solid var(--ion-color-warning); border-radius: 12px; background: var(--surface-raised); }
    h3 { margin-top: 0; }
    table { width: 100%; border-collapse: collapse; margin: .75rem 0; }
    th, td { padding: .55rem; border-bottom: 1px solid var(--glass-border-soft); text-align: left; }
    th { color: var(--text-secondary); font-size: .82rem; }
    td:last-child, th:last-child { text-align: right; }
    .ayuda { color: var(--text-secondary); font-size: .85rem; }
  `],
})
export class AvisoCotizacionComponent {
  @Input({ required: true }) empresa!: Empresa;
  @Input({ required: true }) tramites = 0;
  @Input() lote = '';
  @Input() adeudos: AvisoCotizacion['adeudos'] = [];
  @Input() cargando = false;
  @Input() errorCarga = '';

  get visible(): boolean { return this.tramites > 0 || this.adeudos.length > 0 || this.cargando || !!this.errorCarga; }

  etiquetaEstado(estado: string): string {
    return ({ EN_MORA: 'En mora', EN_CONVENIO: 'En convenio', COACTIVO: 'Coactivo' } as Record<string, string>)[estado] ?? estado;
  }

  imprimir(nota: HTMLElement): void {
    if (this.adeudos.length) imprimirDocumentoAfiliacion('Aviso de cotizaciones adeudadas', nota.outerHTML, 'portrait');
  }

  prepararCorreo(nota: HTMLElement): void {
    const correo = this.empresa.mpr_correo_oficial?.trim();
    if (!correo || !this.adeudos.length) return;
    const asunto = 'INTEGRA · Aviso de cotizaciones adeudadas';
    window.location.href = 'mailto:' + encodeURIComponent(correo) + '?subject=' +
      encodeURIComponent(asunto) + '&body=' + encodeURIComponent(nota.innerText);
  }
}
