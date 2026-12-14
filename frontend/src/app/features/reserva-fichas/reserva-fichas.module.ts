import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ReservaVistasModule } from './reserva-vistas.module';
import { ReservaFichasPage } from './reserva-fichas.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { NuevaReservaPage } from './nueva/nueva.page';
import { PlanificacionPage } from './planificacion/planificacion.page';
import { AgendaPage } from './agenda/agenda.page';
import { EspecialidadesPage } from './especialidades/especialidades.page';
import { ConsultoriosPage } from './consultorios/consultorios.page';
import { AusenciasPage } from './ausencias/ausencias.page';
import { IndicadoresPage } from './indicadores/indicadores.page';
import { CalendarioPage } from './calendario/calendario.page';
import { ReporteCitasPage } from './reporte-citas/reporte-citas.page';

const routes: Routes = [
  {
    path: '',
    component: ReservaFichasPage,
    children: [
      { path: 'dashboard', component: DashboardPage },
      { path: 'nueva', component: NuevaReservaPage },
      { path: 'planificacion', component: PlanificacionPage },
      { path: 'agenda', component: AgendaPage },
      { path: 'calendario', component: CalendarioPage },
      { path: 'reporte', component: ReporteCitasPage },
      { path: 'especialidades', component: EspecialidadesPage },
      { path: 'consultorios', component: ConsultoriosPage },
      { path: 'ausencias', component: AusenciasPage },
      { path: 'indicadores', component: IndicadoresPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [
    ReservaFichasPage,
    DashboardPage,
    AusenciasPage,
    IndicadoresPage,
    CalendarioPage,
    ReporteCitasPage,
  ],
  imports: [SharedModule, ReservaVistasModule, RouterModule.forChild(routes)]
})
export class ReservaFichasModule {}
