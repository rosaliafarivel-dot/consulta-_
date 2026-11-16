import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { EmergenciasPage } from './emergencias.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { AdmisionEmergenciaPage } from './admision/admision.page';
import { TriajePage } from './triaje/triaje.page';
import { AtencionEmergenciaPage } from './atencion/atencion.page';
import { ObservacionEmergenciaPage } from './observacion/observacion.page';
import { RecursosEmergenciaPage } from './recursos/recursos.page';
import { FiltrarPacientesEmergenciasPipe } from './filtrar-pacientes.pipe';

const routes: Routes = [
  {
    path: '',
    component: EmergenciasPage,
    children: [
      { path: 'dashboard',   component: DashboardPage },
      { path: 'admision',    component: AdmisionEmergenciaPage },
      { path: 'triaje',      component: TriajePage },
      { path: 'atencion',    component: AtencionEmergenciaPage },
      { path: 'observacion', component: ObservacionEmergenciaPage },
      { path: 'recursos',    component: RecursosEmergenciaPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [
    EmergenciasPage, DashboardPage, AdmisionEmergenciaPage, TriajePage, AtencionEmergenciaPage,
    ObservacionEmergenciaPage, RecursosEmergenciaPage, FiltrarPacientesEmergenciasPipe
  ],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class EmergenciasModule {}
