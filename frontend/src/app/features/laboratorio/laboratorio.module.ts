import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { LaboratorioPage } from './laboratorio.page';
import { DashboardPage } from './dashboard/dashboard.page';
import { SolicitudesLabPage } from './solicitudes/solicitudes.page';
import { MuestrasPage } from './muestras/muestras.page';
import { ResultadosPage } from './resultados/resultados.page';
import { CatalogoLabPage } from './catalogo/catalogo.page';
import { EquipamientoLabPage } from './equipamiento/equipamiento.page';

const routes: Routes = [
  {
    path: '',
    component: LaboratorioPage,
    children: [
      { path: 'dashboard',    component: DashboardPage },
      { path: 'solicitudes',  component: SolicitudesLabPage },
      { path: 'muestras',     component: MuestrasPage },
      { path: 'resultados',   component: ResultadosPage },
      { path: 'catalogo',     component: CatalogoLabPage },
      { path: 'equipamiento', component: EquipamientoLabPage },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: '**', redirectTo: 'dashboard' }
    ]
  }
];

@NgModule({
  declarations: [LaboratorioPage, DashboardPage, SolicitudesLabPage, MuestrasPage, ResultadosPage, CatalogoLabPage, EquipamientoLabPage],
  imports: [SharedModule, RouterModule.forChild(routes)]
})
export class LaboratorioModule {}
