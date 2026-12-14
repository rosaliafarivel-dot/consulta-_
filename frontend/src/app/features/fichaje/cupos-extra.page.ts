import { Component, OnDestroy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription, catchError, exhaustMap, finalize, of } from 'rxjs';
import { FichajeService, SolicitudExtra } from './fichaje.service';
import { PlanificacionService } from '../../core/services/planificacion.service';
import { MedicoService } from '../../core/services/medico.service';
import { PlanificacionMedica } from '../../core/models/reserva.model';
import { ToastService } from '../../shared/services/toast.service';

@Component({
  standalone: false,
  templateUrl: './cupos-extra.page.html',
  styleUrls: ['./fichaje.scss']
})
export class CuposExtraPage implements OnDestroy {
  readonly coordinacion = this.route.snapshot.data['coordinacion'] === true;
  solicitudes: SolicitudExtra[] = [];
  bloques: PlanificacionMedica[] = [];
  medicos = new Map<number, string>();
  limites: Record<number, number> = {};
  ocupado = false;
  error = '';
  private actualizaciones?: Subscription;

  constructor(private route: ActivatedRoute, private fichaje: FichajeService,
    private planificaciones: PlanificacionService, private catalogos: MedicoService, private toast: ToastService) {}

  ionViewWillEnter(): void {
    this.ionViewDidLeave();
    this.actualizaciones = this.fichaje.cambios(this.coordinacion ? 'horarios' : 'turnos').pipe(
      exhaustMap(() => this.fichaje.solicitudesExtra(this.coordinacion).pipe(catchError(error => {
        this.error = error?.error?.error?.message ?? 'No se pudieron cargar las solicitudes.';
        return of(null);
      })))
    ).subscribe(solicitudes => {
      this.solicitudes = solicitudes ?? [];
      if (solicitudes) this.error = '';
    });
    if (this.coordinacion) {
      this.cargarBloques();
      this.actualizaciones.add(this.catalogos.listarMedicos().subscribe({
        next: medicos => this.medicos = new Map(medicos.map(m => [m.mdc_id, `${m.mdc_nombre} ${m.mdc_apellido_paterno}`])),
        error: () => this.toast.error('No se pudo cargar el catálogo de profesionales.')
      }));
    }
  }

  ionViewDidLeave(): void {
    this.actualizaciones?.unsubscribe();
  }

  ngOnDestroy(): void {
    this.ionViewDidLeave();
  }

  resolver(solicitud: SolicitudExtra, autorizar: boolean): void {
    this.ocupado = true;
    this.fichaje.resolverExtra(solicitud.id, autorizar).pipe(finalize(() => this.ocupado = false)).subscribe({
      next: () => this.toast.exito(autorizar ? 'Cupo autorizado y ficha generada.' : 'Solicitud rechazada.'),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo resolver la solicitud.')
    });
  }

  guardarLimite(bloque: PlanificacionMedica): void {
    this.ocupado = true;
    this.fichaje.configurarExtra(bloque.pln_id, this.limites[bloque.pln_id]).pipe(finalize(() => this.ocupado = false)).subscribe({
      next: () => {
        this.toast.exito('Límite de cupos guardado.');
        this.cargarBloques();
      },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo guardar el límite.')
    });
  }

  private cargarBloques(): void {
    this.actualizaciones?.add(this.planificaciones.consultarPlanificaciones().subscribe({
      next: bloques => {
        const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
        this.bloques = bloques.filter(b => b.pln_estado === 'activo' && b.pln_fecha >= hoy);
        this.limites = {};
        for (const bloque of this.bloques) this.limites[bloque.pln_id] = bloque.pln_cupos_extra ?? 0;
      },
      error: () => this.toast.error('No se pudieron cargar los bloques.')
    }));
  }
}
