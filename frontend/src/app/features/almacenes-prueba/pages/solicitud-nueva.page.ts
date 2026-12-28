import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { ToastService } from '../../../shared/services/toast.service';
import { AlmacenesPruebaService } from '../almacenes-prueba.service';

@Component({
  standalone: false,
  selector: 'app-alp-solicitud-nueva',
  template: `
    <div class="alp-cabeza"><div><h1>Nueva solicitud</h1><p>Se enviará a la jefatura médica para su revisión.</p></div><a class="alp-boton" routerLink="/almacenes-prueba/solicitudes">Volver</a></div>
    <app-alp-pedido-form *ngIf="puede; else no" [enviando]="enviando" (enviar)="crear($event)"></app-alp-pedido-form>
    <ng-template #no><app-empty-state icono="lock-closed-outline" titulo="Solo el Área Solicitante puede crear solicitudes" subtitulo="La función se asigna en Usuarios."></app-empty-state></ng-template>`,
})
export class SolicitudNuevaPage {
  enviando = false;

  constructor(private api: AlmacenesPruebaService, private router: Router, private toast: ToastService) {}

  get puede(): boolean { return Boolean(this.api.contexto?.permisos.solicitar && this.api.contexto.editable); }

  async crear(datos: FormData): Promise<void> {
    this.enviando = true;
    try {
      const { id, mensaje } = await this.api.post<{ id: number; mensaje: string }>('solicitudes', datos);
      this.toast.exito(mensaje);
      this.router.navigate(['/almacenes-prueba/solicitudes', id], { replaceUrl: true });
    } catch (err) { this.api.avisarError(err); } finally { this.enviando = false; }
  }
}
