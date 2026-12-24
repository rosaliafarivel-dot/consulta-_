import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { Subscription, switchMap, timer } from 'rxjs';
import { IncapacidadesService, OpcionCertificado, TipoSelector } from '../../../core/services/incapacidades.service';

@Component({
  standalone: false,
  selector: 'app-selector-certificado',
  styles: [`
    :host { display: block; min-width: 0; }
    ion-searchbar {
      min-height: 52px; padding: 0;
      --background: var(--surface-sunken); --border-radius: 12px; --box-shadow: none;
    }
    :host([tipo="medico"]) ion-searchbar, :host([tipo="diagnostico"]) ion-searchbar { --border-radius: 4px; }
    small:empty { display: none; }
    .seleccion {
      display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px;
      min-height: 52px; padding: 8px 12px; border: 1px solid var(--glass-border-soft);
      border-radius: 10px;
    }
    .seleccion small { color: var(--text-secondary); }
    .seleccion ion-button { margin-inline-start: auto; }
  `],
  template: `
    <div class="seleccion" *ngIf="elegido as opcion; else buscador">
      <strong>{{ opcion.nombre }}</strong> <small>{{ opcion.detalle }}</small>
      <ion-button type="button" fill="clear" size="small" [disabled]="bloqueado" (click)="seleccionar(null)">
        {{ tipo === 'empresa' ? 'Quitar empresa' : 'Cambiar ' + etiqueta.toLowerCase() }}
      </ion-button>
    </div>
    <ng-template #buscador>
      <ion-searchbar [attr.aria-label]="'Buscar ' + etiqueta" [placeholder]="pista" [value]="termino"
        [disabled]="bloqueado" (ionInput)="buscar($event.detail.value ?? '')"></ion-searchbar>
      <small role="status">{{ mensaje }}</small>
      <ion-button *ngIf="error" type="button" size="small" fill="clear" (click)="buscar(termino)">Reintentar</ion-button>
      <ion-item *ngFor="let opcion of opciones" button type="button" [disabled]="bloqueado" (click)="seleccionar(opcion)">
        <ion-label class="ion-text-wrap">{{ opcion.nombre }}<p>{{ opcion.detalle }}</p></ion-label>
      </ion-item>
    </ng-template>`,
})
export class SelectorCertificadoComponent implements OnDestroy {
  @Input({ required: true }) tipo!: TipoSelector;
  @Input({ required: true }) etiqueta!: string;
  @Input({ required: true }) pista!: string;
  @Input() bloqueado = false;
  /** Texto con el que empieza el buscador, por ejemplo al corregir. */
  @Input() set inicial(valor: string) { this.termino = valor; }
  /** Lo que se va escribiendo: el diagnóstico puede guardarse aunque no se elija de la lista. */
  @Output() texto = new EventEmitter<string>();
  @Output() seleccion = new EventEmitter<OpcionCertificado | null>();
  termino = '';
  mensaje = '';
  error = false;
  opciones: OpcionCertificado[] = [];
  elegido: OpcionCertificado | null = null;
  private consulta?: Subscription;

  constructor(private api: IncapacidadesService) {}

  buscar(valor: string): void {
    this.consulta?.unsubscribe();
    this.termino = valor;
    this.texto.emit(valor);
    this.error = false;
    this.opciones = [];
    const q = valor.trim();
    if (q.length < 2) {
      this.mensaje = q ? 'Escribe al menos dos caracteres.' : '';
      return;
    }
    this.mensaje = 'Buscando…';
    this.consulta = timer(250).pipe(switchMap(() => this.api.buscarOpciones(this.tipo, q))).subscribe({
      next: opciones => {
        this.opciones = opciones;
        this.mensaje = opciones.length ? '' : this.tipo === 'diagnostico'
          ? 'Sin coincidencias en el CIE-10. Se guardará el texto que escribiste.' : 'Sin coincidencias.';
      },
      error: () => { this.error = true; this.mensaje = 'No se pudo completar la búsqueda.'; },
    });
  }

  seleccionar(opcion: OpcionCertificado | null): void {
    this.buscar('');
    this.elegido = opcion;
    this.seleccion.emit(opcion);
  }

  ngOnDestroy(): void { this.consulta?.unsubscribe(); }
}
