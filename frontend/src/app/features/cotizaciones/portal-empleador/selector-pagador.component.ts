import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { RepresentantePagador, SeleccionPagador, TrabajadorPagador } from '../../../core/models/representante-pagador.model';

@Component({
  selector: 'app-selector-pagador',
  standalone: false,
  template: `
    <fieldset [disabled]="ocupado">
      <legend>Representante/Pagador</legend>
      <p>Seleccione a la persona que acudirá a nuestras oficinas para presentar la documentación, realizar las gestiones de pago y firmar el recibo correspondiente a esta declaración.</p>
      <label><input type="radio" name="tipo-pagador" [checked]="tipo === 'TRABAJADOR'" (change)="elegir('TRABAJADOR')"> Trabajador de la empresa</label>
      <label><input type="radio" name="tipo-pagador" [checked]="tipo === 'OTRO'" (change)="elegir('OTRO')"> Otros</label>
      <div *ngIf="tipo === 'TRABAJADOR'">
        <label>Buscar por nombre, apellido o CI <input type="search" [ngModel]="busqueda" (ngModelChange)="filtrar($event)" [ngModelOptions]="{standalone: true}"></label>
        <label>Trabajador
          <select [(ngModel)]="personaId" (ngModelChange)="actualizar()" [ngModelOptions]="{standalone: true}">
            <option [ngValue]="null">Seleccione un trabajador</option>
            <option *ngFor="let persona of visibles" [ngValue]="persona.personaId">{{ persona.nombre }} · {{ persona.documento }}{{ persona.complemento ? '-' + persona.complemento : '' }}</option>
          </select>
        </label>
        <small *ngIf="!visibles.length">No hay trabajadores verificados para esta búsqueda.</small>
      </div>
      <div *ngIf="tipo === 'OTRO'">
        <label>Nombre completo <input maxlength="150" autocomplete="off" [(ngModel)]="nombre" (ngModelChange)="actualizar()" [ngModelOptions]="{standalone: true}"></label>
        <label>Número de documento <input maxlength="40" autocomplete="off" [(ngModel)]="documento" (ngModelChange)="actualizar()" [ngModelOptions]="{standalone: true}"></label>
        <label>Complemento <input maxlength="16" autocomplete="off" [(ngModel)]="complemento" (ngModelChange)="actualizar()" [ngModelOptions]="{standalone: true}"></label>
      </div>
      <p *ngIf="resumen"><strong>{{ tipo === 'TRABAJADOR' ? 'Trabajador de la empresa' : 'Otro' }}</strong> · {{ resumen }}</p>
    </fieldset>
  `,
  styles: [`
    fieldset { min-width: 0; border: 1px solid var(--border-subtle); border-radius: 12px; padding: 14px; margin: 0 0 14px; color: var(--text-primary); }
    legend { font-weight: 700; padding: 0 6px; }
    fieldset > label { display: inline-block; margin: 6px 12px 6px 0; }
    fieldset > div { display: grid; gap: 8px; }
    div label { display: grid; gap: 4px; }
    div input, select { min-height: 42px; padding: 6px; width: 100%; border: 1px solid var(--border-subtle); border-radius: 6px; color: var(--text-primary); background: var(--surface-raised); }
  `],
})
export class SelectorPagadorComponent implements OnChanges {
  @Input() ocupado = false;
  @Input() trabajadores: readonly TrabajadorPagador[] = [];
  @Input() inicial: (Partial<RepresentantePagador> & { personaId?: number | null }) | null = null;
  @Output() seleccion = new EventEmitter<SeleccionPagador | null>();
  tipo: SeleccionPagador['tipo'] = 'TRABAJADOR';
  personaId: number | null = null;
  busqueda = '';
  nombre = '';
  documento = '';
  complemento = '';
  private editadoManualmente = false;
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['inicial']) this.editadoManualmente = false;
    if (!this.inicial || this.editadoManualmente) return;
    if (this.inicial.tipo === 'OTRO' && this.inicial.nombre && this.inicial.documento) {
      this.tipo = 'OTRO';
      this.nombre = this.inicial.nombre;
      this.documento = this.inicial.documento;
      this.complemento = this.inicial.complemento || '';
      this.actualizar();
    } else if (this.inicial.tipo === 'TRABAJADOR' && this.trabajadores.length) {
      const encontrado = this.trabajadores.find(t =>
        (this.inicial?.personaId && t.personaId === this.inicial.personaId)
        || (this.inicial?.documento && t.documento === this.inicial.documento && (t.complemento || '') === (this.inicial.complemento || ''))
      );
      if (encontrado) {
        this.tipo = 'TRABAJADOR';
        this.personaId = encontrado.personaId;
        this.actualizar();
      }
    }
  }
  private normalizar(valor: string): string {
    return valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  }
  get visibles(): readonly TrabajadorPagador[] {
    const filtro = this.normalizar(this.busqueda);
    const filas = this.trabajadores.filter(p => p.personaId === this.personaId || this.normalizar(`${p.nombre} ${p.documento}-${p.complemento || ''}`).includes(filtro));
    const seleccionada = filas.find(p => p.personaId === this.personaId);
    return seleccionada ? [seleccionada, ...filas.filter(p => p !== seleccionada).slice(0, 49)] : filas.slice(0, 50);
  }
  get resumen(): string {
    const p = this.tipo === 'OTRO' ? this : this.trabajadores.find(t => t.personaId === this.personaId);
    return p?.nombre && p.documento ? `${p.nombre} · ${p.documento}${p.complemento ? '-' + p.complemento : ''}` : '';
  }
  filtrar(busqueda: string): void { this.busqueda = busqueda; }
  elegir(tipo: SeleccionPagador['tipo']): void { this.editadoManualmente = true; this.tipo = tipo; this.actualizar(); }
  actualizar(): void {
    const nombre = this.nombre.trim(), documento = this.documento.trim(), complemento = this.complemento.trim();
    if (this.tipo === 'TRABAJADOR') {
      this.seleccion.emit(this.personaId === null ? null : { tipo: 'TRABAJADOR', personaId: this.personaId });
    } else {
      const valido = /^[\p{L}\p{M} .’'-]{2,150}$/u.test(nombre) && /\p{L}/u.test(nombre)
        && /^[\p{L}\d][\p{L}\d./-]{0,39}$/u.test(documento) && /^[\p{L}\d/-]{0,16}$/u.test(complemento);
      this.seleccion.emit(valido ? { tipo: 'OTRO', nombre, documento, complemento } : null);
    }
  }
}
