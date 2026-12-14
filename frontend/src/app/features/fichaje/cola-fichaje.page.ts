import { Component, Directive, OnDestroy, inject } from '@angular/core';
import { PacienteContextoService } from '../../core/services/paciente-contexto.service';
import { Router } from '@angular/router';
import { Subscription, of } from 'rxjs';
import { catchError, exhaustMap, finalize } from 'rxjs/operators';
import { ToastService } from '../../shared/services/toast.service';
import { FichajeService, TurnoFichaje } from './fichaje.service';

@Directive()
abstract class ColaFichaje implements OnDestroy {
  private readonly contexto = inject(PacienteContextoService);
  protected readonly fichaje = inject(FichajeService);
  protected readonly toast = inject(ToastService);
  abstract readonly seccion: 'signos-vitales' | 'consultorios';
  abstract readonly titulo: string;
  turnos: TurnoFichaje[] = [];
  cargando = true;
  error = '';
  ocupado: number | null = null;
  private actualizaciones?: Subscription;

  get esTriaje(): boolean {
    return this.seccion === 'signos-vitales';
  }

  ionViewWillEnter(): void {
    this.ionViewDidLeave();
    if (this.contexto.pacienteActual?.fechaReserva) this.contexto.limpiar();
    this.actualizaciones = this.fichaje.cambios(this.seccion).pipe(
      exhaustMap(() => this.fichaje.cola(this.seccion).pipe(catchError(err => {
        this.error = err?.error?.error?.message ?? 'No se pudo actualizar la cola.';
        return of(null);
      })))
    ).subscribe(turnos => {
      this.cargando = false;
      this.turnos = turnos ?? [];
      if (turnos) this.error = '';
    });
  }

  ionViewDidLeave(): void {
    this.actualizaciones?.unsubscribe();
  }

  ngOnDestroy(): void {
    this.ionViewDidLeave();
  }

  llamar(turno: TurnoFichaje): void {
    this.ocupado = turno.id;
    this.fichaje.llamar(this.seccion, turno.id).pipe(finalize(() => this.ocupado = null)).subscribe({
      next: () => this.toast.exito(`Llamado de ficha ${turno.id} registrado.`),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo registrar el llamado.')
    });
  }

  iniciar(_turno: TurnoFichaje): void {}

  etiqueta(turno: TurnoFichaje): string {
    if (turno.fichajeEstado === 'FINALIZADA') return 'Atención finalizada';
    if (turno.fichajeEstado === 'EN_CONSULTA') return 'En atención';
    if (turno.fichajeEstado === 'ESPERA_CONSULTORIO') {
      return this.seccion === 'signos-vitales' ? 'Derivado a consultorio' : 'En espera';
    }
    return 'En espera de signos vitales';
  }
}

@Component({
  standalone: false,
  templateUrl: './cola-fichaje.page.html',
  styleUrls: ['./fichaje.scss'],
})
export class ColaSignosPage extends ColaFichaje {
  readonly seccion = 'signos-vitales';
  readonly titulo = 'Signos vitales';
}

@Component({
  standalone: false,
  templateUrl: './cola-fichaje.page.html',
  styleUrls: ['./fichaje.scss'],
})
export class ColaConsultoriosPage extends ColaFichaje {
  readonly seccion = 'consultorios';
  readonly titulo = 'Consulta médica';
  private readonly router = inject(Router);

  override iniciar(turno: TurnoFichaje): void {
    this.ocupado = turno.id;
    this.fichaje.iniciar(turno.id).pipe(finalize(() => this.ocupado = null)).subscribe({
      next: () => this.router.navigate(['/consulta-externa/fichaje/consultorios/atencion', turno.id]),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo iniciar la atención.')
    });
  }
}
