import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { AsussPage } from './asuss.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { IndicadoresPage } from './indicadores/indicadores.page';
import { TableroPage } from './tablero/tablero.page';
import { AuditoriaPage } from './auditoria/auditoria.page';
import { ReportesPage } from './reportes/reportes.page';

const routes: Routes = [
  {
    path: '',
    component: AsussPage,
    children: [
      { path: 'dashboard', component: DashboardPage },
      { path: 'indicadores', component: IndicadoresPage },
      { path: 'tablero', component: TableroPage },
      { path: 'auditoria', component: AuditoriaPage },
      { path: 'reportes', component: ReportesPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [AsussPage, DashboardPage, IndicadoresPage, TableroPage, AuditoriaPage, ReportesPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class AsussModule {}
