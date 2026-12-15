import { Component, ElementRef, EventEmitter, Input, OnChanges, Output, ViewChild } from '@angular/core';
import { Empresa } from '../../core/models/persona.model';

type Resumen = Record<number, { tieneMora: boolean; numeroPatronal: string; periodosEnMora: number }>;

@Component({
  selector: 'app-selector-empleador',
  standalone: false,
  template: `
    <div (focusout)="cerrarAlSalir($event)" (keydown.escape)="cerrar()">
      <button class="selector" type="button" (click)="alternar()" [attr.aria-expanded]="abierto" [disabled]="cargando || bloqueado">
        <span>{{ cargando ? 'Cargando empresas…' : actual ? actual.mpr_razon_social + ' · NIT ' + actual.mpr_nit :
          todas ? 'Todas las empresas' : soloMora ? 'Seleccione una empresa en mora' : 'Seleccione una empresa' }}</span>
        <ion-icon [name]="abierto ? 'chevron-up-outline' : 'chevron-down-outline'"></ion-icon>
      </button>
      <div class="busqueda" *ngIf="abierto">
        <input #buscar type="search" placeholder="Razón social, NIT o N.º patronal" aria-label="Buscar empresa"
          autocomplete="off" [value]="texto" (input)="filtrar(buscar.value)" (keydown.enter)="elegirUnica($event)" />
        <div class="opciones">
          <button type="button" *ngIf="todas" (click)="elegir(null)">Todas las empresas</button>
          <button type="button" *ngFor="let e of resultados" (click)="elegir(e)" [class.actual]="e.mpr_id === seleccionado">
            <strong>{{ e.mpr_razon_social }}</strong>
            <small>NIT {{ e.mpr_nit }} · Patronal {{ patronal(e) || 'sin registro' }}
              <span *ngIf="resumen[e.mpr_id]?.tieneMora"> · {{ resumen[e.mpr_id].periodosEnMora }} períodos en mora</span>
            </small>
          </button>
        </div>
        <small role="status" *ngIf="!total">{{ soloMora && !texto ? 'No hay empresas con mora registrada.' : 'Sin coincidencias. Revise el nombre o número.' }}</small>
        <small *ngIf="total > resultados.length">Se muestran {{ resultados.length }} de {{ total }}. Escriba para filtrar.</small>
      </div>
    </div>
  `,
  styles: [`
    :host { display:block; min-width:0; width:100%; text-align:left; }
    button,input { display:flex; width:100%; align-items:center; justify-content:space-between; gap:8px; padding:10px 12px;
      font:inherit; font-size:14px; color:var(--text-primary); background:var(--surface-sunken); border:1px solid var(--border-strong);
      border-radius:10px; min-height:42px; text-align:left; cursor:pointer; overflow-wrap:anywhere; }
    ion-icon { flex:none; } button:disabled { cursor:default; color:var(--text-secondary); }
    input { cursor:text; } .busqueda { background:var(--surface-raised); border:1px solid var(--border-strong); margin-top:6px; padding:8px; border-radius:12px; }
    .opciones { max-height:240px; overflow:auto; overscroll-behavior:contain; }
    .opciones button { display:block; background:transparent; border-color:transparent; }
    .opciones button:hover,.opciones button:focus-visible,.opciones .actual { background:var(--brand-primary-soft); color:var(--brand-primary); }
    small { display:block; margin-top:4px; color:var(--text-secondary); font-size:12px; line-height:1.5; }
    small span { color:var(--status-warning); }
  `]
})
export class SelectorEmpleadorComponent implements OnChanges {
  @Input() empresas: Empresa[] = [];
  @Input() seleccionado?: number | 'todas' | null;
  @Input() soloMora = false;
  @Input() todas = false;
  @Input() resumen: Resumen = {};
  @Input() cargando = false;
  @Input() bloqueado = false;
  @Output() seleccion = new EventEmitter<Empresa>();
  @Output() limpiar = new EventEmitter<void>();
  @ViewChild('buscar') buscar?: ElementRef<HTMLInputElement>;
  abierto = false;
  texto = '';
  total = 0;
  actual?: Empresa;
  resultados: Empresa[] = [];
  private indice: { empresa: Empresa; clave: string }[] = [];

  ngOnChanges() {
    this.actual = this.empresas.find(e => e.mpr_id === this.seleccionado);
    this.indice = this.empresas.filter(e => !this.soloMora || this.resumen[e.mpr_id]?.tieneMora)
      .map(empresa => ({ empresa, clave: this.normalizar([empresa.mpr_razon_social, empresa.mpr_nit, this.patronal(empresa)].join(' ')) }));
    if (this.abierto) this.filtrar(this.texto);
  }
  patronal(e: Empresa) { return this.resumen[e.mpr_id]?.numeroPatronal || e.mpr_numero_patronal; }
  private normalizar(valor: string) { return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  filtrar(valor: string) {
    this.texto = valor;
    const clave = this.normalizar(valor);
    const lista = this.indice.filter(x => x.clave.includes(clave));
    this.total = lista.length;
    this.resultados = lista.slice(0, 40).map(x => x.empresa);
  }
  alternar() {
    this.abierto = !this.abierto;
    if (this.abierto) {
      this.filtrar('');
      requestAnimationFrame(() => this.buscar?.nativeElement.focus());
    }
  }
  cerrarAlSalir(event: FocusEvent) {
    if (event.relatedTarget && !(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) this.cerrar();
  }
  cerrar() { this.abierto = false; }
  elegirUnica(event: Event) { event.preventDefault(); if (this.total === 1) this.elegir(this.resultados[0]); }
  elegir(e: Empresa | null) { this.cerrar(); if (e) this.seleccion.emit(e); else this.limpiar.emit(); }
}
