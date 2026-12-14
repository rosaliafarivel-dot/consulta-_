import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription, of } from 'rxjs';
import { catchError, exhaustMap } from 'rxjs/operators';
import { ProductividadService, IndicadoresPeriodo } from '../../core/services/productividad.service';
import { FichajeService } from './fichaje.service';

@Component({
  standalone: false,
  templateUrl: './turnos-fichaje.page.html',
  styles: [`
    :host { display: flex; flex-direction: column; height: 100%; }
    .fichaje-topbar { padding: .85rem 1.25rem; border-bottom: 1px solid var(--glass-border-soft); display: flex; flex-wrap: wrap; gap: .75rem; align-items: center; justify-content: space-between; }
    .fichaje-kpis { display: flex; flex-wrap: wrap; gap: .6rem; padding: .6rem 1.25rem; border-bottom: 1px solid var(--glass-border-soft); background: rgba(255,255,255,.02); }
    .kpi-pill { padding: .35rem .75rem; border-radius: .65rem; border: 1px solid var(--glass-border-soft); font-size: .82rem; display: inline-flex; gap: .4rem; align-items: center; }
    .kpi-pill strong { font-size: .95rem; }
    .fichaje-stage { position: relative; flex: 1 1 auto; min-height: 0; }
  `]
})
export class TurnosFichajePage implements OnInit, OnDestroy {
  vista: 'emitir' | 'agenda' | 'extra' = 'emitir';
  indicadores: IndicadoresPeriodo | null = null;
  consultoriosOcupados = 0;
  private sub?: Subscription;

  constructor(
    private productividad: ProductividadService,
    private fichaje: FichajeService
  ) {}

  ngOnInit(): void {
    this.cargarResumen();
  }

  ionViewWillEnter(): void {
    this.cargarResumen();
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  private cargarResumen(): void {
    this.sub?.unsubscribe();
    const hoy = this.fechaHoy();
    this.sub = this.fichaje.cambios('turnos').pipe(
      exhaustMap(() => this.productividad.indicadoresPeriodo(hoy, hoy).pipe(catchError(() => of(null))))
    ).subscribe(ind => {
      if (ind) this.indicadores = ind;
    });
    this.sub.add(
      this.fichaje.ocupacion().pipe(catchError(() => of([]))).subscribe(lista => {
        this.consultoriosOcupados = lista.length;
      })
    );
  }

  private fechaHoy(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
