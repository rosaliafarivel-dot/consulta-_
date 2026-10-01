import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ConsultaExternaPage } from './consulta-externa.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { AdmisionPage } from './admision/admision.page';
import { SignosVitalesPage } from './signos-vitales/signos-vitales.page';
import { ConsultaPage } from './consulta/consulta.page';
import { PrescripcionPage } from './prescripcion/prescripcion.page';
import { InterconsultasPage } from './interconsultas/interconsultas.page';
import { RecursosConsultaPage } from './recursos/recursos.page';
import { CeLaboratorioPage } from './laboratorio/laboratorio.page';
import { PacienteEnContextoGuard } from '../../core/guards/paciente-en-contexto.guard';

const routes: Routes = [
  {
    path: '',
    component: ConsultaExternaPage,
    children: [
      { path: 'dashboard', component: DashboardPage },
      { path: 'admision', component: AdmisionPage },
      { path: 'signos-vitales', component: SignosVitalesPage, canActivate: [PacienteEnContextoGuard] },
      { path: 'consulta', component: ConsultaPage, canActivate: [PacienteEnContextoGuard] },
      { path: 'prescripcion', component: PrescripcionPage, canActivate: [PacienteEnContextoGuard] },
      { path: 'interconsultas', component: InterconsultasPage, canActivate: [PacienteEnContextoGuard] },
      { path: 'recursos',       component: RecursosConsultaPage },
      { path: 'laboratorio',    component: CeLaboratorioPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [
    ConsultaExternaPage, DashboardPage,
    AdmisionPage, SignosVitalesPage, ConsultaPage, PrescripcionPage,
    InterconsultasPage, RecursosConsultaPage, CeLaboratorioPage
  ],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class ConsultaExternaModule {}
