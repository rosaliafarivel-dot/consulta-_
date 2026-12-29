import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Lista } from '../medicina-trabajo.service';

@Component({
  standalone: false, selector: 'app-mdt-paginas',
  template: `<div class="mdt-paginas" *ngIf="lista.paginas > 1">
    <button type="button" class="mdt-boton chico" [disabled]="lista.pagina === 1" (click)="ir.emit(lista.pagina - 1)">Anterior</button>Página {{ lista.pagina }} de {{ lista.paginas }}
    <button type="button" class="mdt-boton chico" [disabled]="lista.pagina === lista.paginas" (click)="ir.emit(lista.pagina + 1)">Siguiente</button></div>`,
})
export class PaginasComponent {
  @Input({ required: true }) lista!: Lista<unknown>;
  @Output() ir = new EventEmitter<number>();
}
