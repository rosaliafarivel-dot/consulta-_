import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

/** Pie de paginación compacto: «Mostrando 51–100 de 2003 · ‹ 2 / 41 ›». */
@Component({
  standalone: false,
  selector: 'app-paginador',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pg" *ngIf="total > 0">
      <span class="pg__resumen">Mostrando {{ desde }}–{{ hasta }} de {{ total }}</span>
      <div class="pg__botones" *ngIf="totalPaginas > 1">
        <button type="button" class="pg__btn" [disabled]="pagina <= 1" (click)="ir(1)" aria-label="Primera página"><ion-icon name="play-skip-back-outline"></ion-icon></button>
        <button type="button" class="pg__btn" [disabled]="pagina <= 1" (click)="ir(pagina - 1)" aria-label="Página anterior"><ion-icon name="chevron-back-outline"></ion-icon></button>
        <span class="pg__pagina">{{ pagina }} / {{ totalPaginas }}</span>
        <button type="button" class="pg__btn" [disabled]="pagina >= totalPaginas" (click)="ir(pagina + 1)" aria-label="Página siguiente"><ion-icon name="chevron-forward-outline"></ion-icon></button>
        <button type="button" class="pg__btn" [disabled]="pagina >= totalPaginas" (click)="ir(totalPaginas)" aria-label="Última página"><ion-icon name="play-skip-forward-outline"></ion-icon></button>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .pg { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 12px; font-size: .8rem; color: var(--text-secondary); }
    .pg__botones { display: flex; align-items: center; gap: 4px; }
    .pg__pagina { min-width: 64px; text-align: center; color: var(--text-primary); font-variant-numeric: tabular-nums; }
    .pg__btn { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 30px; padding: 0; font-size: 16px;
      border-radius: var(--radius-md, 8px); border: 1px solid var(--glass-border-soft); background: transparent; color: var(--text-secondary); cursor: pointer; }
    .pg__btn:hover:not(:disabled) { background: rgba(var(--ion-color-primary-rgb), .14); color: var(--brand-primary); }
    .pg__btn:disabled { opacity: .35; cursor: default; }
    .pg__btn:focus-visible { outline: 2px solid var(--brand-primary); outline-offset: 1px; }
  `]
})
export class PaginadorComponent {
  @Input() pagina = 1;
  @Input() total = 0;
  @Input() porPagina = 50;
  @Output() paginaCambio = new EventEmitter<number>();

  get totalPaginas(): number { return Math.max(1, Math.ceil(this.total / (this.porPagina || 50))); }
  get desde(): number { return this.total ? (this.pagina - 1) * this.porPagina + 1 : 0; }
  get hasta(): number { return Math.min(this.total, this.pagina * this.porPagina); }

  ir(p: number): void {
    const destino = Math.min(Math.max(1, p), this.totalPaginas);
    if (destino !== this.pagina) this.paginaCambio.emit(destino);
  }
}
