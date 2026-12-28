import { Component, OnDestroy } from '@angular/core';
import { Subscription, of } from 'rxjs';
import { catchError, exhaustMap, finalize } from 'rxjs/operators';
import { ProductividadService, IndicadoresPeriodo } from '../../core/services/productividad.service';
import { ToastService } from '../../shared/services/toast.service';
import { FichajeService, OcupacionConsultorio } from './fichaje.service';

@Component({
  standalone: false,
  templateUrl: './gestion-consultorios-fichaje.page.html',
  styleUrls: ['./fichaje.scss'],
  styles: [`
    :host { display: flex; flex-direction: column; height: 100%; }
    .fichaje-ocupacion { padding: .85rem 1.25rem; border-bottom: 1px solid var(--glass-border-soft); }
    .fichaje-stage { position: relative; flex: 1 1 auto; min-height: 0; }
  `]
})
export class GestionConsultoriosFichajePage implements OnDestroy {
  ocupados: OcupacionConsultorio[] = [];
  indicadores: IndicadoresPeriodo | null = null;
  liberandoId: number | null = null;
  private sub?: Subscription;

  constructor(
    private fichaje: FichajeService,
    private productividad: ProductividadService,
    private toast: ToastService
  ) {}

  ionViewWillEnter(): void {
    this.ionViewDidLeave();
    const hoy = this.fechaHoy();
    this.sub = this.fichaje.cambios('gestion-consultorios').pipe(
      exhaustMap(() => this.fichaje.ocupacion().pipe(catchError(() => of([]))))
    ).subscribe(lista => {
      this.ocupados = lista;
    });
    this.sub.add(
      this.productividad.indicadoresPeriodo(hoy, hoy).pipe(catchError(() => of(null))).subscribe(ind => {
        this.indicadores = ind;
      })
    );
  }

  ionViewDidLeave(): void {
    this.sub?.unsubscribe();
  }

  ngOnDestroy(): void {
    this.ionViewDidLeave();
  }

  liberar(item: OcupacionConsultorio): void {
    this.liberandoId = item.consultorioId;
    this.fichaje.liberarConsultorio(item.consultorioId).pipe(finalize(() => {
      this.liberandoId = null;
    })).subscribe({
      next: () => {
        this.toast.exito(`Consultorio #${item.consultorioId} liberado a espera.`);
        this.ocupados = this.ocupados.filter(o => o.consultorioId !== item.consultorioId);
      },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo liberar el consultorio.')
    });
  }

  private fechaHoy(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
