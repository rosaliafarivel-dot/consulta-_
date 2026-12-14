import { Component, Directive, OnDestroy, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription, of } from 'rxjs';
import { catchError, exhaustMap, finalize } from 'rxjs/operators';
import { PadronService } from '../../core/services/padron.service';
import { PacienteContextoService } from '../../core/services/paciente-contexto.service';
import { ToastService } from '../../shared/services/toast.service';
import { FichajeService, TurnoFichaje } from './fichaje.service';

@Directive()
abstract class ColaFichaje implements OnDestroy {
  protected readonly fichaje = inject(FichajeService);
  protected readonly padron = inject(PadronService);
  protected readonly contexto = inject(PacienteContextoService);
  protected readonly router = inject(Router);
  protected readonly toast = inject(ToastService);

  abstract readonly seccion: 'signos-vitales' | 'consultorios';
  abstract readonly titulo: string;
  abstract readonly subtitulo: string;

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
    this.fichaje.llamar(this.seccion, turno.id).pipe(finalize(() => {
      this.ocupado = null;
    })).subscribe({
      next: () => this.toast.exito(`Llamado de ficha ${turno.id} enviado a pantalla.`),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo registrar el llamado.')
    });
  }

  irASignos(turno: TurnoFichaje): void {
    this.ocupado = turno.id;
    this.padron.obtenerPaciente(turno.personaId).pipe(finalize(() => {
      this.ocupado = null;
    })).subscribe({
      next: paciente => {
        this.contexto.establecerDesdePaciente(paciente, turno.id, turno.especialidadId);
        void this.router.navigate(['/consulta-externa/signos-vitales']);
      },
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo cargar al paciente para Signos Vitales.')
    });
  }

  iniciarYConsultar(_turno: TurnoFichaje): void {}

  etiqueta(turno: TurnoFichaje): string {
    if (turno.fichajeEstado === 'FINALIZADA') return 'Atención finalizada';
    if (turno.fichajeEstado === 'EN_CONSULTA') return 'En consulta médica';
    if (turno.fichajeEstado === 'ESPERA_CONSULTORIO') {
      return this.esTriaje ? 'Derivado a consultorio' : 'En espera de consultorio';
    }
    return 'Pendiente de signos vitales';
  }

  nombrePaciente(turno: TurnoFichaje): string {
    return [turno.persona.nombres, turno.persona.primerApellido, turno.persona.segundoApellido]
      .filter(Boolean)
      .join(' ');
  }
}

@Component({
  standalone: false,
  templateUrl: './cola-fichaje.page.html',
  styleUrls: ['./fichaje.scss'],
})
export class ColaSignosPage extends ColaFichaje {
  readonly seccion = 'signos-vitales';
  readonly titulo = 'Cola de Signos Vitales';
  readonly subtitulo = 'Llama pacientes desde Fichaje y transfiere directo a Consulta Externa → Signos Vitales.';
}

@Component({
  standalone: false,
  templateUrl: './cola-fichaje.page.html',
  styleUrls: ['./fichaje.scss'],
})
export class ColaConsultoriosPage extends ColaFichaje {
  readonly seccion = 'consultorios';
  readonly titulo = 'Cola de Consultorios Médicos';
  readonly subtitulo = 'Control de ingreso único por consultorio y envío directo a Consulta Médica SOAP.';

  override iniciarYConsultar(turno: TurnoFichaje): void {
    this.ocupado = turno.id;
    const continuarHaciaConsulta = () => {
      this.padron.obtenerPaciente(turno.personaId).pipe(finalize(() => {
        this.ocupado = null;
      })).subscribe({
        next: paciente => {
          this.contexto.establecerDesdePaciente(paciente, turno.id, turno.especialidadId);
          void this.router.navigate(['/consulta-externa/consulta']);
        },
        error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo cargar al paciente en Consulta Médica.')
      });
    };

    if (turno.fichajeEstado === 'EN_CONSULTA' || turno.fichajeEstado === 'FINALIZADA') {
      continuarHaciaConsulta();
      return;
    }

    this.fichaje.iniciar(turno.id).subscribe({
      next: () => continuarHaciaConsulta(),
      error: err => {
        this.ocupado = null;
        this.toast.error(err?.error?.error?.message ?? 'No se pudo iniciar la atención en consultorio.');
      }
    });
  }
}
