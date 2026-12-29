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

import { ColaSignosPage, ColaConsultoriosPage } from '../fichaje/cola-fichaje.page';
import { LlamadosPage } from '../fichaje/llamados.page';
import { fichajeGuard, fichajePacienteGuard } from '../fichaje/fichaje.guard';

const routes: Routes = [
  {
    path: '',
    component: ConsultaExternaPage,
    children: [
      {
        path: 'fichaje',
        canActivateChild: [fichajeGuard],
        children: [
          { path: 'signos-vitales', component: ColaSignosPage },
          { path: 'signos-vitales/registro/:id', component: SignosVitalesPage, canActivate: [fichajePacienteGuard], data: { cola: 'signos-vitales' } },
          { path: 'consultorios', component: ColaConsultoriosPage },
          { path: 'consultorios/atencion/:id', component: ConsultaPage, canActivate: [fichajePacienteGuard], data: { cola: 'consultorios' } },
          { path: 'consultorios/laboratorio', component: CeLaboratorioPage },
          { path: 'consultorios/interconsultas', component: InterconsultasPage },
          { path: 'consultorios/prescripcion', component: PrescripcionPage },
        ]
      },
      { path: 'dashboard', component: DashboardPage },
      { path: 'admision', component: AdmisionPage },
      { path: 'signos-vitales', component: SignosVitalesPage },
      { path: 'consulta', component: ConsultaPage },
      { path: 'prescripcion', component: PrescripcionPage },
      { path: 'interconsultas', component: InterconsultasPage },
      { path: 'recursos',       component: RecursosConsultaPage },
      { path: 'laboratorio',    component: CeLaboratorioPage },
      { path: 'llamados',       component: LlamadosPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [
    ConsultaExternaPage, DashboardPage, ColaSignosPage, ColaConsultoriosPage,
    AdmisionPage, SignosVitalesPage, ConsultaPage, PrescripcionPage,
    InterconsultasPage, RecursosConsultaPage, CeLaboratorioPage, LlamadosPage
  ],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class ConsultaExternaModule {}
