import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { UtiPage } from './uti.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { CamasUtiPage } from './camas/camas.page';
import { MonitoreoUtiPage } from './monitoreo/monitoreo.page';
import { EquipamientoUtiPage } from './equipamiento/equipamiento.page';

const routes: Routes = [
  {
    path: '',
    component: UtiPage,
    children: [
      { path: 'dashboard', component: DashboardPage },
      { path: 'camas', component: CamasUtiPage },
      { path: 'monitoreo', component: MonitoreoUtiPage },
      { path: 'equipamiento', component: EquipamientoUtiPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [UtiPage, DashboardPage, CamasUtiPage, MonitoreoUtiPage, EquipamientoUtiPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class UtiModule {}
