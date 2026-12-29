import { Component, Input } from '@angular/core';
import { Datos, Seccion } from '../medicina-trabajo.service';
import { fueraDeRango } from '../formato';

/** Dibuja cualquier formulario clínico a partir de la lista de campos que envía el servidor. */
@Component({
  standalone: false, selector: 'app-mdt-campos',
  template: `<section class="mdt-tarjeta" *ngFor="let s of secciones"><h2>{{ s.titulo }}</h2><div class="mdt-campos">
    <label *ngFor="let f of s.campos" [class.ancho]="f.tipo === 'area'">{{ f.etiqueta }}
      <textarea *ngIf="f.tipo === 'area'" class="mayus" rows="2" [(ngModel)]="datos[f.clave]" [attr.maxlength]="f.max"></textarea>
      <select *ngIf="f.tipo === 'lista'" [(ngModel)]="datos[f.clave]"><option value="">Sin dato</option><option *ngFor="let o of f.opciones" [value]="o[0]">{{ o[1] }}</option></select>
      <input *ngIf="f.tipo === 'fecha'" type="date" [(ngModel)]="datos[f.clave]">
      <ng-container *ngIf="f.tipo === 'texto'"><input class="mayus" [(ngModel)]="datos[f.clave]" [attr.maxlength]="f.max" [attr.list]="f.sugerencias ? 'mdt-' + f.clave : null" autocomplete="off">
        <datalist *ngIf="f.sugerencias" [id]="'mdt-' + f.clave"><option *ngFor="let o of f.sugerencias" [value]="o"></option></datalist></ng-container>
      <span class="mdt-nota" *ngIf="f.referencia">{{ f.unidad }}, referencia {{ f.referencia }} <b class="mdt-marca aviso" *ngIf="fuera(f, datos[f.clave]) as r">{{ r }}</b></span>
    </label></div></section>`,
})
export class CamposComponent {
  @Input({ required: true }) secciones!: Seccion[];
  @Input({ required: true }) datos!: Datos;
  readonly fuera = fueraDeRango;
}
