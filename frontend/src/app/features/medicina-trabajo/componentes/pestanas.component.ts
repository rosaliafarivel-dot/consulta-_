import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  standalone: false, selector: 'app-mdt-pestanas',
  template: `<div class="mdt-pestanas"><button type="button" *ngFor="let o of opciones; trackBy: clave" [class.activa]="o[0] === activa" [attr.aria-pressed]="o[0] === activa" (click)="activaChange.emit($any(o[0]))">{{ o[1] }}<b *ngIf="o[2] !== undefined">{{ o[2] }}</b></button></div>`,
})
export class PestanasComponent<T extends string> {
  /** [clave, texto, cantidad]. */
  @Input({ required: true }) opciones!: [string, string, number?][];
  @Input({ required: true }) activa!: T;
  @Output() activaChange = new EventEmitter<T>();
  readonly clave = (_: number, o: [string, string, number?]): string => o[0];
}
