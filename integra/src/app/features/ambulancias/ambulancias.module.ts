import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AmbulanciasPage } from './ambulancias.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { FlotaPage } from './flota/flota.page';
import { PersonalAmbulanciaPage } from './personal/personal.page';
import { ProgramacionPage } from './programacion/programacion.page';
import { ServiciosAmbulanciaPage } from './servicios/servicios.page';

const routes: Routes = [
  {
    path: '',
    component: AmbulanciasPage,
    children: [
      { path: 'dashboard',    component: DashboardPage },
      { path: 'flota',        component: FlotaPage },
      { path: 'rastreo',      component: FlotaPage, data: { vistaInicial: 'mapa' } },
      { path: 'servicios',    component: ServiciosAmbulanciaPage },
      { path: 'personal',     component: PersonalAmbulanciaPage },
      { path: 'programacion', component: ProgramacionPage },
      { path: '',             redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**',           redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [AmbulanciasPage, DashboardPage, FlotaPage, PersonalAmbulanciaPage, ProgramacionPage, ServiciosAmbulanciaPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class AmbulanciasModule {}
