import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { LlamadosPage } from './llamados.page';
import { CuposExtraPage } from './cupos-extra.page';
import { fichajeGuard } from './fichaje.guard';
import { AgendaPage } from '../reserva-fichas/agenda/agenda.page';
import { NuevaReservaPage } from '../reserva-fichas/nueva/nueva.page';
import { ConsultoriosPage } from '../reserva-fichas/consultorios/consultorios.page';
import { PlanificacionPage } from '../reserva-fichas/planificacion/planificacion.page';
import { AusenciasPage } from '../reserva-fichas/ausencias/ausencias.page';
import { MedicosPersonalPage } from '../personal-salud/medicos/medicos.page';

const routes: Routes = [{
  path: '',
  canActivateChild: [fichajeGuard],
  children: [
    { path: 'turnos', component: AgendaPage },
    { path: 'turnos/nueva', component: NuevaReservaPage },
    { path: 'turnos/solicitudes', component: CuposExtraPage },
    { path: 'signos-vitales', redirectTo: '/consulta-externa/fichaje/signos-vitales', pathMatch: 'full' },
    { path: 'signos-vitales/registro/:id', redirectTo: '/consulta-externa/fichaje/signos-vitales/registro/:id', pathMatch: 'full' },
    { path: 'consultorios', redirectTo: '/consulta-externa/fichaje/consultorios', pathMatch: 'full' },
    { path: 'consultorios/atencion/:id', redirectTo: '/consulta-externa/fichaje/consultorios/atencion/:id', pathMatch: 'full' },
    { path: 'consultorios/laboratorio', redirectTo: '/consulta-externa/fichaje/consultorios/laboratorio', pathMatch: 'full' },
    { path: 'consultorios/interconsultas', redirectTo: '/consulta-externa/fichaje/consultorios/interconsultas', pathMatch: 'full' },
    { path: 'consultorios/prescripcion', redirectTo: '/consulta-externa/fichaje/consultorios/prescripcion', pathMatch: 'full' },
    { path: 'gestion-consultorios', component: ConsultoriosPage },
    { path: 'profesionales', component: MedicosPersonalPage },
    { path: 'horarios', component: PlanificacionPage },
    { path: 'horarios/ausencias', component: AusenciasPage },
    { path: 'horarios/solicitudes', component: CuposExtraPage, data: { coordinacion: true } },
    { path: 'llamados', component: LlamadosPage },
    { path: '', redirectTo: 'turnos', pathMatch: 'full' },
    { path: '**', redirectTo: 'turnos' }
  ]
}];

@NgModule({
  declarations: [LlamadosPage, CuposExtraPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class FichajeModule {}
