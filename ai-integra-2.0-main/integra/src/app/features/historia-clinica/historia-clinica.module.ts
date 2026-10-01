import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { HistoriaClinicaPage } from './historia-clinica.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { BuscarHcPage } from './buscar/buscar.page';
import { SolicitarAccesoPage } from './solicitar-acceso/solicitar-acceso.page';
import { VerHcPage } from './ver/ver.page';
import { TrazabilidadPage } from './trazabilidad/trazabilidad.page';

const routes: Routes = [
  {
    path: '',
    component: HistoriaClinicaPage,
    children: [
      { path: 'dashboard', component: DashboardPage },
      { path: 'buscar', component: BuscarHcPage },
      { path: 'solicitar-acceso', component: SolicitarAccesoPage },
      { path: 'ver', component: VerHcPage },
      { path: 'trazabilidad', component: TrazabilidadPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [HistoriaClinicaPage, DashboardPage, BuscarHcPage, SolicitarAccesoPage, VerHcPage, TrazabilidadPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class HistoriaClinicaModule {}
