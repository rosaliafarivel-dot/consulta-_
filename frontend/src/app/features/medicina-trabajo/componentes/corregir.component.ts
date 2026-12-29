import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { ToastService } from '../../../shared/services/toast.service';
import { MedicinaTrabajoService } from '../medicina-trabajo.service';

interface Persona { id: number; apellido_paterno: string; apellido_materno: string; nombres: string; sexo: string; }

/** Corrige el nombre o el sexo de un paciente aunque ya haya sido atendido. Solo administración. */
@Component({
  standalone: false, selector: 'app-mdt-corregir',
  template: `<form class="mdt-tarjeta" (ngSubmit)="guardar()"><h2>Corregir datos del paciente</h2><div class="mdt-campos">
    <label>Apellido paterno *<input class="mayus" name="ap" [(ngModel)]="f.apellido_paterno" maxlength="100" required></label>
    <label>Apellido materno<input class="mayus" name="am" [(ngModel)]="f.apellido_materno" maxlength="100"></label>
    <label>Nombres *<input class="mayus" name="nombres" [(ngModel)]="f.nombres" maxlength="150" required></label>
    <label>Sexo *<select name="sexo" [(ngModel)]="f.sexo"><option value="M">Masculino</option><option value="F">Femenino</option></select></label>
    <label class="ancho">Motivo *<textarea class="mayus" name="motivo" [(ngModel)]="f.motivo" maxlength="300" required></textarea></label>
    <p class="mdt-nota ancho">Corrige solo este trámite y queda registrado en Auditoría.</p>
    <div class="mdt-acciones ancho"><button type="submit" class="mdt-boton principal" [disabled]="guardando">Guardar corrección</button><button type="button" class="mdt-boton" (click)="listo.emit(false)">Cancelar</button></div>
  </div></form>`,
})
export class CorregirComponent implements OnInit {
  private readonly api = inject(MedicinaTrabajoService);
  private readonly toast = inject(ToastService);
  @Input({ required: true }) persona!: Persona;
  /** true si se guardó. */
  @Output() listo = new EventEmitter<boolean>();
  f = { apellido_paterno: '', apellido_materno: '', nombres: '', sexo: '', motivo: '' };
  guardando = false;

  ngOnInit(): void {
    const { apellido_paterno, apellido_materno, nombres, sexo } = this.persona;
    this.f = { apellido_paterno, apellido_materno, nombres, sexo, motivo: '' };
  }

  async guardar(): Promise<void> {
    this.guardando = true;
    try {
      await this.api.post(`pacientes/${this.persona.id}/corregir`, this.f);
      this.toast.exito('Datos corregidos.');
      this.listo.emit(true);
    } catch (err) { this.api.avisarError(err); } finally { this.guardando = false; }
  }
}
